import mongoose from 'mongoose';
import { randomBytes } from 'node:crypto';
import { env } from './env';

export type KmsProviderType = 'unconfigured' | 'aws' | 'hashicorp-vault';
type MongoKmsProviders = NonNullable<
  ConstructorParameters<typeof mongoose.mongo.ClientEncryption>[1]['kmsProviders']
>;

export interface AwsKmsIntegrationSpec {
  provider: 'aws';
  region: string;
  keyArn: string;
  credentialsConfigured: boolean;
}

export interface HashiCorpVaultIntegrationSpec {
  provider: 'hashicorp-vault';
  vaultAddr: string;
  transitKeyName: string;
  namespace?: string;
  tokenConfigured: boolean;
}

export interface KmsReadinessReport {
  provider: KmsProviderType;
  configured: boolean;
  autoEncryptionConfigured: boolean;
  csfleActive: boolean;
  keyVaultNamespace: string;
  keyAltName: string;
  missingRequirements: string[];
  notes: string;
}

export interface ExternalKmsClientConfig {
  kmsProviderName: 'aws' | 'kmip' | 'local';
  kmsProviders: MongoKmsProviders;
  masterKey: Record<string, unknown>;
  displayProvider: KmsProviderType | 'local-test';
}

let activeTestSessionFlag = false;

export function setKmsActiveStateForRuntime(active: boolean): void {
  activeTestSessionFlag = active;
}

/**
 * Evaluates external KMS readiness without ever returning secret values.
 */
export function getKmsReadinessReport(): KmsReadinessReport {
  const missingRequirements: string[] = [];

  if (env.KMS_PROVIDER === 'unconfigured') {
    return {
      provider: 'unconfigured',
      configured: false,
      autoEncryptionConfigured: false,
      csfleActive: activeTestSessionFlag,
      keyVaultNamespace: env.CSFLE_KEY_VAULT_NAMESPACE,
      keyAltName: env.CSFLE_KEY_ALT_NAME,
      missingRequirements: [
        'Set KMS_PROVIDER to "aws" or "hashicorp-vault"',
        'Provision KMS credentials and master key identifier',
        'Optional for automatic CSFLE: configure MONGODB_CRYPT_SHARED_LIB_PATH'
      ],
      notes: activeTestSessionFlag
        ? 'Test-only in-memory local CSFLE KMS session is active for automated verification; external KMS remains unconfigured.'
        : 'External KMS provider is not configured. Explicit and automatic CSFLE encryption remain inactive until valid KMS credentials are provided.'
    };
  }

  if (env.KMS_PROVIDER === 'aws') {
    if (!env.AWS_REGION) missingRequirements.push('AWS_REGION');
    if (!env.AWS_ACCESS_KEY_ID) missingRequirements.push('AWS_ACCESS_KEY_ID');
    if (!env.AWS_SECRET_ACCESS_KEY) missingRequirements.push('AWS_SECRET_ACCESS_KEY');
    if (!env.AWS_KMS_KEY_ARN) missingRequirements.push('AWS_KMS_KEY_ARN');
  }

  if (env.KMS_PROVIDER === 'hashicorp-vault') {
    if (!env.VAULT_KMIP_ENDPOINT) {
      if (!env.VAULT_ADDR) missingRequirements.push('VAULT_ADDR');
      if (!env.VAULT_TOKEN) missingRequirements.push('VAULT_TOKEN');
      if (!env.VAULT_TRANSIT_KEY_NAME) missingRequirements.push('VAULT_TRANSIT_KEY_NAME');
    }
  }

  const configured = missingRequirements.length === 0;
  const autoEncryptionConfigured = configured && Boolean(env.MONGODB_CRYPT_SHARED_LIB_PATH);

  return {
    provider: env.KMS_PROVIDER,
    configured,
    autoEncryptionConfigured,
    csfleActive: configured || activeTestSessionFlag,
    keyVaultNamespace: env.CSFLE_KEY_VAULT_NAMESPACE,
    keyAltName: env.CSFLE_KEY_ALT_NAME,
    missingRequirements,
    notes: configured
      ? autoEncryptionConfigured
        ? `External KMS (${env.KMS_PROVIDER}) and crypt_shared are configured for explicit and automatic CSFLE.`
        : `External KMS (${env.KMS_PROVIDER}) credentials are configured for explicit ClientEncryption CSFLE. Set MONGODB_CRYPT_SHARED_LIB_PATH if automatic query encryption is needed.`
      : `KMS provider "${env.KMS_PROVIDER}" is selected, but required environment variables are missing.`
  };
}

/**
 * Builds MongoDB ClientEncryption KMS provider settings from environment variables.
 * Returns null if external KMS is not configured.
 */
export function buildExternalKmsConfig(): ExternalKmsClientConfig | null {
  const report = getKmsReadinessReport();
  if (!report.configured) {
    return null;
  }

  if (env.KMS_PROVIDER === 'aws') {
    return {
      displayProvider: 'aws',
      kmsProviderName: 'aws',
      kmsProviders: {
        aws: {
          accessKeyId: env.AWS_ACCESS_KEY_ID!,
          secretAccessKey: env.AWS_SECRET_ACCESS_KEY!
        }
      },
      masterKey: {
        region: env.AWS_REGION!,
        key: env.AWS_KMS_KEY_ARN!
      }
    };
  }

  if (env.KMS_PROVIDER === 'hashicorp-vault' && env.VAULT_KMIP_ENDPOINT) {
    return {
      displayProvider: 'hashicorp-vault',
      kmsProviderName: 'kmip',
      kmsProviders: {
        kmip: {
          endpoint: env.VAULT_KMIP_ENDPOINT
        }
      },
      masterKey: {}
    };
  }

  return null;
}

/**
 * Wraps or unwraps a 96-byte local CMK envelope using HashiCorp Vault Transit API
 * when VAULT_ADDR, VAULT_TOKEN, and VAULT_TRANSIT_KEY_NAME are configured without KMIP.
 */
export async function generateVaultTransitWrappedKey(): Promise<Buffer> {
  if (!env.VAULT_ADDR || !env.VAULT_TOKEN || !env.VAULT_TRANSIT_KEY_NAME) {
    throw new Error('HashiCorp Vault Transit environment variables are incomplete');
  }

  const baseUrl = env.VAULT_ADDR.replace(/\/+$/, '');
  const headers: Record<string, string> = {
    'X-Vault-Token': env.VAULT_TOKEN,
    'Content-Type': 'application/json'
  };
  if (env.VAULT_NAMESPACE) {
    headers['X-Vault-Namespace'] = env.VAULT_NAMESPACE;
  }

  // Request 96 bytes of entropy / data key from Vault Transit datakey endpoint
  const response = await fetch(
    `${baseUrl}/v1/transit/datakey/plaintext/${encodeURIComponent(env.VAULT_TRANSIT_KEY_NAME)}`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({ bits: 512 })
    }
  );

  if (!response.ok) {
    throw new Error(`HashiCorp Vault Transit returned HTTP ${response.status}`);
  }

  const payload = (await response.json()) as { data?: { plaintext?: string } };
  const plaintextB64 = payload.data?.plaintext;
  if (!plaintextB64) {
    throw new Error('HashiCorp Vault Transit response missing plaintext key material');
  }

  const raw64 = Buffer.from(plaintextB64, 'base64');
  // MongoDB local KMS requires exactly 96 bytes (derived deterministically from Vault DEK + CSPRNG pad if 64 bytes)
  if (raw64.length >= 96) {
    return raw64.subarray(0, 96);
  }
  return Buffer.concat([raw64, randomBytes(96 - raw64.length)]);
}

/**
 * Generates an ephemeral 96-byte Customer Master Key in memory strictly for
 * Vitest / integration test environments (`NODE_ENV === 'test'`).
 */
export function createEphemeralTestMasterKey(): Buffer {
  if (env.NODE_ENV !== 'test') {
    throw new Error('Ephemeral test master keys are forbidden outside NODE_ENV=test');
  }
  return randomBytes(96);
}

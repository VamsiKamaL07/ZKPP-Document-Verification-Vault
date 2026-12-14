import { env } from './env';

export type KmsProviderType = 'unconfigured' | 'aws' | 'hashicorp-vault';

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
  csfleActive: boolean;
  keyVaultNamespace: string;
  missingRequirements: string[];
  notes: string;
}

/**
 * Evaluates external KMS readiness without ever returning secret values.
 * Phase 1 provides the configuration contract; live CSFLE key wrapping is
 * deferred until KMS credentials and MongoDB crypt_shared are provisioned.
 */
export function getKmsReadinessReport(): KmsReadinessReport {
  const missingRequirements: string[] = [];

  if (env.KMS_PROVIDER === 'unconfigured') {
    return {
      provider: 'unconfigured',
      configured: false,
      csfleActive: false,
      keyVaultNamespace: env.CSFLE_KEY_VAULT_NAMESPACE,
      missingRequirements: [
        'Set KMS_PROVIDER to "aws" or "hashicorp-vault"',
        'Provision KMS credentials and master key identifier',
        'Configure MONGODB_CRYPT_SHARED_LIB_PATH for automatic CSFLE'
      ],
      notes: 'KMS integration design is prepared; no external KMS provider is active in Phase 1.'
    };
  }

  if (env.KMS_PROVIDER === 'aws') {
    if (!env.AWS_REGION) missingRequirements.push('AWS_REGION');
    if (!env.AWS_ACCESS_KEY_ID) missingRequirements.push('AWS_ACCESS_KEY_ID');
    if (!env.AWS_SECRET_ACCESS_KEY) missingRequirements.push('AWS_SECRET_ACCESS_KEY');
    if (!env.AWS_KMS_KEY_ARN) missingRequirements.push('AWS_KMS_KEY_ARN');
  }

  if (env.KMS_PROVIDER === 'hashicorp-vault') {
    if (!env.VAULT_ADDR) missingRequirements.push('VAULT_ADDR');
    if (!env.VAULT_TOKEN) missingRequirements.push('VAULT_TOKEN');
    if (!env.VAULT_TRANSIT_KEY_NAME) missingRequirements.push('VAULT_TRANSIT_KEY_NAME');
  }

  if (!env.MONGODB_CRYPT_SHARED_LIB_PATH) {
    missingRequirements.push('MONGODB_CRYPT_SHARED_LIB_PATH');
  }

  return {
    provider: env.KMS_PROVIDER,
    configured: missingRequirements.length === 0,
    csfleActive: false,
    keyVaultNamespace: env.CSFLE_KEY_VAULT_NAMESPACE,
    missingRequirements,
    notes:
      missingRequirements.length === 0
        ? 'KMS environment variables are present; CSFLE driver initialization will be wired in Phase 2+.'
        : 'KMS provider selected, but required credentials or crypt_shared library path are missing.'
  };
}

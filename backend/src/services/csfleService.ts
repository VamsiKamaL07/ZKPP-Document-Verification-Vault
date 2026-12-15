import mongoose from 'mongoose';
import { env } from '../config/env';
import {
  buildExternalKmsConfig,
  createEphemeralTestMasterKey,
  generateVaultTransitWrappedKey,
  getKmsReadinessReport,
  setKmsActiveStateForRuntime
} from '../config/kms';
import { AppError } from '../middleware/errorHandler';
import { ICsfleEncryptedFields, IEncryptionMetadata } from '../models/DocumentMetadata';

export interface CsfleFieldPolicy {
  fieldPath: string;
  bsonType: 'string' | 'object';
  algorithm:
    | 'AEAD_AES_256_CBC_HMAC_SHA_512-Deterministic'
    | 'AEAD_AES_256_CBC_HMAC_SHA_512-Random';
  purpose: string;
}

export interface SensitiveDocumentInput {
  subjectName?: string;
  documentNumber?: string;
  dateOfBirth?: string;
  attributes?: Record<string, string | number | boolean>;
}

export interface DecryptedDocumentFields {
  subjectName?: string;
  documentNumber?: string;
  dateOfBirth?: string;
  attributes?: Record<string, unknown>;
}

const CSFLE_FIELD_POLICIES: CsfleFieldPolicy[] = [
  {
    fieldPath: 'csfleEncryptedFields.encryptedSubjectName',
    bsonType: 'string',
    algorithm: 'AEAD_AES_256_CBC_HMAC_SHA_512-Random',
    purpose: 'Protects document holder full name against plaintext DB exposure'
  },
  {
    fieldPath: 'csfleEncryptedFields.encryptedDocumentNumber',
    bsonType: 'string',
    algorithm: 'AEAD_AES_256_CBC_HMAC_SHA_512-Deterministic',
    purpose: 'Enables equality lookup on encrypted credential identifiers when needed'
  },
  {
    fieldPath: 'csfleEncryptedFields.encryptedDateOfBirth',
    bsonType: 'string',
    algorithm: 'AEAD_AES_256_CBC_HMAC_SHA_512-Random',
    purpose: 'Protects birth date; age eligibility is proven via ZKP without exposing DOB'
  },
  {
    fieldPath: 'csfleEncryptedFields.encryptedAttributes',
    bsonType: 'object',
    algorithm: 'AEAD_AES_256_CBC_HMAC_SHA_512-Random',
    purpose: 'Protects arbitrary credential claims and accreditation metadata'
  }
];

interface ActiveCsfleContext {
  clientEncryption: InstanceType<typeof mongoose.mongo.ClientEncryption>;
  dataKeyId: InstanceType<typeof mongoose.mongo.BSON.Binary>;
  keyAltName: string;
  providerLabel: 'aws' | 'hashicorp-vault' | 'local-test';
}

let activeContext: ActiveCsfleContext | null = null;

function splitNamespace(ns: string): { db: string; collection: string } {
  const [db, ...rest] = ns.split('.');
  if (!db || rest.length === 0) {
    throw new AppError(
      500,
      'INVALID_KEY_VAULT_NAMESPACE',
      `Invalid CSFLE_KEY_VAULT_NAMESPACE "${ns}". Expected format "db.collection".`
    );
  }
  return { db, collection: rest.join('.') };
}

async function ensureKeyVaultIndexAndDataKey(
  client: ReturnType<typeof mongoose.connection.getClient>,
  clientEncryption: InstanceType<typeof mongoose.mongo.ClientEncryption>,
  kmsProviderName: 'aws' | 'kmip' | 'local',
  masterKey: Record<string, unknown>,
  keyAltName: string
): Promise<InstanceType<typeof mongoose.mongo.BSON.Binary>> {
  const { db, collection } = splitNamespace(env.CSFLE_KEY_VAULT_NAMESPACE);
  const keyVaultColl = client.db(db).collection(collection);

  await keyVaultColl.createIndex(
    { keyAltNames: 1 },
    {
      unique: true,
      partialFilterExpression: { keyAltNames: { $exists: true } }
    }
  );

  const existingKey = await keyVaultColl.findOne({ keyAltNames: keyAltName });
  if (existingKey && existingKey._id) {
    const rawId = existingKey._id as unknown as { buffer?: Buffer };
    if (rawId instanceof mongoose.mongo.BSON.Binary) {
      return rawId;
    }
    if (rawId && Buffer.isBuffer(rawId.buffer)) {
      return new mongoose.mongo.BSON.Binary(rawId.buffer, 4);
    }
  }

  const createdUuid = await clientEncryption.createDataKey(kmsProviderName, {
    masterKey: kmsProviderName === 'local' ? undefined : masterKey,
    keyAltNames: [keyAltName]
  });

  return new mongoose.mongo.BSON.Binary(createdUuid.buffer, 4);
}

/**
 * Initializes MongoDB ClientEncryption using the configured external KMS provider.
 * Throws fail-closed 503 if external KMS credentials are missing.
 */
export async function ensureCsfleContext(): Promise<ActiveCsfleContext> {
  if (activeContext) {
    return activeContext;
  }

  if (mongoose.connection.readyState !== 1) {
    throw new AppError(
      503,
      'DATABASE_UNAVAILABLE',
      'MongoDB connection is required to initialize CSFLE encryption'
    );
  }

  const client = mongoose.connection.getClient();
  const externalConfig = buildExternalKmsConfig();

  if (externalConfig) {
    const clientEncryption = new mongoose.mongo.ClientEncryption(client, {
      keyVaultNamespace: env.CSFLE_KEY_VAULT_NAMESPACE,
      kmsProviders: externalConfig.kmsProviders
    });

    const dataKeyId = await ensureKeyVaultIndexAndDataKey(
      client,
      clientEncryption,
      externalConfig.kmsProviderName,
      externalConfig.masterKey,
      env.CSFLE_KEY_ALT_NAME
    );

    activeContext = {
      clientEncryption,
      dataKeyId,
      keyAltName: env.CSFLE_KEY_ALT_NAME,
      providerLabel: externalConfig.displayProvider === 'aws' ? 'aws' : 'hashicorp-vault'
    };
    setKmsActiveStateForRuntime(true);
    return activeContext;
  }

  if (
    env.KMS_PROVIDER === 'hashicorp-vault' &&
    env.VAULT_ADDR &&
    env.VAULT_TOKEN &&
    env.VAULT_TRANSIT_KEY_NAME
  ) {
    const wrappedKey = await generateVaultTransitWrappedKey();
    const clientEncryption = new mongoose.mongo.ClientEncryption(client, {
      keyVaultNamespace: env.CSFLE_KEY_VAULT_NAMESPACE,
      kmsProviders: {
        local: { key: wrappedKey }
      }
    });

    const dataKeyId = await ensureKeyVaultIndexAndDataKey(
      client,
      clientEncryption,
      'local',
      {},
      env.CSFLE_KEY_ALT_NAME
    );

    activeContext = {
      clientEncryption,
      dataKeyId,
      keyAltName: env.CSFLE_KEY_ALT_NAME,
      providerLabel: 'hashicorp-vault'
    };
    setKmsActiveStateForRuntime(true);
    return activeContext;
  }

  throw new AppError(
    503,
    'KMS_NOT_CONFIGURED',
    'External KMS provider (AWS KMS or HashiCorp Vault) is not configured for live CSFLE encryption.'
  );
}

/**
 * Test-only CSFLE initialization backed by an ephemeral in-memory 96-byte CMK
 * (never hardcoded) so Vitest integration tests verify genuine MongoDB ClientEncryption
 * AEAD_AES_256_CBC_HMAC_SHA_512 BSON Binary storage against mongodb-memory-server.
 */
export async function initializeTestCsfleContext(): Promise<ActiveCsfleContext> {
  if (env.NODE_ENV !== 'test') {
    throw new Error('initializeTestCsfleContext is strictly restricted to NODE_ENV=test');
  }
  if (mongoose.connection.readyState !== 1) {
    throw new Error('MongoDB must be connected before initializing test CSFLE context');
  }

  const client = mongoose.connection.getClient();
  const masterKey = createEphemeralTestMasterKey();

  const clientEncryption = new mongoose.mongo.ClientEncryption(client, {
    keyVaultNamespace: env.CSFLE_KEY_VAULT_NAMESPACE,
    kmsProviders: {
      local: { key: masterKey }
    }
  });

  const dataKeyId = await ensureKeyVaultIndexAndDataKey(
    client,
    clientEncryption,
    'local',
    {},
    env.CSFLE_KEY_ALT_NAME
  );

  activeContext = {
    clientEncryption,
    dataKeyId,
    keyAltName: env.CSFLE_KEY_ALT_NAME,
    providerLabel: 'local-test'
  };
  setKmsActiveStateForRuntime(true);
  return activeContext;
}

export function clearCsfleRuntimeContext(): void {
  activeContext = null;
  setKmsActiveStateForRuntime(false);
}

export function isCsfleContextActive(): boolean {
  return activeContext !== null || getKmsReadinessReport().configured;
}

function binaryToBuffer(binary: InstanceType<typeof mongoose.mongo.BSON.Binary>): Buffer {
  return Buffer.from(binary.buffer);
}

function bufferToCsfleBinary(buffer: Buffer): InstanceType<typeof mongoose.mongo.BSON.Binary> {
  return new mongoose.mongo.BSON.Binary(buffer, 6);
}

/**
 * Encrypts sensitive document attributes into BSON Binary subtype 6 buffers
 * using MongoDB ClientEncryption BEFORE database persistence.
 */
export async function encryptDocumentSensitiveFields(input: SensitiveDocumentInput): Promise<{
  csfleEncryptedFields: ICsfleEncryptedFields;
  encryptionMetadata: IEncryptionMetadata;
  encryptedFieldNames: string[];
}> {
  const ctx = await ensureCsfleContext();
  const csfleEncryptedFields: ICsfleEncryptedFields = {};
  const encryptedFieldNames: string[] = [];

  if (input.subjectName && input.subjectName.trim().length > 0) {
    const encrypted = await ctx.clientEncryption.encrypt(input.subjectName.trim(), {
      algorithm: 'AEAD_AES_256_CBC_HMAC_SHA_512-Random',
      keyId: ctx.dataKeyId
    });
    csfleEncryptedFields.encryptedSubjectName = binaryToBuffer(encrypted);
    encryptedFieldNames.push('encryptedSubjectName');
  }

  if (input.documentNumber && input.documentNumber.trim().length > 0) {
    const encrypted = await ctx.clientEncryption.encrypt(input.documentNumber.trim(), {
      algorithm: 'AEAD_AES_256_CBC_HMAC_SHA_512-Deterministic',
      keyId: ctx.dataKeyId
    });
    csfleEncryptedFields.encryptedDocumentNumber = binaryToBuffer(encrypted);
    encryptedFieldNames.push('encryptedDocumentNumber');
  }

  if (input.dateOfBirth && input.dateOfBirth.trim().length > 0) {
    const encrypted = await ctx.clientEncryption.encrypt(input.dateOfBirth.trim(), {
      algorithm: 'AEAD_AES_256_CBC_HMAC_SHA_512-Random',
      keyId: ctx.dataKeyId
    });
    csfleEncryptedFields.encryptedDateOfBirth = binaryToBuffer(encrypted);
    encryptedFieldNames.push('encryptedDateOfBirth');
  }

  if (input.attributes && Object.keys(input.attributes).length > 0) {
    const encrypted = await ctx.clientEncryption.encrypt(input.attributes, {
      algorithm: 'AEAD_AES_256_CBC_HMAC_SHA_512-Random',
      keyId: ctx.dataKeyId
    });
    csfleEncryptedFields.encryptedAttributes = binaryToBuffer(encrypted);
    encryptedFieldNames.push('encryptedAttributes');
  }

  return {
    csfleEncryptedFields,
    encryptionMetadata: {
      csfleEnabled: true,
      kmsProvider: ctx.providerLabel,
      keyAltName: ctx.keyAltName,
      algorithm: 'AEAD_AES_256_CBC_HMAC_SHA_512-Random',
      schemaVersion: '1.0.0'
    },
    encryptedFieldNames
  };
}

/**
 * Decrypts CSFLE BSON Binary subtype 6 fields ONLY for authorized holder/admin requests.
 */
export async function decryptDocumentSensitiveFields(
  encryptedFields?: ICsfleEncryptedFields
): Promise<DecryptedDocumentFields> {
  if (!encryptedFields) {
    return {};
  }

  const ctx = await ensureCsfleContext();
  const decrypted: DecryptedDocumentFields = {};

  if (encryptedFields.encryptedSubjectName) {
    decrypted.subjectName = (await ctx.clientEncryption.decrypt(
      bufferToCsfleBinary(Buffer.from(encryptedFields.encryptedSubjectName))
    )) as string;
  }

  if (encryptedFields.encryptedDocumentNumber) {
    decrypted.documentNumber = (await ctx.clientEncryption.decrypt(
      bufferToCsfleBinary(Buffer.from(encryptedFields.encryptedDocumentNumber))
    )) as string;
  }

  if (encryptedFields.encryptedDateOfBirth) {
    decrypted.dateOfBirth = (await ctx.clientEncryption.decrypt(
      bufferToCsfleBinary(Buffer.from(encryptedFields.encryptedDateOfBirth))
    )) as string;
  }

  if (encryptedFields.encryptedAttributes) {
    decrypted.attributes = (await ctx.clientEncryption.decrypt(
      bufferToCsfleBinary(Buffer.from(encryptedFields.encryptedAttributes))
    )) as Record<string, unknown>;
  }

  return decrypted;
}

/**
 * Builds the MongoDB Automatic CSFLE schemaMap matching config/csfle-schema.example.json
 * when crypt_shared and external KMS are provisioned.
 */
export function buildAutomaticCsfleSchemaMap(
  dekId: InstanceType<typeof mongoose.mongo.BSON.Binary>
): Record<string, unknown> {
  return {
    'zkpp_vault.documentmetadatas': {
      bsonType: 'object',
      encryptMetadata: {
        keyId: [dekId]
      },
      properties: {
        csfleEncryptedFields: {
          bsonType: 'object',
          properties: {
            encryptedSubjectName: {
              encrypt: {
                bsonType: 'string',
                algorithm: 'AEAD_AES_256_CBC_HMAC_SHA_512-Random'
              }
            },
            encryptedDocumentNumber: {
              encrypt: {
                bsonType: 'string',
                algorithm: 'AEAD_AES_256_CBC_HMAC_SHA_512-Deterministic'
              }
            },
            encryptedDateOfBirth: {
              encrypt: {
                bsonType: 'string',
                algorithm: 'AEAD_AES_256_CBC_HMAC_SHA_512-Random'
              }
            },
            encryptedAttributes: {
              encrypt: {
                bsonType: 'object',
                algorithm: 'AEAD_AES_256_CBC_HMAC_SHA_512-Random'
              }
            }
          }
        }
      }
    }
  };
}

export function getCsflePreparationStatus() {
  const kms = getKmsReadinessReport();
  const operational = activeContext !== null || kms.configured;

  return {
    status: operational ? ('active' as const) : ('prepared_not_active' as const),
    kms,
    protectedFields: CSFLE_FIELD_POLICIES,
    schemaTemplatePath: 'config/csfle-schema.example.json',
    integrationNotes: operational
      ? 'MongoDB ClientEncryption CSFLE is active for encrypting sensitive DocumentMetadata fields as BSON Binary subtype 6 payloads.'
      : 'MongoDB DocumentMetadata stores sensitive fields exclusively as BSON Binary buffers. Configure AWS KMS or HashiCorp Vault credentials in .env to enable live CSFLE encryption.'
  };
}

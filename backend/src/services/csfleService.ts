import { getKmsReadinessReport } from '../config/kms';

export interface CsfleFieldPolicy {
  fieldPath: string;
  bsonType: 'string' | 'object';
  algorithm:
    | 'AEAD_AES_256_CBC_HMAC_SHA_512-Deterministic'
    | 'AEAD_AES_256_CBC_HMAC_SHA_512-Random';
  purpose: string;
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

export function getCsflePreparationStatus() {
  return {
    status: 'prepared_not_active' as const,
    kms: getKmsReadinessReport(),
    protectedFields: CSFLE_FIELD_POLICIES,
    schemaTemplatePath: 'config/csfle-schema.example.json',
    integrationNotes:
      'MongoDB DocumentMetadata stores sensitive fields exclusively as BSON Binary buffers. Live automatic CSFLE requires MongoDB Enterprise/Atlas, mongodb-client-encryption, crypt_shared, and KMS credentials.'
  };
}

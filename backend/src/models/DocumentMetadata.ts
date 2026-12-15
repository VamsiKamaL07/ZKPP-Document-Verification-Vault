import mongoose, { Document, Schema, Types } from 'mongoose';

export type DocumentType =
  | 'national_id'
  | 'passport'
  | 'accreditation_certificate'
  | 'academic_credential'
  | 'other';

export type CredentialCategory =
  | 'age_eligibility'
  | 'professional_accreditation'
  | 'identity_attribute';

export type DocumentLifecycleStatus =
  | 'pending_encryption'
  | 'stored'
  | 'verified'
  | 'rejected'
  | 'revoked'
  | 'expired';

export type CsfleAlgorithm =
  | 'AEAD_AES_256_CBC_HMAC_SHA_512-Deterministic'
  | 'AEAD_AES_256_CBC_HMAC_SHA_512-Random';

/**
 * Sensitive PII fields MUST ONLY be stored as BSON Binary ciphertext
 * produced by MongoDB Client-Side Field-Level Encryption (CSFLE).
 * Plaintext strings are intentionally disallowed in this subdocument.
 */
export interface ICsfleEncryptedFields {
  encryptedSubjectName?: Buffer;
  encryptedDocumentNumber?: Buffer;
  encryptedDateOfBirth?: Buffer;
  encryptedAttributes?: Buffer;
}

export interface IEncryptionMetadata {
  csfleEnabled: boolean;
  kmsProvider: 'aws' | 'hashicorp-vault' | 'local-test' | 'unconfigured';
  keyAltName: string;
  algorithm: CsfleAlgorithm;
  schemaVersion: string;
}

export interface IDocumentFileMetadata {
  fileName?: string;
  fileSizeBytes?: number;
  fileMimeType?: string;
}

export interface IDocumentMetadata extends Document {
  referenceCode: string;
  ownerId: Types.ObjectId;
  documentType: DocumentType;
  credentialCategory: CredentialCategory;
  issuerName: string;
  description?: string;
  fileMetadata?: IDocumentFileMetadata;
  status: DocumentLifecycleStatus;
  rejectionReason?: string;
  sha256Commitment: string;
  merkleLeafHash?: string;
  zkpCommitment?: string;
  encryptionMetadata: IEncryptionMetadata;
  csfleEncryptedFields: ICsfleEncryptedFields;
  issuedAt?: Date;
  expiresAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const csfleEncryptedFieldsSchema = new Schema<ICsfleEncryptedFields>(
  {
    // BSON Binary subtype 6 target fields for MongoDB CSFLE
    encryptedSubjectName: { type: Buffer },
    encryptedDocumentNumber: { type: Buffer },
    encryptedDateOfBirth: { type: Buffer },
    encryptedAttributes: { type: Buffer }
  },
  { _id: false }
);

const encryptionMetadataSchema = new Schema<IEncryptionMetadata>(
  {
    csfleEnabled: { type: Boolean, default: false, required: true },
    kmsProvider: {
      type: String,
      enum: ['aws', 'hashicorp-vault', 'local-test', 'unconfigured'],
      default: 'unconfigured',
      required: true
    },
    keyAltName: {
      type: String,
      required: true,
      trim: true
    },
    algorithm: {
      type: String,
      enum: [
        'AEAD_AES_256_CBC_HMAC_SHA_512-Deterministic',
        'AEAD_AES_256_CBC_HMAC_SHA_512-Random'
      ],
      default: 'AEAD_AES_256_CBC_HMAC_SHA_512-Random',
      required: true
    },
    schemaVersion: {
      type: String,
      default: '1.0.0',
      required: true
    }
  },
  { _id: false }
);

const fileMetadataSchema = new Schema<IDocumentFileMetadata>(
  {
    fileName: { type: String, trim: true, maxlength: 255 },
    fileSizeBytes: { type: Number, min: 0 },
    fileMimeType: { type: String, trim: true, maxlength: 120 }
  },
  { _id: false }
);

const documentMetadataSchema = new Schema<IDocumentMetadata>(
  {
    referenceCode: {
      type: String,
      required: true,
      unique: true,
      index: true,
      default: () => `DOC-${new mongoose.Types.ObjectId().toString().slice(-8).toUpperCase()}`
    },
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    documentType: {
      type: String,
      enum: [
        'national_id',
        'passport',
        'accreditation_certificate',
        'academic_credential',
        'other'
      ],
      required: true,
      index: true
    },
    credentialCategory: {
      type: String,
      enum: ['age_eligibility', 'professional_accreditation', 'identity_attribute'],
      required: true,
      index: true
    },
    issuerName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500
    },
    fileMetadata: {
      type: fileMetadataSchema
    },
    status: {
      type: String,
      enum: ['pending_encryption', 'stored', 'verified', 'rejected', 'revoked', 'expired'],
      default: 'pending_encryption',
      required: true,
      index: true
    },
    rejectionReason: {
      type: String,
      trim: true,
      maxlength: 500
    },
    sha256Commitment: {
      type: String,
      required: true,
      match: /^[a-f0-9]{64}$/i
    },
    merkleLeafHash: {
      type: String,
      match: /^[a-f0-9]{64}$/i
    },
    zkpCommitment: {
      type: String,
      trim: true
    },
    encryptionMetadata: {
      type: encryptionMetadataSchema,
      required: true
    },
    csfleEncryptedFields: {
      type: csfleEncryptedFieldsSchema,
      default: () => ({})
    },
    issuedAt: { type: Date },
    expiresAt: { type: Date, index: true }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

export const DocumentMetadataModel = mongoose.model<IDocumentMetadata>(
  'DocumentMetadata',
  documentMetadataSchema
);

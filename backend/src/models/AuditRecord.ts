import mongoose, { Document, Schema, Types } from 'mongoose';

export type AuditEventType =
  | 'USER_REGISTERED'
  | 'USER_LOGIN'
  | 'USER_ROLE_UPDATED'
  | 'DOCUMENT_METADATA_CREATED'
  | 'DOCUMENT_CSFLE_ENCRYPTED'
  | 'DOCUMENT_CSFLE_DECRYPTED'
  | 'VERIFICATION_REQUESTED'
  | 'PROOF_SUBMITTED'
  | 'PROOF_VERIFIED'
  | 'ZKP_VERIFICATION_REQUESTED'
  | 'ZKP_PROOF_VERIFIED'
  | 'ZKP_PROOF_REJECTED'
  | 'MERKLE_DOCUMENT_REGISTERED'
  | 'MERKLE_INTEGRITY_CHECKED'
  | 'MERKLE_TAMPER_DETECTED'
  | 'CREDENTIAL_REGISTERED'
  | 'CREDENTIAL_REVOKED'
  | 'CREDENTIAL_STATUS_CHECKED'
  | 'APPROVAL_REQUEST_CREATED'
  | 'APPROVAL_DECISION_SUBMITTED'
  | 'APPROVAL_ACTION_EXECUTED'
  | 'KEY_ROTATION_CONFIGURED'
  | 'SYSTEM_HEALTH_CHECK';

export type AuditResourceType =
  | 'User'
  | 'DocumentMetadata'
  | 'VerificationRequest'
  | 'MerkleLedger'
  | 'CredentialRevocation'
  | 'ApprovalRequest'
  | 'System';

export interface IAuditIntegrity {
  hashAlgorithm: 'SHA-256';
  previousHash: string;
  entryHash: string;
  merkleRoot?: string;
  merkleProof: string[];
}

export interface IAuditRecord extends Document {
  sequenceNumber: number;
  eventType: AuditEventType;
  actorId?: Types.ObjectId | string;
  actorRole: string;
  resourceType: AuditResourceType;
  resourceId: string;
  metadata: Record<string, unknown>;
  integrity: IAuditIntegrity;
  createdAt: Date;
}

const auditIntegritySchema = new Schema<IAuditIntegrity>(
  {
    hashAlgorithm: {
      type: String,
      enum: ['SHA-256'],
      default: 'SHA-256',
      required: true
    },
    previousHash: {
      type: String,
      required: true,
      match: /^[a-f0-9]{64}$/
    },
    entryHash: {
      type: String,
      required: true,
      unique: true,
      match: /^[a-f0-9]{64}$/
    },
    merkleRoot: {
      type: String,
      match: /^[a-f0-9]{64}$/
    },
    merkleProof: {
      type: [String],
      default: []
    }
  },
  { _id: false }
);

const auditRecordSchema = new Schema<IAuditRecord>(
  {
    sequenceNumber: {
      type: Number,
      required: true,
      unique: true,
      min: 1
    },
    eventType: {
      type: String,
      enum: [
        'USER_REGISTERED',
        'USER_LOGIN',
        'USER_ROLE_UPDATED',
        'DOCUMENT_METADATA_CREATED',
        'DOCUMENT_CSFLE_ENCRYPTED',
        'DOCUMENT_CSFLE_DECRYPTED',
        'VERIFICATION_REQUESTED',
        'PROOF_SUBMITTED',
        'PROOF_VERIFIED',
        'ZKP_VERIFICATION_REQUESTED',
        'ZKP_PROOF_VERIFIED',
        'ZKP_PROOF_REJECTED',
        'MERKLE_DOCUMENT_REGISTERED',
        'MERKLE_INTEGRITY_CHECKED',
        'MERKLE_TAMPER_DETECTED',
        'CREDENTIAL_REGISTERED',
        'CREDENTIAL_REVOKED',
        'CREDENTIAL_STATUS_CHECKED',
        'APPROVAL_REQUEST_CREATED',
        'APPROVAL_DECISION_SUBMITTED',
        'APPROVAL_ACTION_EXECUTED',
        'KEY_ROTATION_CONFIGURED',
        'SYSTEM_HEALTH_CHECK'
      ],
      required: true,
      index: true
    },
    actorId: {
      type: Schema.Types.Mixed,
      index: true
    },
    actorRole: {
      type: String,
      required: true,
      trim: true
    },
    resourceType: {
      type: String,
      enum: [
        'User',
        'DocumentMetadata',
        'VerificationRequest',
        'MerkleLedger',
        'CredentialRevocation',
        'ApprovalRequest',
        'System'
      ],
      required: true,
      index: true
    },
    resourceId: {
      type: String,
      required: true,
      trim: true
    },
    metadata: {
      type: Schema.Types.Mixed,
      default: {}
    },
    integrity: {
      type: auditIntegritySchema,
      required: true
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false
  }
);

export const AuditRecordModel = mongoose.model<IAuditRecord>('AuditRecord', auditRecordSchema);

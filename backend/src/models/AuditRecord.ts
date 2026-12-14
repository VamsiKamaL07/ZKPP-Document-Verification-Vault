import mongoose, { Document, Schema, Types } from 'mongoose';

export type AuditEventType =
  | 'USER_REGISTERED'
  | 'DOCUMENT_METADATA_CREATED'
  | 'VERIFICATION_REQUESTED'
  | 'PROOF_SUBMITTED'
  | 'PROOF_VERIFIED'
  | 'KEY_ROTATION_CONFIGURED'
  | 'SYSTEM_HEALTH_CHECK';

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
  actorId?: Types.ObjectId;
  actorRole: string;
  resourceType: 'User' | 'DocumentMetadata' | 'VerificationRequest' | 'System';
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
        'DOCUMENT_METADATA_CREATED',
        'VERIFICATION_REQUESTED',
        'PROOF_SUBMITTED',
        'PROOF_VERIFIED',
        'KEY_ROTATION_CONFIGURED',
        'SYSTEM_HEALTH_CHECK'
      ],
      required: true,
      index: true
    },
    actorId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      index: true
    },
    actorRole: {
      type: String,
      required: true,
      trim: true
    },
    resourceType: {
      type: String,
      enum: ['User', 'DocumentMetadata', 'VerificationRequest', 'System'],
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

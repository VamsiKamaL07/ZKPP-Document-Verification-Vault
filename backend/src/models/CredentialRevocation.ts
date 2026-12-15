import mongoose, { Document, Schema } from 'mongoose';

export type CredentialStatus = 'active' | 'revoked' | 'expired';

export interface ICredentialRevocation extends Document {
  credentialId: string;
  credentialCommitment?: string;
  issuerId: string;
  holderRef: string;
  credentialType: 'age_eligibility' | 'numeric_threshold' | 'accreditation' | 'identity_attribute';
  status: CredentialStatus;
  issuedAt: Date;
  expiresAt: Date;
  revokedAt?: Date;
  revokedBy?: string;
  revocationReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const credentialRevocationSchema = new Schema<ICredentialRevocation>(
  {
    credentialId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true
    },
    credentialCommitment: {
      type: String,
      trim: true,
      index: true
    },
    issuerId: {
      type: String,
      required: true,
      trim: true,
      index: true
    },
    holderRef: {
      type: String,
      required: true,
      trim: true
    },
    credentialType: {
      type: String,
      enum: ['age_eligibility', 'numeric_threshold', 'accreditation', 'identity_attribute'],
      required: true
    },
    status: {
      type: String,
      enum: ['active', 'revoked', 'expired'],
      default: 'active',
      required: true,
      index: true
    },
    issuedAt: {
      type: Date,
      default: Date.now,
      required: true
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true
    },
    revokedAt: {
      type: Date
    },
    revokedBy: {
      type: String,
      trim: true
    },
    revocationReason: {
      type: String,
      trim: true,
      maxlength: 500
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

export const CredentialRevocationModel = mongoose.model<ICredentialRevocation>(
  'CredentialRevocation',
  credentialRevocationSchema
);

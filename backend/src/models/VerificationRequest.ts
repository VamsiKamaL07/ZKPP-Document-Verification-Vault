import mongoose, { Document, Schema, Types } from 'mongoose';

export type VerificationClaimType =
  | 'age_over_18'
  | 'age_over_21'
  | 'age_eligibility'
  | 'numeric_threshold'
  | 'accreditation_valid'
  | 'custom_zkp_claim';

export type VerificationStatus =
  | 'requested'
  | 'proof_submitted'
  | 'verified'
  | 'rejected'
  | 'expired';

export interface IZkpVerificationPayload {
  protocol: 'groth16' | 'plonk';
  circuitId: string;
  proofPayload?: Record<string, unknown>;
  publicSignals: string[];
  credentialCommitment?: string;
  cryptographicallyValid?: boolean;
  claimSatisfied?: boolean;
  revocationChecked?: boolean;
  verifiedAt?: Date;
  verifierNotes?: string;
}

export interface IVerificationRequest extends Document {
  requestCode: string;
  requesterId: Types.ObjectId | string;
  holderId: Types.ObjectId | string;
  documentId?: Types.ObjectId | string;
  credentialId?: string;
  claimType: VerificationClaimType;
  claimParameters: {
    minAge?: number;
    requiredThreshold?: number;
    maxAllowedValue?: number;
    requiredAccreditationLevel?: string;
  };
  status: VerificationStatus;
  rejectionReason?: string;
  zkpVerification?: IZkpVerificationPayload;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const zkpVerificationSchema = new Schema<IZkpVerificationPayload>(
  {
    protocol: {
      type: String,
      enum: ['groth16', 'plonk'],
      default: 'groth16',
      required: true
    },
    circuitId: {
      type: String,
      required: true,
      trim: true
    },
    proofPayload: {
      type: Schema.Types.Mixed
    },
    publicSignals: {
      type: [String],
      default: []
    },
    credentialCommitment: {
      type: String,
      trim: true
    },
    cryptographicallyValid: { type: Boolean },
    claimSatisfied: { type: Boolean },
    revocationChecked: { type: Boolean },
    verifiedAt: { type: Date },
    verifierNotes: { type: String, maxlength: 500 }
  },
  { _id: false }
);

const verificationRequestSchema = new Schema<IVerificationRequest>(
  {
    requestCode: {
      type: String,
      required: true,
      unique: true,
      index: true,
      default: () => `VREQ-${new mongoose.Types.ObjectId().toString().slice(-8).toUpperCase()}`
    },
    requesterId: {
      type: Schema.Types.Mixed,
      required: true,
      index: true
    },
    holderId: {
      type: Schema.Types.Mixed,
      required: true,
      index: true
    },
    documentId: {
      type: Schema.Types.Mixed
    },
    credentialId: {
      type: String,
      trim: true,
      index: true
    },
    claimType: {
      type: String,
      enum: [
        'age_over_18',
        'age_over_21',
        'age_eligibility',
        'numeric_threshold',
        'accreditation_valid',
        'custom_zkp_claim'
      ],
      required: true,
      index: true
    },
    claimParameters: {
      minAge: { type: Number, min: 0, max: 150 },
      requiredThreshold: { type: Number, min: 0 },
      maxAllowedValue: { type: Number, min: 0 },
      requiredAccreditationLevel: { type: String, trim: true, maxlength: 100 }
    },
    status: {
      type: String,
      enum: ['requested', 'proof_submitted', 'verified', 'rejected', 'expired'],
      default: 'requested',
      required: true,
      index: true
    },
    rejectionReason: {
      type: String,
      maxlength: 500
    },
    zkpVerification: {
      type: zkpVerificationSchema
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

export const VerificationRequestModel = mongoose.model<IVerificationRequest>(
  'VerificationRequest',
  verificationRequestSchema
);

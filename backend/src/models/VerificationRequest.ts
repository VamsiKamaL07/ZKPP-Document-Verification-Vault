import mongoose, { Document, Schema, Types } from 'mongoose';

export type VerificationClaimType =
  | 'age_over_18'
  | 'age_over_21'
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
  verifiedAt?: Date;
  verifierNotes?: string;
}

export interface IVerificationRequest extends Document {
  requesterId: Types.ObjectId;
  holderId: Types.ObjectId;
  documentId?: Types.ObjectId;
  claimType: VerificationClaimType;
  claimParameters: {
    minAge?: number;
    requiredAccreditationLevel?: string;
  };
  status: VerificationStatus;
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
    verifiedAt: { type: Date },
    verifierNotes: { type: String, maxlength: 500 }
  },
  { _id: false }
);

const verificationRequestSchema = new Schema<IVerificationRequest>(
  {
    requesterId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    holderId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    documentId: {
      type: Schema.Types.ObjectId,
      ref: 'DocumentMetadata'
    },
    claimType: {
      type: String,
      enum: ['age_over_18', 'age_over_21', 'accreditation_valid', 'custom_zkp_claim'],
      required: true,
      index: true
    },
    claimParameters: {
      minAge: { type: Number, min: 0, max: 150 },
      requiredAccreditationLevel: { type: String, trim: true, maxlength: 100 }
    },
    status: {
      type: String,
      enum: ['requested', 'proof_submitted', 'verified', 'rejected', 'expired'],
      default: 'requested',
      required: true,
      index: true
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

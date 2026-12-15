import mongoose, { Document, Schema } from 'mongoose';
import { UserRole } from '../types/express';

export type ApprovalActionType =
  | 'DOCUMENT_UPDATE'
  | 'CREDENTIAL_REVOKE'
  | 'KEY_ROTATION'
  | 'SENSITIVE_RECORD_ACCESS';

export type ApprovalRequestStatus = 'pending' | 'approved' | 'rejected' | 'executed';

export interface IApprovalDecision {
  approverId: string;
  approverEmail: string;
  approverRole: UserRole;
  decision: 'approved' | 'rejected';
  comment?: string;
  decidedAt: Date;
}

export interface IApprovalRequest extends Document {
  requestId: string;
  actionType: ApprovalActionType;
  targetResourceType: 'DocumentMetadata' | 'CredentialRevocation' | 'KMS';
  targetResourceId: string;
  proposedChanges: Record<string, unknown>;
  requestedBy: string;
  requiredApprovals: number;
  authorizedApprovers: string[];
  approvals: IApprovalDecision[];
  status: ApprovalRequestStatus;
  executedAt?: Date;
  executionSummary?: string;
  createdAt: Date;
  updatedAt: Date;
}

const approvalDecisionSchema = new Schema<IApprovalDecision>(
  {
    approverId: { type: String, required: true, trim: true },
    approverEmail: { type: String, required: true, trim: true, lowercase: true },
    approverRole: {
      type: String,
      enum: ['holder', 'verifier', 'admin'],
      required: true
    },
    decision: {
      type: String,
      enum: ['approved', 'rejected'],
      required: true
    },
    comment: { type: String, trim: true, maxlength: 400 },
    decidedAt: { type: Date, default: Date.now, required: true }
  },
  { _id: false }
);

const approvalRequestSchema = new Schema<IApprovalRequest>(
  {
    requestId: {
      type: String,
      required: true,
      unique: true,
      index: true,
      default: () => `APR-${new mongoose.Types.ObjectId().toString().slice(-8).toUpperCase()}`
    },
    actionType: {
      type: String,
      enum: [
        'DOCUMENT_UPDATE',
        'CREDENTIAL_REVOKE',
        'KEY_ROTATION',
        'SENSITIVE_RECORD_ACCESS'
      ],
      required: true,
      index: true
    },
    targetResourceType: {
      type: String,
      enum: ['DocumentMetadata', 'CredentialRevocation', 'KMS'],
      required: true
    },
    targetResourceId: {
      type: String,
      required: true,
      trim: true,
      index: true
    },
    proposedChanges: {
      type: Schema.Types.Mixed,
      default: {}
    },
    requestedBy: {
      type: String,
      required: true,
      trim: true
    },
    requiredApprovals: {
      type: Number,
      required: true,
      min: 2,
      default: 2
    },
    authorizedApprovers: {
      type: [String],
      required: true
    },
    approvals: {
      type: [approvalDecisionSchema],
      default: []
    },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'executed'],
      default: 'pending',
      required: true,
      index: true
    },
    executedAt: { type: Date },
    executionSummary: { type: String, maxlength: 500 }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

export const ApprovalRequestModel = mongoose.model<IApprovalRequest>(
  'ApprovalRequest',
  approvalRequestSchema
);

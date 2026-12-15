import mongoose from 'mongoose';
import { AppError } from '../middleware/errorHandler';
import {
  ApprovalActionType,
  ApprovalRequestModel
} from '../models/ApprovalRequest';
import { DocumentMetadataModel } from '../models/DocumentMetadata';
import { AuthenticatedUser } from '../types/express';
import { appendAuditRecordIfDbReady } from './auditService';
import { revokeCredential } from './revocationService';

function assertDbConnected(): void {
  if (mongoose.connection.readyState !== 1) {
    throw new AppError(
      503,
      'DATABASE_UNAVAILABLE',
      'MongoDB connection is required for multi-party authorization workflows'
    );
  }
}

export async function createApprovalRequest(input: {
  actionType: ApprovalActionType;
  targetResourceType: 'DocumentMetadata' | 'CredentialRevocation' | 'KMS';
  targetResourceId: string;
  proposedChanges: Record<string, unknown>;
  requestedBy: string;
  requesterRole: string;
  requiredApprovals: number;
  authorizedApprovers: string[];
}) {
  assertDbConnected();

  const normalizedApprovers = Array.from(
    new Set(input.authorizedApprovers.map((item) => item.trim().toLowerCase()).filter(Boolean))
  );

  if (input.requiredApprovals < 2) {
    throw new AppError(
      400,
      'INVALID_APPROVAL_THRESHOLD',
      'Multi-party authorization requires at least 2 required approvals'
    );
  }

  if (normalizedApprovers.length < input.requiredApprovals) {
    throw new AppError(
      400,
      'INSUFFICIENT_AUTHORIZED_APPROVERS',
      `At least ${input.requiredApprovals} distinct authorized approvers must be specified`
    );
  }

  const created = await ApprovalRequestModel.create({
    actionType: input.actionType,
    targetResourceType: input.targetResourceType,
    targetResourceId: input.targetResourceId.trim(),
    proposedChanges: input.proposedChanges,
    requestedBy: input.requestedBy,
    requiredApprovals: input.requiredApprovals,
    authorizedApprovers: normalizedApprovers,
    status: 'pending'
  });

  await appendAuditRecordIfDbReady({
    eventType: 'APPROVAL_REQUEST_CREATED',
    actorId: input.requestedBy,
    actorRole: input.requesterRole,
    resourceType: 'ApprovalRequest',
    resourceId: created.requestId,
    metadata: {
      requestId: created.requestId,
      actionType: created.actionType,
      targetResourceType: created.targetResourceType,
      targetResourceId: created.targetResourceId,
      requiredApprovals: created.requiredApprovals
    }
  });

  return created.toObject();
}

async function executeApprovedAction(
  requestDoc: InstanceType<typeof ApprovalRequestModel>,
  executor: AuthenticatedUser
): Promise<string> {
  if (
    requestDoc.actionType === 'DOCUMENT_UPDATE' &&
    requestDoc.targetResourceType === 'DocumentMetadata'
  ) {
    if (!mongoose.Types.ObjectId.isValid(requestDoc.targetResourceId)) {
      throw new AppError(
        400,
        'INVALID_TARGET_DOCUMENT_ID',
        'Target DocumentMetadata ID is invalid'
      );
    }

    const doc = await DocumentMetadataModel.findById(requestDoc.targetResourceId);
    if (!doc) {
      throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Target DocumentMetadata record not found');
    }

    // Only allow safe encrypted/status updates after full quorum approval
    const changes = requestDoc.proposedChanges ?? {};
    if (typeof changes.status === 'string') {
      doc.status = changes.status as typeof doc.status;
    }
    if (typeof changes.sha256Commitment === 'string') {
      doc.sha256Commitment = changes.sha256Commitment;
    }
    if (typeof changes.zkpCommitment === 'string') {
      doc.zkpCommitment = changes.zkpCommitment;
    }
    if (typeof changes.encryptedSubjectNameBase64 === 'string') {
      doc.csfleEncryptedFields.encryptedSubjectName = Buffer.from(
        changes.encryptedSubjectNameBase64,
        'base64'
      );
    }
    if (typeof changes.encryptedAttributesBase64 === 'string') {
      doc.csfleEncryptedFields.encryptedAttributes = Buffer.from(
        changes.encryptedAttributesBase64,
        'base64'
      );
    }

    await doc.save();
    return `Updated DocumentMetadata ${doc._id.toString()} after multi-party approval`;
  }

  if (
    requestDoc.actionType === 'CREDENTIAL_REVOKE' &&
    requestDoc.targetResourceType === 'CredentialRevocation'
  ) {
    const reason =
      typeof requestDoc.proposedChanges?.reason === 'string'
        ? requestDoc.proposedChanges.reason
        : `Revoked via multi-party approval ${requestDoc.requestId}`;

    await revokeCredential({
      identifier: requestDoc.targetResourceId,
      actorId: executor.userId,
      actorRole: executor.role,
      reason
    });
    return `Revoked credential ${requestDoc.targetResourceId} via multi-party approval`;
  }

  return `Approved action ${requestDoc.actionType} recorded for ${requestDoc.targetResourceId}`;
}

export async function submitApprovalDecision(input: {
  requestId: string;
  approver: AuthenticatedUser;
  decision: 'approved' | 'rejected';
  comment?: string;
}) {
  assertDbConnected();

  const requestDoc = await ApprovalRequestModel.findOne({
    requestId: input.requestId.trim()
  });

  if (!requestDoc) {
    throw new AppError(
      404,
      'APPROVAL_REQUEST_NOT_FOUND',
      `Approval request "${input.requestId}" not found`
    );
  }

  if (requestDoc.status !== 'pending') {
    throw new AppError(
      400,
      'REQUEST_ALREADY_FINALIZED',
      `Approval request "${requestDoc.requestId}" is already ${requestDoc.status}`
    );
  }

  const approverIdNorm = input.approver.userId.trim().toLowerCase();
  const approverEmailNorm = input.approver.email.trim().toLowerCase();
  const isAuthorized =
    requestDoc.authorizedApprovers.includes(approverIdNorm) ||
    requestDoc.authorizedApprovers.includes(approverEmailNorm);

  if (!isAuthorized) {
    throw new AppError(
      403,
      'UNAUTHORIZED_APPROVER',
      'User is not listed in authorizedApprovers for this multi-party request'
    );
  }

  const alreadyDecided = requestDoc.approvals.some(
    (entry) =>
      entry.approverId.toLowerCase() === approverIdNorm ||
      entry.approverEmail.toLowerCase() === approverEmailNorm
  );
  if (alreadyDecided) {
    throw new AppError(
      409,
      'DUPLICATE_APPROVAL_DECISION',
      'This participant has already submitted an approval decision for this request'
    );
  }

  requestDoc.approvals.push({
    approverId: input.approver.userId,
    approverEmail: approverEmailNorm,
    approverRole: input.approver.role,
    decision: input.decision,
    comment: input.comment?.trim(),
    decidedAt: new Date()
  });

  if (input.decision === 'rejected') {
    requestDoc.status = 'rejected';
    await requestDoc.save();

    await appendAuditRecordIfDbReady({
      eventType: 'APPROVAL_DECISION_SUBMITTED',
      actorId: input.approver.userId,
      actorRole: input.approver.role,
      resourceType: 'ApprovalRequest',
      resourceId: requestDoc.requestId,
      metadata: {
        requestId: requestDoc.requestId,
        decision: 'rejected',
        resultingStatus: 'rejected'
      }
    });

    return requestDoc.toObject();
  }

  const approvedCount = requestDoc.approvals.filter((a) => a.decision === 'approved').length;

  await appendAuditRecordIfDbReady({
    eventType: 'APPROVAL_DECISION_SUBMITTED',
    actorId: input.approver.userId,
    actorRole: input.approver.role,
    resourceType: 'ApprovalRequest',
    resourceId: requestDoc.requestId,
    metadata: {
      requestId: requestDoc.requestId,
      decision: 'approved',
      approvedCount,
      requiredApprovals: requestDoc.requiredApprovals
    }
  });

  if (approvedCount >= requestDoc.requiredApprovals) {
    requestDoc.status = 'approved';
    const summary = await executeApprovedAction(requestDoc, input.approver);
    requestDoc.status = 'executed';
    requestDoc.executedAt = new Date();
    requestDoc.executionSummary = summary;
    await requestDoc.save();

    await appendAuditRecordIfDbReady({
      eventType: 'APPROVAL_ACTION_EXECUTED',
      actorId: input.approver.userId,
      actorRole: input.approver.role,
      resourceType: 'ApprovalRequest',
      resourceId: requestDoc.requestId,
      metadata: {
        requestId: requestDoc.requestId,
        actionType: requestDoc.actionType,
        targetResourceId: requestDoc.targetResourceId,
        executionSummary: summary
      }
    });
  } else {
    await requestDoc.save();
  }

  return requestDoc.toObject();
}

export async function listApprovalRequests(options?: { status?: string; limit?: number }) {
  assertDbConnected();
  const limit = Math.min(Math.max(options?.limit ?? 50, 1), 200);
  const filter = options?.status ? { status: options.status } : {};
  return ApprovalRequestModel.find(filter).sort({ createdAt: -1 }).limit(limit).lean();
}

export async function getApprovalRequest(requestId: string) {
  assertDbConnected();
  const doc = await ApprovalRequestModel.findOne({ requestId: requestId.trim() }).lean();
  if (!doc) {
    throw new AppError(404, 'APPROVAL_REQUEST_NOT_FOUND', `Approval request "${requestId}" not found`);
  }
  return doc;
}

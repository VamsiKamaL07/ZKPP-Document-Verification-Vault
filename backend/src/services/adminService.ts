import mongoose from 'mongoose';
import { AppError } from '../middleware/errorHandler';
import { AuditRecordModel } from '../models/AuditRecord';
import { CredentialRevocationModel } from '../models/CredentialRevocation';
import { DocumentMetadataModel } from '../models/DocumentMetadata';
import { AccountStatus, UserModel } from '../models/User';
import { VerificationRequestModel, VerificationStatus } from '../models/VerificationRequest';
import { UserRole } from '../types/express';
import { appendAuditRecordIfDbReady } from './auditService';

function assertDbConnected(): void {
  if (mongoose.connection.readyState !== 1) {
    throw new AppError(
      503,
      'DATABASE_UNAVAILABLE',
      'MongoDB connection is required for administrative operations'
    );
  }
}

export async function getAdminDashboardOverview() {
  assertDbConnected();
  const now = new Date();

  const [
    totalUsers,
    totalVerificationRequests,
    successfulVerifications,
    rejectedVerifications,
    pendingRequests,
    expiredRequests,
    revokedCredentials,
    expiredCredentials,
    totalDocuments,
    csfleEncryptedDocuments,
    recentAuditDocs
  ] = await Promise.all([
    UserModel.countDocuments(),
    VerificationRequestModel.countDocuments(),
    VerificationRequestModel.countDocuments({ status: 'verified' }),
    VerificationRequestModel.countDocuments({ status: 'rejected' }),
    VerificationRequestModel.countDocuments({ status: { $in: ['requested', 'proof_submitted'] } }),
    VerificationRequestModel.countDocuments({ status: 'expired' }),
    CredentialRevocationModel.countDocuments({ status: 'revoked' }),
    CredentialRevocationModel.countDocuments({
      $or: [{ status: 'expired' }, { status: 'active', expiresAt: { $lte: now } }]
    }),
    DocumentMetadataModel.countDocuments(),
    DocumentMetadataModel.countDocuments({ 'encryptionMetadata.csfleEnabled': true }),
    AuditRecordModel.find().sort({ sequenceNumber: -1 }).limit(15).lean()
  ]);

  const recentSecurityActivities = recentAuditDocs.map((rec) => ({
    sequenceNumber: rec.sequenceNumber,
    eventType: rec.eventType,
    actorRole: rec.actorRole,
    resourceType: rec.resourceType,
    resourceId: rec.resourceId,
    entryHash: rec.integrity.entryHash,
    createdAt: rec.createdAt
  }));

  return {
    metrics: {
      totalUsers,
      totalVerificationRequests,
      successfulVerifications,
      rejectedVerifications,
      pendingRequests,
      expiredRequests,
      revokedCredentials,
      expiredCredentials,
      totalDocuments,
      csfleEncryptedDocuments
    },
    recentSecurityActivities
  };
}

export async function listAdminVerificationLogs(options?: {
  status?: VerificationStatus;
  search?: string;
  limit?: number;
  offset?: number;
}) {
  assertDbConnected();

  const limit = Math.min(Math.max(options?.limit ?? 50, 1), 200);
  const offset = Math.max(options?.offset ?? 0, 0);
  const filter: Record<string, unknown> = {};

  if (options?.status) {
    filter.status = options.status;
  }

  if (options?.search && options.search.trim()) {
    const escaped = options.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    filter.$or = [{ requestCode: regex }, { claimType: regex }, { credentialId: regex }];
  }

  const [requests, total] = await Promise.all([
    VerificationRequestModel.find(filter)
      .select('-zkpVerification.proofPayload')
      .sort({ createdAt: -1 })
      .skip(offset)
      .limit(limit)
      .lean(),
    VerificationRequestModel.countDocuments(filter)
  ]);

  const requestCodes = requests.map((r) => r.requestCode);
  const credentialIds = requests
    .map((r) => r.credentialId)
    .filter((id): id is string => Boolean(id));
  const commitments = requests
    .map((r) => r.zkpVerification?.credentialCommitment)
    .filter((c): c is string => Boolean(c));

  const [auditDocs, credentialDocs] = await Promise.all([
    requestCodes.length > 0
      ? AuditRecordModel.find({
          resourceType: 'VerificationRequest',
          resourceId: { $in: requestCodes }
        })
          .sort({ sequenceNumber: -1 })
          .lean()
      : [],
    credentialIds.length > 0 || commitments.length > 0
      ? CredentialRevocationModel.find({
          $or: [
            ...(credentialIds.length > 0 ? [{ credentialId: { $in: credentialIds } }] : []),
            ...(commitments.length > 0 ? [{ credentialCommitment: { $in: commitments } }] : [])
          ]
        }).lean()
      : []
  ]);

  const auditByResource = new Map<string, (typeof auditDocs)[number]>();
  for (const audit of auditDocs) {
    if (!auditByResource.has(audit.resourceId)) {
      auditByResource.set(audit.resourceId, audit);
    }
  }

  const credByIdentifier = new Map<string, (typeof credentialDocs)[number]>();
  for (const cred of credentialDocs) {
    credByIdentifier.set(cred.credentialId, cred);
    if (cred.credentialCommitment) {
      credByIdentifier.set(cred.credentialCommitment, cred);
    }
  }

  const now = new Date();
  const logs = requests.map((reqDoc) => {
    const linkedAudit = auditByResource.get(reqDoc.requestCode);
    const credKey = reqDoc.credentialId || reqDoc.zkpVerification?.credentialCommitment;
    const linkedCred = credKey ? credByIdentifier.get(credKey) : undefined;

    let credentialStatus: 'active' | 'revoked' | 'expired' | 'not_registered' = 'not_registered';
    if (linkedCred) {
      credentialStatus =
        linkedCred.status === 'active' && linkedCred.expiresAt <= now
          ? 'expired'
          : linkedCred.status;
    }

    return {
      requestCode: reqDoc.requestCode,
      timestamp: reqDoc.zkpVerification?.verifiedAt ?? reqDoc.createdAt,
      status: reqDoc.status,
      claimType: reqDoc.claimType,
      rejectionReason: reqDoc.rejectionReason ?? null,
      publicProofResult: reqDoc.zkpVerification
        ? {
            protocol: reqDoc.zkpVerification.protocol,
            circuitId: reqDoc.zkpVerification.circuitId,
            cryptographicallyValid: Boolean(reqDoc.zkpVerification.cryptographicallyValid),
            claimSatisfied: Boolean(reqDoc.zkpVerification.claimSatisfied),
            publicSignalsCount: reqDoc.zkpVerification.publicSignals?.length ?? 0,
            verifierNotes: reqDoc.zkpVerification.verifierNotes ?? null
          }
        : null,
      credentialStatus,
      auditReference: linkedAudit
        ? {
            sequenceNumber: linkedAudit.sequenceNumber,
            entryHash: linkedAudit.integrity.entryHash,
            eventType: linkedAudit.eventType
          }
        : null
    };
  });

  return {
    logs,
    total,
    limit,
    offset
  };
}

export async function listAdminUsers(options?: {
  role?: UserRole;
  search?: string;
  limit?: number;
}) {
  assertDbConnected();

  const limit = Math.min(Math.max(options?.limit ?? 100, 1), 200);
  const filter: Record<string, unknown> = {};

  if (options?.role) {
    filter.role = options.role;
  }

  if (options?.search && options.search.trim()) {
    const escaped = options.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    filter.$or = [{ displayName: regex }, { email: regex }, { organizationId: regex }];
  }

  const users = await UserModel.find(filter)
    .select('-passwordHash')
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();

  return users.map((u) => ({
    id: String(u._id),
    displayName: u.displayName,
    email: u.email,
    role: u.role,
    organizationId: u.organizationId ?? null,
    status: u.status,
    authProvider: u.authProvider,
    createdAt: u.createdAt
  }));
}

export async function updateAdminUserRoleOrStatus(input: {
  targetUserId: string;
  role?: UserRole;
  status?: AccountStatus;
  actorId: string;
  actorRole: UserRole;
}) {
  assertDbConnected();

  if (!mongoose.Types.ObjectId.isValid(input.targetUserId)) {
    throw new AppError(400, 'INVALID_USER_ID', 'Target user ID is invalid');
  }

  if (
    input.targetUserId === input.actorId &&
    ((input.role && input.role !== 'admin') || (input.status && input.status !== 'active'))
  ) {
    throw new AppError(
      400,
      'CANNOT_MODIFY_OWN_ADMIN_ROLE',
      'Administrators cannot demote or suspend their own active session'
    );
  }

  const userDoc = await UserModel.findById(input.targetUserId);
  if (!userDoc) {
    throw new AppError(404, 'USER_NOT_FOUND', 'Target user account not found');
  }

  const previousRole = userDoc.role;
  const previousStatus = userDoc.status;

  if (input.role) {
    userDoc.role = input.role;
  }
  if (input.status) {
    userDoc.status = input.status;
  }

  await userDoc.save();

  await appendAuditRecordIfDbReady({
    eventType: 'USER_ROLE_UPDATED',
    actorId: input.actorId,
    actorRole: input.actorRole,
    resourceType: 'User',
    resourceId: String(userDoc._id),
    metadata: {
      previousRole,
      newRole: userDoc.role,
      previousStatus,
      newStatus: userDoc.status
    }
  });

  return {
    id: String(userDoc._id),
    displayName: userDoc.displayName,
    email: userDoc.email,
    role: userDoc.role,
    organizationId: userDoc.organizationId ?? null,
    status: userDoc.status,
    authProvider: userDoc.authProvider,
    createdAt: userDoc.createdAt
  };
}

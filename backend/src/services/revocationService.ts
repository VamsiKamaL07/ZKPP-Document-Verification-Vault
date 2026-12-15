import mongoose from 'mongoose';
import { AppError } from '../middleware/errorHandler';
import {
  CredentialRevocationModel,
  CredentialStatus
} from '../models/CredentialRevocation';
import { appendAuditRecordIfDbReady } from './auditService';

function assertDbConnected(): void {
  if (mongoose.connection.readyState !== 1) {
    throw new AppError(
      503,
      'DATABASE_UNAVAILABLE',
      'MongoDB connection is required for credential revocation registry operations'
    );
  }
}

export async function registerCredential(input: {
  credentialId: string;
  credentialCommitment?: string;
  issuerId: string;
  holderRef: string;
  credentialType: 'age_eligibility' | 'numeric_threshold' | 'accreditation' | 'identity_attribute';
  expiresAt: Date;
  actorId?: string;
  actorRole?: string;
}) {
  assertDbConnected();

  const normalizedId = input.credentialId.trim();
  const existing = await CredentialRevocationModel.findOne({ credentialId: normalizedId }).lean();
  if (existing) {
    throw new AppError(
      409,
      'CREDENTIAL_ALREADY_REGISTERED',
      `Credential "${normalizedId}" already exists in the revocation registry`
    );
  }

  const now = new Date();
  const initialStatus: CredentialStatus = input.expiresAt <= now ? 'expired' : 'active';

  const created = await CredentialRevocationModel.create({
    credentialId: normalizedId,
    credentialCommitment: input.credentialCommitment?.trim() || undefined,
    issuerId: input.issuerId.trim(),
    holderRef: input.holderRef.trim(),
    credentialType: input.credentialType,
    status: initialStatus,
    issuedAt: now,
    expiresAt: input.expiresAt
  });

  await appendAuditRecordIfDbReady({
    eventType: 'CREDENTIAL_REGISTERED',
    actorId: input.actorId,
    actorRole: input.actorRole ?? 'system',
    resourceType: 'CredentialRevocation',
    resourceId: normalizedId,
    metadata: {
      credentialId: normalizedId,
      credentialType: input.credentialType,
      status: initialStatus,
      expiresAt: input.expiresAt.toISOString()
    }
  });

  return created.toObject();
}

export interface CredentialStatusReport {
  found: boolean;
  credentialId: string;
  credentialCommitment?: string;
  status: CredentialStatus | 'not_registered';
  isValid: boolean;
  reason: string;
  expiresAt?: Date;
  revokedAt?: Date;
  revocationReason?: string;
}

export async function checkCredentialStatus(
  identifier: string,
  options?: { audit?: boolean; actorId?: string; actorRole?: string }
): Promise<CredentialStatusReport> {
  assertDbConnected();

  const trimmed = identifier.trim();
  const record = await CredentialRevocationModel.findOne({
    $or: [{ credentialId: trimmed }, { credentialCommitment: trimmed }]
  });

  if (!record) {
    if (options?.audit) {
      await appendAuditRecordIfDbReady({
        eventType: 'CREDENTIAL_STATUS_CHECKED',
        actorId: options.actorId,
        actorRole: options.actorRole ?? 'system',
        resourceType: 'CredentialRevocation',
        resourceId: trimmed,
        metadata: { found: false, status: 'not_registered' }
      });
    }

    return {
      found: false,
      credentialId: trimmed,
      status: 'not_registered',
      isValid: false,
      reason: 'Credential identifier is not registered in the revocation registry'
    };
  }

  const now = new Date();
  let effectiveStatus: CredentialStatus = record.status;

  if (record.status === 'active' && record.expiresAt <= now) {
    effectiveStatus = 'expired';
    record.status = 'expired';
    await record.save();
  }

  let isValid = false;
  let reason = 'Credential is active and valid';

  if (effectiveStatus === 'active') {
    isValid = true;
  } else if (effectiveStatus === 'revoked') {
    reason = record.revocationReason
      ? `Credential revoked: ${record.revocationReason}`
      : 'Credential has been revoked';
  } else if (effectiveStatus === 'expired') {
    reason = `Credential expired at ${record.expiresAt.toISOString()}`;
  }

  if (options?.audit) {
    await appendAuditRecordIfDbReady({
      eventType: 'CREDENTIAL_STATUS_CHECKED',
      actorId: options.actorId,
      actorRole: options.actorRole ?? 'system',
      resourceType: 'CredentialRevocation',
      resourceId: record.credentialId,
      metadata: {
        found: true,
        status: effectiveStatus,
        isValid
      }
    });
  }

  return {
    found: true,
    credentialId: record.credentialId,
    credentialCommitment: record.credentialCommitment,
    status: effectiveStatus,
    isValid,
    reason,
    expiresAt: record.expiresAt,
    revokedAt: record.revokedAt,
    revocationReason: record.revocationReason
  };
}

export async function revokeCredential(input: {
  identifier: string;
  actorId: string;
  actorRole: string;
  reason: string;
}) {
  assertDbConnected();

  const trimmed = input.identifier.trim();
  const record = await CredentialRevocationModel.findOne({
    $or: [{ credentialId: trimmed }, { credentialCommitment: trimmed }]
  });

  if (!record) {
    throw new AppError(
      404,
      'CREDENTIAL_NOT_FOUND',
      `Credential "${trimmed}" not found in the revocation registry`
    );
  }

  if (record.status === 'revoked') {
    throw new AppError(
      409,
      'CREDENTIAL_ALREADY_REVOKED',
      `Credential "${record.credentialId}" is already revoked`
    );
  }

  record.status = 'revoked';
  record.revokedAt = new Date();
  record.revokedBy = input.actorId;
  record.revocationReason = input.reason.trim();
  await record.save();

  await appendAuditRecordIfDbReady({
    eventType: 'CREDENTIAL_REVOKED',
    actorId: input.actorId,
    actorRole: input.actorRole,
    resourceType: 'CredentialRevocation',
    resourceId: record.credentialId,
    metadata: {
      credentialId: record.credentialId,
      revokedBy: input.actorId,
      reason: record.revocationReason
    }
  });

  return record.toObject();
}

export async function listCredentials(options?: {
  status?: CredentialStatus;
  limit?: number;
}) {
  assertDbConnected();

  const limit = Math.min(Math.max(options?.limit ?? 100, 1), 200);
  const filter: Record<string, unknown> = {};
  if (options?.status) {
    filter.status = options.status;
  }

  const records = await CredentialRevocationModel.find(filter)
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();

  const now = new Date();
  return records.map((rec) => ({
    ...rec,
    effectiveStatus:
      rec.status === 'active' && new Date(rec.expiresAt) <= now ? 'expired' : rec.status
  }));
}

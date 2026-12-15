import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import * as snarkjs from 'snarkjs';
import type { Groth16Proof } from 'snarkjs';
import { env } from '../config/env';
import { AppError } from '../middleware/errorHandler';
import { CredentialRevocationModel } from '../models/CredentialRevocation';
import { VerificationRequestModel } from '../models/VerificationRequest';
import { appendAuditRecordIfDbReady } from './auditService';
import { checkCredentialStatus } from './revocationService';

export type SupportedCircuitId = 'age_eligibility' | 'numeric_threshold';

const FORBIDDEN_PRIVATE_INPUT_KEYS = [
  'birthYear',
  'birthMonth',
  'birthDay',
  'dateOfBirth',
  'dob',
  'credentialSalt',
  'credentialValue',
  'documentNumber',
  'subjectName',
  'ssn'
];

const verificationKeyCache = new Map<SupportedCircuitId, Record<string, unknown>>();

function loadVerificationKey(circuitId: SupportedCircuitId): Record<string, unknown> {
  const cached = verificationKeyCache.get(circuitId);
  if (cached) {
    return cached;
  }

  const keyPath = path.join(env.ZKP_VERIFICATION_KEYS_DIR, `${circuitId}_verification_key.json`);
  if (!fs.existsSync(keyPath)) {
    throw new AppError(
      500,
      'ZKP_VERIFICATION_KEY_MISSING',
      `Verification key not found for circuit "${circuitId}" at ${keyPath}`
    );
  }

  const parsed = JSON.parse(fs.readFileSync(keyPath, 'utf8')) as Record<string, unknown>;
  verificationKeyCache.set(circuitId, parsed);
  return parsed;
}

export function assertNoPrivateInputsExposed(payload: Record<string, unknown>): void {
  const lowerKeys = new Set(Object.keys(payload).map((k) => k.toLowerCase()));
  for (const forbidden of FORBIDDEN_PRIVATE_INPUT_KEYS) {
    if (lowerKeys.has(forbidden.toLowerCase())) {
      throw new AppError(
        400,
        'PRIVACY_VIOLATION_PRIVATE_INPUTS_FORBIDDEN',
        `Private input field "${forbidden}" must never be transmitted to the backend verification API.`
      );
    }
  }
}

export interface VerifyZkpInput {
  circuitId: SupportedCircuitId;
  proof: Groth16Proof;
  publicSignals: string[];
  requestCode?: string;
  credentialId?: string;
  expectedMinAge?: number;
  expectedRequiredThreshold?: number;
  actorId?: string;
  actorRole?: string;
}

export interface VerifyZkpResult {
  verified: boolean;
  cryptographicallyValid: boolean;
  claimSatisfied: boolean;
  circuitId: SupportedCircuitId;
  credentialCommitment: string;
  revocationStatus: string;
  reason: string;
  requestCode?: string;
  publicMetadata: Record<string, string | number | boolean>;
  verifiedAt: string;
}

export async function verifyZeroKnowledgeProof(
  input: VerifyZkpInput
): Promise<VerifyZkpResult> {
  const verificationKey = loadVerificationKey(input.circuitId);

  const expectedSignalLength = input.circuitId === 'age_eligibility' ? 6 : 4;
  if (input.publicSignals.length !== expectedSignalLength) {
    throw new AppError(
      400,
      'INVALID_PUBLIC_SIGNALS',
      `Circuit "${input.circuitId}" requires exactly ${expectedSignalLength} public signals, received ${input.publicSignals.length}`
    );
  }

  let cryptographicallyValid = false;
  try {
    cryptographicallyValid = await snarkjs.groth16.verify(
      verificationKey,
      input.publicSignals,
      input.proof
    );
  } catch {
    cryptographicallyValid = false;
  }

  const outcomeSignal = input.publicSignals[0];
  const credentialCommitment = input.publicSignals[1];
  const claimSatisfied = outcomeSignal === '1';

  const publicMetadata: Record<string, string | number | boolean> =
    input.circuitId === 'age_eligibility'
      ? {
          isEligible: claimSatisfied,
          currentYear: Number(input.publicSignals[2]),
          currentMonth: Number(input.publicSignals[3]),
          currentDay: Number(input.publicSignals[4]),
          minAge: Number(input.publicSignals[5])
        }
      : {
          meetsThreshold: claimSatisfied,
          requiredThreshold: Number(input.publicSignals[2]),
          maxAllowedValue: Number(input.publicSignals[3])
        };

  let verified = cryptographicallyValid && claimSatisfied;
  let reason = 'Zero-knowledge proof cryptographically verified and claim satisfied';
  let revocationStatus = 'not_checked';

  if (!cryptographicallyValid) {
    verified = false;
    reason = 'Invalid Groth16 cryptographic proof or tampered public signals';
  } else if (!claimSatisfied) {
    verified = false;
    reason =
      input.circuitId === 'age_eligibility'
        ? 'Proof is valid, but age threshold requirement is NOT satisfied'
        : 'Proof is valid, but numeric credential threshold is NOT satisfied';
  }

  // Enforce expected threshold parameters if provided by verifier/request
  if (verified && input.circuitId === 'age_eligibility' && input.expectedMinAge !== undefined) {
    const proofMinAge = Number(input.publicSignals[5]);
    if (proofMinAge !== input.expectedMinAge) {
      verified = false;
      reason = `Proof minAge (${proofMinAge}) does not match required minAge (${input.expectedMinAge})`;
    }
  }

  if (
    verified &&
    input.circuitId === 'numeric_threshold' &&
    input.expectedRequiredThreshold !== undefined
  ) {
    const proofThreshold = Number(input.publicSignals[2]);
    if (proofThreshold !== input.expectedRequiredThreshold) {
      verified = false;
      reason = `Proof threshold (${proofThreshold}) does not match required threshold (${input.expectedRequiredThreshold})`;
    }
  }

  // Dynamic revocation & expiration check when DB is connected
  if (mongoose.connection.readyState === 1) {
    const lookupIdentifier = input.credentialId?.trim() || credentialCommitment;
    const registered = await CredentialRevocationModel.findOne({
      $or: [
        { credentialId: lookupIdentifier },
        { credentialCommitment: credentialCommitment }
      ]
    }).lean();

    if (registered || input.credentialId) {
      const statusReport = await checkCredentialStatus(lookupIdentifier, {
        audit: false
      });
      revocationStatus = statusReport.status;

      if (!statusReport.isValid) {
        verified = false;
        reason = statusReport.reason;
      }
    } else {
      revocationStatus = 'unregistered_self_asserted';
    }

    if (input.requestCode) {
      const reqDoc = await VerificationRequestModel.findOne({
        requestCode: input.requestCode.trim()
      });

      if (!reqDoc) {
        throw new AppError(
          404,
          'VERIFICATION_REQUEST_NOT_FOUND',
          `Verification request "${input.requestCode}" was not found`
        );
      }

      if (reqDoc.expiresAt <= new Date()) {
        reqDoc.status = 'expired';
        await reqDoc.save();
        throw new AppError(400, 'VERIFICATION_REQUEST_EXPIRED', 'Verification request has expired');
      }

      reqDoc.status = verified ? 'verified' : 'rejected';
      reqDoc.rejectionReason = verified ? undefined : reason;
      reqDoc.zkpVerification = {
        protocol: 'groth16',
        circuitId: input.circuitId,
        proofPayload: input.proof as unknown as Record<string, unknown>,
        publicSignals: input.publicSignals,
        credentialCommitment,
        cryptographicallyValid,
        claimSatisfied,
        revocationChecked: revocationStatus !== 'not_checked',
        verifiedAt: new Date(),
        verifierNotes: reason
      };
      await reqDoc.save();
    }
  }

  const verifiedAt = new Date().toISOString();

  await appendAuditRecordIfDbReady({
    eventType: verified ? 'ZKP_PROOF_VERIFIED' : 'ZKP_PROOF_REJECTED',
    actorId: input.actorId,
    actorRole: input.actorRole ?? 'verifier',
    resourceType: 'VerificationRequest',
    resourceId: input.requestCode?.trim() || credentialCommitment,
    metadata: {
      circuitId: input.circuitId,
      verified,
      cryptographicallyValid,
      claimSatisfied,
      revocationStatus,
      credentialCommitment,
      publicMetadata
    }
  });

  return {
    verified,
    cryptographicallyValid,
    claimSatisfied,
    circuitId: input.circuitId,
    credentialCommitment,
    revocationStatus,
    reason,
    requestCode: input.requestCode,
    publicMetadata,
    verifiedAt
  };
}

export async function createVerificationRequestRecord(input: {
  requesterId: string;
  requesterRole: string;
  holderId: string;
  credentialId?: string;
  claimType:
    | 'age_over_18'
    | 'age_over_21'
    | 'age_eligibility'
    | 'numeric_threshold'
    | 'accreditation_valid'
    | 'custom_zkp_claim';
  claimParameters?: {
    minAge?: number;
    requiredThreshold?: number;
    maxAllowedValue?: number;
    requiredAccreditationLevel?: string;
  };
  expiresInMinutes?: number;
}) {
  if (mongoose.connection.readyState !== 1) {
    throw new AppError(
      503,
      'DATABASE_UNAVAILABLE',
      'MongoDB connection required to persist verification requests'
    );
  }

  const expiresAt = new Date(Date.now() + (input.expiresInMinutes ?? 60) * 60_000);
  const created = await VerificationRequestModel.create({
    requesterId: input.requesterId,
    holderId: input.holderId,
    credentialId: input.credentialId?.trim() || undefined,
    claimType: input.claimType,
    claimParameters: input.claimParameters ?? {},
    status: 'requested',
    expiresAt
  });

  await appendAuditRecordIfDbReady({
    eventType: 'ZKP_VERIFICATION_REQUESTED',
    actorId: input.requesterId,
    actorRole: input.requesterRole,
    resourceType: 'VerificationRequest',
    resourceId: created.requestCode,
    metadata: {
      requestCode: created.requestCode,
      claimType: created.claimType,
      claimParameters: created.claimParameters,
      expiresAt: expiresAt.toISOString()
    }
  });

  return created.toObject();
}

export async function listVerificationRequests(options?: {
  limit?: number;
  actorId?: string;
  actorRole?: string;
}) {
  if (mongoose.connection.readyState !== 1) {
    throw new AppError(
      503,
      'DATABASE_UNAVAILABLE',
      'MongoDB connection required to query verification requests'
    );
  }

  const limit = Math.min(Math.max(options?.limit ?? 50, 1), 200);
  const filter =
    options?.actorRole === 'holder' && options.actorId
      ? { $or: [{ holderId: options.actorId }, { requesterId: options.actorId }] }
      : {};

  return VerificationRequestModel.find(filter)
    .select('-zkpVerification.proofPayload')
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();
}

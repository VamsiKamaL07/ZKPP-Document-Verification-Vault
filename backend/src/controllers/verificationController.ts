import { NextFunction, Request, Response } from 'express';
import { getZkpReadinessStatus } from '../services/verificationService';
import {
  assertNoPrivateInputsExposed,
  createVerificationRequestRecord,
  listVerificationRequests,
  verifyZeroKnowledgeProof
} from '../services/zkpService';

export function getVerificationReadiness(_req: Request, res: Response): void {
  res.status(200).json({
    success: true,
    data: getZkpReadinessStatus()
  });
}

export async function getVerificationRequests(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const limit = req.query.limit ? Number(req.query.limit) : undefined;
    const requests = await listVerificationRequests({
      limit,
      actorId: req.user?.userId,
      actorRole: req.user?.role
    });
    res.status(200).json({
      success: true,
      data: {
        requests
      }
    });
  } catch (error) {
    next(error);
  }
}

export async function createVerificationRequest(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const created = await createVerificationRequestRecord({
      requesterId: req.user?.userId ?? req.body.requesterId ?? 'anonymous-verifier',
      requesterRole: req.user?.role ?? 'verifier',
      holderId: req.body.holderId,
      credentialId: req.body.credentialId,
      claimType: req.body.claimType,
      claimParameters: req.body.claimParameters,
      expiresInMinutes: req.body.expiresInMinutes
    });

    res.status(201).json({
      success: true,
      data: {
        request: created
      }
    });
  } catch (error) {
    next(error);
  }
}

export async function verifyZkpSubmission(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    assertNoPrivateInputsExposed(req.body as Record<string, unknown>);

    const result = await verifyZeroKnowledgeProof({
      circuitId: req.body.circuitId,
      proof: req.body.proof,
      publicSignals: req.body.publicSignals,
      requestCode: req.body.requestCode,
      credentialId: req.body.credentialId,
      expectedMinAge: req.body.expectedMinAge,
      expectedRequiredThreshold: req.body.expectedRequiredThreshold,
      actorId: req.user?.userId,
      actorRole: req.user?.role ?? 'verifier'
    });

    res.status(200).json({
      success: true,
      data: result
    });
  } catch (error) {
    next(error);
  }
}

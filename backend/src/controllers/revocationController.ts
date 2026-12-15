import { NextFunction, Request, Response } from 'express';
import {
  checkCredentialStatus,
  listCredentials,
  registerCredential,
  revokeCredential
} from '../services/revocationService';
import { CredentialStatus } from '../models/CredentialRevocation';

export async function registerCredentialInRegistry(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const credential = await registerCredential({
      credentialId: req.body.credentialId,
      credentialCommitment: req.body.credentialCommitment,
      issuerId: req.body.issuerId ?? req.user?.organizationId ?? req.user?.userId ?? 'trusted-issuer',
      holderRef: req.body.holderRef,
      credentialType: req.body.credentialType,
      expiresAt: new Date(req.body.expiresAt),
      actorId: req.user?.userId,
      actorRole: req.user?.role
    });

    res.status(201).json({
      success: true,
      data: { credential }
    });
  } catch (error) {
    next(error);
  }
}

export async function inspectCredentialStatus(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const report = await checkCredentialStatus(String(req.params.identifier), {
      audit: true,
      actorId: req.user?.userId,
      actorRole: req.user?.role ?? 'verifier'
    });

    res.status(report.found ? 200 : 404).json({
      success: report.found,
      data: report
    });
  } catch (error) {
    next(error);
  }
}

export async function revokeCredentialHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const updated = await revokeCredential({
      identifier: String(req.params.identifier),
      actorId: req.user!.userId,
      actorRole: req.user!.role,
      reason: req.body.reason
    });

    res.status(200).json({
      success: true,
      data: { credential: updated }
    });
  } catch (error) {
    next(error);
  }
}

export async function listCredentialsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const status =
      typeof req.query.status === 'string' && req.query.status.trim()
        ? (req.query.status.trim() as CredentialStatus)
        : undefined;
    const limit = req.query.limit ? Number(req.query.limit) : 100;
    const credentials = await listCredentials({ status, limit });

    res.status(200).json({
      success: true,
      data: {
        total: credentials.length,
        credentials
      }
    });
  } catch (error) {
    next(error);
  }
}

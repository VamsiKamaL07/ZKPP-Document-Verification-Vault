import { NextFunction, Request, Response } from 'express';
import { AppError } from '../middleware/errorHandler';
import { getZkpReadinessStatus } from '../services/verificationService';

export function getVerificationReadiness(_req: Request, res: Response): void {
  res.status(200).json({
    success: true,
    data: getZkpReadinessStatus()
  });
}

export function createVerificationRequestPlaceholder(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  // Input is validated by Zod middleware before reaching here; actual persistence &
  // SnarkJS proof workflow are deferred to Phase 2+.
  next(
    new AppError(
      501,
      'ZKP_VERIFICATION_NOT_IMPLEMENTED',
      `Verification request validation succeeded for claimType="${String(req.body?.claimType ?? '')}", but ZKP verification workflow is not yet implemented in Phase 1.`
    )
  );
}

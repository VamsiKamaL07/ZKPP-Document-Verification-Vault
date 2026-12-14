import { NextFunction, Request, Response } from 'express';
import { AppError } from '../middleware/errorHandler';
import { getCsflePreparationStatus } from '../services/csfleService';

export function getDocumentVaultStatus(_req: Request, res: Response): void {
  res.status(200).json({
    success: true,
    data: getCsflePreparationStatus()
  });
}

export function submitDocumentPlaceholder(
  _req: Request,
  _res: Response,
  next: NextFunction
): void {
  next(
    new AppError(
      501,
      'DOCUMENT_SUBMISSION_NOT_IMPLEMENTED',
      'Document submission and CSFLE encryption pipeline are reserved for Phase 2 implementation.'
    )
  );
}

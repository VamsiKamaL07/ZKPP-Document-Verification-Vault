import { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { AppError } from '../middleware/errorHandler';
import { DocumentMetadataModel } from '../models/DocumentMetadata';
import { getCsflePreparationStatus } from '../services/csfleService';

export function getDocumentVaultStatus(_req: Request, res: Response): void {
  res.status(200).json({
    success: true,
    data: getCsflePreparationStatus()
  });
}

export async function listDocumentsMetadata(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (mongoose.connection.readyState !== 1) {
      throw new AppError(
        503,
        'DATABASE_UNAVAILABLE',
        'MongoDB connection is required to query document metadata'
      );
    }

    const filter =
      req.user?.role === 'admin'
        ? {}
        : { ownerId: req.user!.userId };

    const documents = await DocumentMetadataModel.find(filter)
      .select('-csfleEncryptedFields')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    res.status(200).json({
      success: true,
      data: {
        total: documents.length,
        documents
      }
    });
  } catch (error) {
    next(error);
  }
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
      'Live CSFLE document encryption pipeline is reserved for Phase 4 KMS provisioning.'
    )
  );
}

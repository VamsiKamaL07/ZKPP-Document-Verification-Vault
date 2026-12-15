import { NextFunction, Request, Response } from 'express';
import {
  getMerkleLedgerSummary,
  registerDocumentInLedger,
  verifyDocumentIntegrity
} from '../services/merkleService';

export async function getIntegritySummary(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const summary = await getMerkleLedgerSummary();
    res.status(200).json({
      success: true,
      data: summary
    });
  } catch (error) {
    next(error);
  }
}

export async function anchorDocumentIntegrity(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const entry = await registerDocumentInLedger({
      documentId: req.body.documentId,
      documentHash: req.body.documentHash,
      actorId: req.user?.userId ?? 'unknown-actor',
      actorRole: req.user?.role ?? 'holder'
    });

    res.status(201).json({
      success: true,
      data: { entry }
    });
  } catch (error) {
    next(error);
  }
}

export async function checkDocumentIntegrity(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const report = await verifyDocumentIntegrity({
      documentId: req.body.documentId,
      candidateDocumentHash: req.body.candidateDocumentHash,
      actorId: req.user?.userId,
      actorRole: req.user?.role ?? 'verifier'
    });

    res.status(200).json({
      success: true,
      data: report
    });
  } catch (error) {
    next(error);
  }
}

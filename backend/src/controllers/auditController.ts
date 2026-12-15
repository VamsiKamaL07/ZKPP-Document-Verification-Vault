import { NextFunction, Request, Response } from 'express';
import { AuditEventType } from '../models/AuditRecord';
import {
  computeMerkleRoot,
  GENESIS_HASH,
  listAuditRecords,
  verifyPersistedAuditChain
} from '../services/auditService';

export function getAuditIntegrityStatus(_req: Request, res: Response): void {
  res.status(200).json({
    success: true,
    data: {
      status: 'hash-chain-active',
      hashAlgorithm: 'SHA-256',
      genesisHash: GENESIS_HASH,
      merkleTreeSupported: true,
      sampleEmptyRoot: computeMerkleRoot([]),
      notes:
        'SHA-256 tamper-evident hash chain logging and chain verification endpoints are active.'
    }
  });
}

export async function getAuditRecordsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const limit = req.query.limit ? Number(req.query.limit) : 50;
    const offset = req.query.offset ? Number(req.query.offset) : 0;
    const eventType =
      typeof req.query.eventType === 'string'
        ? (req.query.eventType as AuditEventType)
        : undefined;

    const result = await listAuditRecords({ limit, offset, eventType });
    res.status(200).json({
      success: true,
      data: result
    });
  } catch (error) {
    next(error);
  }
}

export async function verifyAuditChainHandler(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const verification = await verifyPersistedAuditChain();
    res.status(verification.valid ? 200 : 409).json({
      success: verification.valid,
      data: verification
    });
  } catch (error) {
    next(error);
  }
}

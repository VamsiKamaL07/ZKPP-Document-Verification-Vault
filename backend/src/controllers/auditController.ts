import { Request, Response } from 'express';
import { computeMerkleRoot, GENESIS_HASH } from '../services/auditService';

export function getAuditIntegrityStatus(_req: Request, res: Response): void {
  res.status(200).json({
    success: true,
    data: {
      status: 'hash-primitives-ready',
      hashAlgorithm: 'SHA-256',
      genesisHash: GENESIS_HASH,
      merkleTreeSupported: true,
      sampleEmptyRoot: computeMerkleRoot([]),
      notes:
        'SHA-256 hash-chain and Merkle root computation utilities are implemented; automated persistence on domain events will be connected in Phase 2+.'
    }
  });
}

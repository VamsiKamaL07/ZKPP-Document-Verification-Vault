import { createHash } from 'node:crypto';
import { AuditEventType } from '../models/AuditRecord';

export const GENESIS_HASH = '0'.repeat(64);

export interface AuditHashInput {
  sequenceNumber: number;
  eventType: AuditEventType;
  actorRole: string;
  resourceType: 'User' | 'DocumentMetadata' | 'VerificationRequest' | 'System';
  resourceId: string;
  metadata: Record<string, unknown>;
  previousHash: string;
  timestampIso: string;
}

function canonicalize(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalize(item)).join(',')}]`;
  }
  const record = value as Record<string, unknown>;
  const sortedKeys = Object.keys(record).sort();
  const entries = sortedKeys.map((key) => `${JSON.stringify(key)}:${canonicalize(record[key])}`);
  return `{${entries.join(',')}}`;
}

export function sha256Hex(payload: string): string {
  return createHash('sha256').update(payload, 'utf8').digest('hex');
}

export function computeAuditEntryHash(input: AuditHashInput): string {
  return sha256Hex(canonicalize(input));
}

export interface ChainableAuditEntry extends AuditHashInput {
  entryHash: string;
}

export function verifyAuditHashChain(entries: ChainableAuditEntry[]): {
  valid: boolean;
  checkedCount: number;
  brokenAtSequence?: number;
} {
  let expectedPreviousHash = GENESIS_HASH;

  for (const entry of entries) {
    if (entry.previousHash !== expectedPreviousHash) {
      return {
        valid: false,
        checkedCount: entries.length,
        brokenAtSequence: entry.sequenceNumber
      };
    }

    const recomputed = computeAuditEntryHash({
      sequenceNumber: entry.sequenceNumber,
      eventType: entry.eventType,
      actorRole: entry.actorRole,
      resourceType: entry.resourceType,
      resourceId: entry.resourceId,
      metadata: entry.metadata,
      previousHash: entry.previousHash,
      timestampIso: entry.timestampIso
    });

    if (recomputed !== entry.entryHash) {
      return {
        valid: false,
        checkedCount: entries.length,
        brokenAtSequence: entry.sequenceNumber
      };
    }

    expectedPreviousHash = entry.entryHash;
  }

  return {
    valid: true,
    checkedCount: entries.length
  };
}

/**
 * Computes a binary SHA-256 Merkle root from leaf hex digests.
 * Odd layers duplicate the final leaf (standard Bitcoin-style balanced padding).
 */
export function computeMerkleRoot(leafHashes: string[]): string | null {
  if (leafHashes.length === 0) {
    return null;
  }

  let currentLayer = [...leafHashes];
  while (currentLayer.length > 1) {
    const nextLayer: string[] = [];
    for (let i = 0; i < currentLayer.length; i += 2) {
      const left = currentLayer[i];
      const right = currentLayer[i + 1] ?? left;
      nextLayer.push(sha256Hex(`${left}${right}`));
    }
    currentLayer = nextLayer;
  }

  return currentLayer[0];
}

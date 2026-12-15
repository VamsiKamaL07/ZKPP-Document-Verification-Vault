import { createHash } from 'node:crypto';
import mongoose from 'mongoose';
import { AppError } from '../middleware/errorHandler';
import {
  AuditEventType,
  AuditRecordModel,
  AuditResourceType
} from '../models/AuditRecord';

export const GENESIS_HASH = '0'.repeat(64);

const FORBIDDEN_AUDIT_METADATA_KEYS = new Set([
  'password',
  'passwordhash',
  'privatekey',
  'secret',
  'jwtsecret',
  'token',
  'accesstoken',
  'birthyear',
  'birthmonth',
  'birthday',
  'dateofbirth',
  'dob',
  'credentialvalue',
  'credentialsalt',
  'documentnumber',
  'subjectname',
  'ssn',
  'rawdocument',
  'rawcontent'
]);

export interface AuditHashInput {
  sequenceNumber: number;
  eventType: AuditEventType;
  actorRole: string;
  resourceType: AuditResourceType;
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

export function sha256Hex(payload: string | Buffer): string {
  return createHash('sha256').update(payload).digest('hex');
}

export function computeAuditEntryHash(input: AuditHashInput): string {
  return sha256Hex(canonicalize(input));
}

export function sanitizeAuditMetadata(
  input: Record<string, unknown>
): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    const normalized = key.toLowerCase();
    if (FORBIDDEN_AUDIT_METADATA_KEYS.has(normalized)) {
      sanitized[key] = '[REDACTED]';
      continue;
    }
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      sanitized[key] = sanitizeAuditMetadata(value as Record<string, unknown>);
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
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
 * Odd layers duplicate the final leaf (standard balanced padding).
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

// Serialize audit writes in-process so sequenceNumber and previousHash stay strictly monotonic
let auditWriteQueue: Promise<unknown> = Promise.resolve();

export interface AppendAuditInput {
  eventType: AuditEventType;
  actorId?: string;
  actorRole: string;
  resourceType: AuditResourceType;
  resourceId: string;
  metadata?: Record<string, unknown>;
  merkleRoot?: string;
}

export async function appendAuditRecord(input: AppendAuditInput) {
  if (mongoose.connection.readyState !== 1) {
    throw new AppError(503, 'DATABASE_UNAVAILABLE', 'MongoDB connection required for audit logging');
  }

  const task = auditWriteQueue.then(async () => {
    const lastRecord = await AuditRecordModel.findOne()
      .sort({ sequenceNumber: -1 })
      .lean();

    const sequenceNumber = lastRecord ? lastRecord.sequenceNumber + 1 : 1;
    const previousHash = lastRecord ? lastRecord.integrity.entryHash : GENESIS_HASH;
    const timestamp = new Date();
    const timestampIso = timestamp.toISOString();
    const sanitizedMetadata = sanitizeAuditMetadata({
      ...(input.metadata ?? {}),
      timestampIso
    });

    const entryHash = computeAuditEntryHash({
      sequenceNumber,
      eventType: input.eventType,
      actorRole: input.actorRole,
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      metadata: sanitizedMetadata,
      previousHash,
      timestampIso
    });

    const created = await AuditRecordModel.create({
      sequenceNumber,
      eventType: input.eventType,
      actorId: input.actorId,
      actorRole: input.actorRole,
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      metadata: sanitizedMetadata,
      integrity: {
        hashAlgorithm: 'SHA-256',
        previousHash,
        entryHash,
        merkleRoot: input.merkleRoot,
        merkleProof: []
      },
      createdAt: timestamp
    });

    return created.toObject();
  });

  auditWriteQueue = task.catch(() => undefined);
  return task;
}

export async function appendAuditRecordIfDbReady(input: AppendAuditInput): Promise<void> {
  if (mongoose.connection.readyState !== 1) {
    return;
  }
  await appendAuditRecord(input);
}

export async function listAuditRecords(options: {
  limit?: number;
  offset?: number;
  eventType?: AuditEventType;
}) {
  if (mongoose.connection.readyState !== 1) {
    throw new AppError(503, 'DATABASE_UNAVAILABLE', 'MongoDB connection required for audit queries');
  }

  const limit = Math.min(Math.max(options.limit ?? 50, 1), 200);
  const offset = Math.max(options.offset ?? 0, 0);
  const filter = options.eventType ? { eventType: options.eventType } : {};

  const [records, total] = await Promise.all([
    AuditRecordModel.find(filter)
      .sort({ sequenceNumber: -1 })
      .skip(offset)
      .limit(limit)
      .lean(),
    AuditRecordModel.countDocuments(filter)
  ]);

  return {
    records,
    total,
    limit,
    offset
  };
}

export async function verifyPersistedAuditChain() {
  if (mongoose.connection.readyState !== 1) {
    throw new AppError(503, 'DATABASE_UNAVAILABLE', 'MongoDB connection required for audit chain verification');
  }

  const records = await AuditRecordModel.find().sort({ sequenceNumber: 1 }).lean();

  if (records.length === 0) {
    return {
      valid: true,
      checkedCount: 0,
      latestSequence: 0,
      latestHash: GENESIS_HASH
    };
  }

  // Verify strict sequence continuity 1..N as well as cryptographic hash chaining
  const chainEntries: ChainableAuditEntry[] = [];
  for (let i = 0; i < records.length; i += 1) {
    const rec = records[i];
    if (rec.sequenceNumber !== i + 1) {
      return {
        valid: false,
        checkedCount: records.length,
        brokenAtSequence: i + 1,
        reason: `Sequence gap detected at position ${i + 1}`
      };
    }
    const timestampIso =
      typeof rec.metadata?.timestampIso === 'string'
        ? rec.metadata.timestampIso
        : new Date(rec.createdAt).toISOString();

    chainEntries.push({
      sequenceNumber: rec.sequenceNumber,
      eventType: rec.eventType,
      actorRole: rec.actorRole,
      resourceType: rec.resourceType,
      resourceId: rec.resourceId,
      metadata: (rec.metadata ?? {}) as Record<string, unknown>,
      previousHash: rec.integrity.previousHash,
      entryHash: rec.integrity.entryHash,
      timestampIso
    });
  }

  const verification = verifyAuditHashChain(chainEntries);
  const lastRecord = records[records.length - 1];

  return {
    ...verification,
    latestSequence: lastRecord.sequenceNumber,
    latestHash: lastRecord.integrity.entryHash
  };
}

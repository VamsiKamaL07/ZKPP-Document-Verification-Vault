import mongoose from 'mongoose';
import { AppError } from '../middleware/errorHandler';
import {
  IMerkleProofStep,
  MerkleLedgerEntryModel,
  MerkleSnapshotModel
} from '../models/MerkleLedger';
import { appendAuditRecordIfDbReady, sha256Hex } from './auditService';

export interface BuiltMerkleTree {
  root: string;
  levels: string[][];
  getProof: (leafIndex: number) => IMerkleProofStep[];
}

export function computeDocumentLeafHash(documentId: string, documentHash: string): string {
  return sha256Hex(`${documentId.trim()}:${documentHash.toLowerCase()}`);
}

export function buildMerkleTree(leafHashes: string[]): BuiltMerkleTree {
  if (leafHashes.length === 0) {
    throw new AppError(400, 'EMPTY_MERKLE_LEAVES', 'Cannot build a Merkle tree with zero leaves');
  }

  const levels: string[][] = [[...leafHashes]];
  let current = [...leafHashes];

  while (current.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < current.length; i += 2) {
      const left = current[i];
      const right = current[i + 1] ?? left;
      next.push(sha256Hex(`${left}${right}`));
    }
    levels.push(next);
    current = next;
  }

  const getProof = (leafIndex: number): IMerkleProofStep[] => {
    if (leafIndex < 0 || leafIndex >= leafHashes.length) {
      throw new AppError(400, 'INVALID_LEAF_INDEX', 'Merkle leaf index out of bounds');
    }

    const proof: IMerkleProofStep[] = [];
    let idx = leafIndex;

    for (let levelIdx = 0; levelIdx < levels.length - 1; levelIdx += 1) {
      const layer = levels[levelIdx];
      const isRightNode = idx % 2 === 1;
      const siblingIdx = isRightNode ? idx - 1 : idx + 1;
      const siblingHash = layer[siblingIdx] ?? layer[idx];

      proof.push({
        position: isRightNode ? 'left' : 'right',
        hash: siblingHash
      });

      idx = Math.floor(idx / 2);
    }

    return proof;
  };

  return {
    root: current[0],
    levels,
    getProof
  };
}

export function verifyMerkleProof(
  leafHash: string,
  proof: IMerkleProofStep[],
  expectedRoot: string
): boolean {
  let computed = leafHash.toLowerCase();

  for (const step of proof) {
    const sibling = step.hash.toLowerCase();
    computed =
      step.position === 'left'
        ? sha256Hex(`${sibling}${computed}`)
        : sha256Hex(`${computed}${sibling}`);
  }

  return computed === expectedRoot.toLowerCase();
}

function assertDbConnected(): void {
  if (mongoose.connection.readyState !== 1) {
    throw new AppError(
      503,
      'DATABASE_UNAVAILABLE',
      'MongoDB connection is required for Merkle integrity ledger operations'
    );
  }
}

export async function registerDocumentInLedger(input: {
  documentId: string;
  documentHash: string;
  actorId: string;
  actorRole: string;
}) {
  assertDbConnected();

  const normalizedDocId = input.documentId.trim();
  const normalizedHash = input.documentHash.trim().toLowerCase();

  const existing = await MerkleLedgerEntryModel.findOne({ documentId: normalizedDocId }).lean();
  if (existing) {
    throw new AppError(
      409,
      'DOCUMENT_ALREADY_IN_LEDGER',
      `Document "${normalizedDocId}" is already anchored in the Merkle ledger`
    );
  }

  const leafHash = computeDocumentLeafHash(normalizedDocId, normalizedHash);
  const existingEntries = await MerkleLedgerEntryModel.find().sort({ leafIndex: 1 }).lean();
  const nextIndex = existingEntries.length;
  const allLeaves = [...existingEntries.map((entry) => entry.leafHash), leafHash];

  const tree = buildMerkleTree(allLeaves);
  const latestSnapshot = await MerkleSnapshotModel.findOne()
    .sort({ treeVersion: -1 })
    .lean();
  const treeVersion = latestSnapshot ? latestSnapshot.treeVersion + 1 : 1;

  await MerkleSnapshotModel.create({
    treeVersion,
    merkleRoot: tree.root,
    leafCount: allLeaves.length,
    leaves: allLeaves
  });

  // Update existing entries so every entry's proof validates against the latest Merkle root
  if (existingEntries.length > 0) {
    const bulkOps = existingEntries.map((entry, idx) => ({
      updateOne: {
        filter: { _id: entry._id },
        update: {
          $set: {
            merkleRoot: tree.root,
            merkleProof: tree.getProof(idx),
            treeVersion
          }
        }
      }
    }));
    await MerkleLedgerEntryModel.bulkWrite(bulkOps);
  }

  const newProof = tree.getProof(nextIndex);
  const createdEntry = await MerkleLedgerEntryModel.create({
    documentId: normalizedDocId,
    documentHash: normalizedHash,
    leafHash,
    leafIndex: nextIndex,
    merkleRoot: tree.root,
    merkleProof: newProof,
    treeVersion,
    createdBy: input.actorId
  });

  await appendAuditRecordIfDbReady({
    eventType: 'MERKLE_DOCUMENT_REGISTERED',
    actorId: input.actorId,
    actorRole: input.actorRole,
    resourceType: 'MerkleLedger',
    resourceId: normalizedDocId,
    merkleRoot: tree.root,
    metadata: {
      documentId: normalizedDocId,
      leafIndex: nextIndex,
      treeVersion,
      merkleRoot: tree.root
    }
  });

  return createdEntry.toObject();
}

export async function verifyDocumentIntegrity(input: {
  documentId: string;
  candidateDocumentHash: string;
  actorId?: string;
  actorRole?: string;
}) {
  assertDbConnected();

  const normalizedDocId = input.documentId.trim();
  const normalizedCandidateHash = input.candidateDocumentHash.trim().toLowerCase();

  const entry = await MerkleLedgerEntryModel.findOne({ documentId: normalizedDocId }).lean();
  if (!entry) {
    throw new AppError(
      404,
      'LEDGER_ENTRY_NOT_FOUND',
      `No Merkle integrity ledger record found for document "${normalizedDocId}"`
    );
  }

  const latestSnapshot = await MerkleSnapshotModel.findOne()
    .sort({ treeVersion: -1 })
    .lean();
  const authoritativeRoot = latestSnapshot?.merkleRoot ?? entry.merkleRoot;

  const candidateLeafHash = computeDocumentLeafHash(normalizedDocId, normalizedCandidateHash);
  const hashMatchesStored = normalizedCandidateHash === entry.documentHash;
  const merkleProofValid = verifyMerkleProof(
    candidateLeafHash,
    entry.merkleProof,
    authoritativeRoot
  );
  const intact = hashMatchesStored && merkleProofValid;

  await appendAuditRecordIfDbReady({
    eventType: intact ? 'MERKLE_INTEGRITY_CHECKED' : 'MERKLE_TAMPER_DETECTED',
    actorId: input.actorId,
    actorRole: input.actorRole ?? 'system',
    resourceType: 'MerkleLedger',
    resourceId: normalizedDocId,
    merkleRoot: authoritativeRoot,
    metadata: {
      documentId: normalizedDocId,
      intact,
      hashMatchesStored,
      merkleProofValid,
      treeVersion: latestSnapshot?.treeVersion ?? entry.treeVersion
    }
  });

  return {
    documentId: normalizedDocId,
    intact,
    tampered: !intact,
    hashMatchesStored,
    merkleProofValid,
    expectedDocumentHash: entry.documentHash,
    candidateLeafHash,
    merkleRoot: authoritativeRoot,
    treeVersion: latestSnapshot?.treeVersion ?? entry.treeVersion,
    leafIndex: entry.leafIndex
  };
}

export async function getMerkleLedgerSummary() {
  assertDbConnected();
  const [latestSnapshot, totalEntries] = await Promise.all([
    MerkleSnapshotModel.findOne().sort({ treeVersion: -1 }).lean(),
    MerkleLedgerEntryModel.countDocuments()
  ]);

  return {
    totalDocuments: totalEntries,
    latestTreeVersion: latestSnapshot?.treeVersion ?? 0,
    latestMerkleRoot: latestSnapshot?.merkleRoot ?? null,
    updatedAt: latestSnapshot?.createdAt ?? null
  };
}

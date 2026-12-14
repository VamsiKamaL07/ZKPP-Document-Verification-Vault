import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import { DocumentMetadataModel } from '../src/models/DocumentMetadata';
import { UserModel } from '../src/models/User';
import { VerificationRequestModel } from '../src/models/VerificationRequest';
import {
  computeAuditEntryHash,
  computeMerkleRoot,
  GENESIS_HASH,
  sha256Hex,
  verifyAuditHashChain
} from '../src/services/auditService';

describe('Audit Integrity Primitives & Mongoose Models', () => {
  it('computes deterministic SHA-256 hash chains and detects tampering', () => {
    const entry1Input = {
      sequenceNumber: 1,
      eventType: 'USER_REGISTERED' as const,
      actorRole: 'holder',
      resourceType: 'User' as const,
      resourceId: 'user-1',
      metadata: { role: 'holder', org: 'acme' },
      previousHash: GENESIS_HASH,
      timestampIso: '2026-12-14T00:00:00.000Z'
    };
    const entry1Hash = computeAuditEntryHash(entry1Input);

    const entry2Input = {
      sequenceNumber: 2,
      eventType: 'VERIFICATION_REQUESTED' as const,
      actorRole: 'verifier',
      resourceType: 'VerificationRequest' as const,
      resourceId: 'req-1',
      metadata: { claimType: 'age_over_18' },
      previousHash: entry1Hash,
      timestampIso: '2026-12-14T00:05:00.000Z'
    };
    const entry2Hash = computeAuditEntryHash(entry2Input);

    const validResult = verifyAuditHashChain([
      { ...entry1Input, entryHash: entry1Hash },
      { ...entry2Input, entryHash: entry2Hash }
    ]);
    expect(validResult.valid).toBe(true);
    expect(validResult.checkedCount).toBe(2);

    const tamperedResult = verifyAuditHashChain([
      { ...entry1Input, entryHash: entry1Hash },
      { ...entry2Input, metadata: { claimType: 'age_over_21' }, entryHash: entry2Hash }
    ]);
    expect(tamperedResult.valid).toBe(false);
    expect(tamperedResult.brokenAtSequence).toBe(2);
  });

  it('computes balanced SHA-256 Merkle roots', () => {
    const leafA = sha256Hex('leaf-a');
    const leafB = sha256Hex('leaf-b');
    const leafC = sha256Hex('leaf-c');

    expect(computeMerkleRoot([])).toBeNull();
    expect(computeMerkleRoot([leafA])).toBe(leafA);

    const expectedRootAB = sha256Hex(`${leafA}${leafB}`);
    expect(computeMerkleRoot([leafA, leafB])).toBe(expectedRootAB);

    const expectedRightCC = sha256Hex(`${leafC}${leafC}`);
    expect(computeMerkleRoot([leafA, leafB, leafC])).toBe(
      sha256Hex(`${expectedRootAB}${expectedRightCC}`)
    );
  });

  it('validates User, DocumentMetadata (CSFLE binary fields), and VerificationRequest schemas', () => {
    const user = new UserModel({
      email: 'holder@example.com',
      displayName: 'Test Holder',
      role: 'holder'
    });
    expect(user.validateSync()).toBeUndefined();

    const doc = new DocumentMetadataModel({
      ownerId: new mongoose.Types.ObjectId(),
      documentType: 'national_id',
      credentialCategory: 'age_eligibility',
      issuerName: 'National Registry',
      sha256Commitment: sha256Hex('encrypted-envelope'),
      encryptionMetadata: {
        csfleEnabled: false,
        kmsProvider: 'unconfigured',
        keyAltName: 'zkpp-holder-dek-v1',
        algorithm: 'AEAD_AES_256_CBC_HMAC_SHA_512-Random',
        schemaVersion: '1.0.0'
      },
      csfleEncryptedFields: {
        encryptedSubjectName: Buffer.from('ciphertext-placeholder'),
        encryptedDateOfBirth: Buffer.from('ciphertext-placeholder')
      }
    });
    expect(doc.validateSync()).toBeUndefined();

    const verification = new VerificationRequestModel({
      requesterId: new mongoose.Types.ObjectId(),
      holderId: new mongoose.Types.ObjectId(),
      claimType: 'age_over_18',
      claimParameters: { minAge: 18 },
      expiresAt: new Date(Date.now() + 3600_000)
    });
    expect(verification.validateSync()).toBeUndefined();
  });
});

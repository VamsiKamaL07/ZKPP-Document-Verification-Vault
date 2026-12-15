import path from 'node:path';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import * as snarkjs from 'snarkjs';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { AuditRecordModel } from '../src/models/AuditRecord';
import { DocumentMetadataModel } from '../src/models/DocumentMetadata';
import { sha256Hex } from '../src/services/auditService';

const FRONTEND_ZKP_DIR = path.resolve(__dirname, '../../frontend/public/zkp');

describe('ZKP Verification, Merkle Integrity, Revocation, Multi-Party Approvals, and Audit Chain', () => {
  const app = createApp();
  let mongoServer: MongoMemoryServer;

  let holderToken = '';
  let holderId = '';
  let verifierToken = '';
  let verifierId = '';
  let admin1Token = '';
  let admin1Id = '';
  let admin2Token = '';
  let admin2Id = '';

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
  }, 60_000);

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  beforeEach(async () => {
    const collections = await mongoose.connection.db!.collections();
    for (const collection of collections) {
      await collection.deleteMany({});
    }

    const holderRes = await request(app).post('/api/v1/auth/register').send({
      displayName: 'Alice Holder',
      email: 'alice@holder.test',
      password: 'Password123!',
      role: 'holder'
    });
    holderToken = holderRes.body.data.accessToken;
    holderId = holderRes.body.data.user.id;

    const verifierRes = await request(app).post('/api/v1/auth/register').send({
      displayName: 'Org Verifier',
      email: 'verifier@org.test',
      password: 'Password123!',
      role: 'verifier',
      organizationId: 'org-acme'
    });
    verifierToken = verifierRes.body.data.accessToken;
    verifierId = verifierRes.body.data.user.id;

    const admin1Res = await request(app).post('/api/v1/auth/register').send({
      displayName: 'Admin One',
      email: 'admin1@vault.test',
      password: 'Password123!',
      role: 'admin'
    });
    admin1Token = admin1Res.body.data.accessToken;
    admin1Id = admin1Res.body.data.user.id;

    const admin2Res = await request(app).post('/api/v1/auth/register').send({
      displayName: 'Admin Two',
      email: 'admin2@vault.test',
      password: 'Password123!',
      role: 'admin'
    });
    admin2Token = admin2Res.body.data.accessToken;
    admin2Id = admin2Res.body.data.user.id;
  });

  it('verifies valid Groth16 age_eligibility & numeric_threshold proofs and rejects invalid/tampered/private-input payloads', async () => {
    const ageWasm = path.join(FRONTEND_ZKP_DIR, 'age_eligibility.wasm');
    const ageZkey = path.join(FRONTEND_ZKP_DIR, 'age_eligibility_final.zkey');

    const { proof: validAgeProof, publicSignals: validAgeSignals } =
      await snarkjs.groth16.fullProve(
        {
          birthYear: 1998,
          birthMonth: 4,
          birthDay: 12,
          credentialSalt: '111222333444555666',
          currentYear: 2026,
          currentMonth: 12,
          currentDay: 15,
          minAge: 18
        },
        ageWasm,
        ageZkey
      );

    // Create a verification request first
    const createReqRes = await request(app)
      .post('/api/v1/verifications/requests')
      .set('Authorization', `Bearer ${verifierToken}`)
      .send({
        holderId,
        claimType: 'age_eligibility',
        claimParameters: { minAge: 18 }
      });
    expect(createReqRes.status).toBe(201);
    const requestCode = createReqRes.body.data.request.requestCode as string;

    // 1. Valid proof succeeds and updates VerificationRequest
    const verifyRes = await request(app)
      .post('/api/v1/verifications/verify')
      .set('Authorization', `Bearer ${verifierToken}`)
      .send({
        circuitId: 'age_eligibility',
        proof: validAgeProof,
        publicSignals: validAgeSignals,
        requestCode,
        expectedMinAge: 18
      });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.verified).toBe(true);
    expect(verifyRes.body.data.cryptographicallyValid).toBe(true);
    expect(verifyRes.body.data.claimSatisfied).toBe(true);

    // 2. Tampered public signals MUST fail cryptographic verification
    const tamperedSignals = [...validAgeSignals];
    tamperedSignals[5] = '21';
    const tamperedRes = await request(app).post('/api/v1/verifications/verify').send({
      circuitId: 'age_eligibility',
      proof: validAgeProof,
      publicSignals: tamperedSignals
    });
    expect(tamperedRes.status).toBe(200);
    expect(tamperedRes.body.data.verified).toBe(false);
    expect(tamperedRes.body.data.cryptographicallyValid).toBe(false);

    // 3. Underage proof produces isEligible=0 and is rejected
    const { proof: underageProof, publicSignals: underageSignals } =
      await snarkjs.groth16.fullProve(
        {
          birthYear: 2013,
          birthMonth: 8,
          birthDay: 1,
          credentialSalt: '999888777666555',
          currentYear: 2026,
          currentMonth: 12,
          currentDay: 15,
          minAge: 18
        },
        ageWasm,
        ageZkey
      );
    const underageRes = await request(app).post('/api/v1/verifications/verify').send({
      circuitId: 'age_eligibility',
      proof: underageProof,
      publicSignals: underageSignals
    });
    expect(underageRes.status).toBe(200);
    expect(underageRes.body.data.verified).toBe(false);
    expect(underageRes.body.data.cryptographicallyValid).toBe(true);
    expect(underageRes.body.data.claimSatisfied).toBe(false);

    // 4. Exposing private inputs in API payload is rejected with 400
    const privacyViolationRes = await request(app).post('/api/v1/verifications/verify').send({
      circuitId: 'age_eligibility',
      proof: validAgeProof,
      publicSignals: validAgeSignals,
      birthYear: 1998
    });
    expect(privacyViolationRes.status).toBe(400);
    expect(privacyViolationRes.body.error.code).toBe(
      'PRIVACY_VIOLATION_PRIVATE_INPUTS_FORBIDDEN'
    );

    // 5. Malformed proof structure rejected with 400
    const malformedRes = await request(app).post('/api/v1/verifications/verify').send({
      circuitId: 'age_eligibility',
      proof: { protocol: 'groth16' },
      publicSignals: ['1']
    });
    expect(malformedRes.status).toBe(400);
    expect(malformedRes.body.error.code).toBe('VALIDATION_ERROR');

    // 6. Numeric threshold circuit verifies cleanly
    const numWasm = path.join(FRONTEND_ZKP_DIR, 'numeric_threshold.wasm');
    const numZkey = path.join(FRONTEND_ZKP_DIR, 'numeric_threshold_final.zkey');
    const { proof: numProof, publicSignals: numSignals } = await snarkjs.groth16.fullProve(
      {
        credentialValue: 92,
        credentialSalt: '444333222111',
        requiredThreshold: 75,
        maxAllowedValue: 100
      },
      numWasm,
      numZkey
    );
    const numRes = await request(app).post('/api/v1/verifications/verify').send({
      circuitId: 'numeric_threshold',
      proof: numProof,
      publicSignals: numSignals,
      expectedRequiredThreshold: 75
    });
    expect(numRes.status).toBe(200);
    expect(numRes.body.data.verified).toBe(true);
  });

  it('enforces dynamic credential revocation and expiration checks during verification', async () => {
    const ageWasm = path.join(FRONTEND_ZKP_DIR, 'age_eligibility.wasm');
    const ageZkey = path.join(FRONTEND_ZKP_DIR, 'age_eligibility_final.zkey');
    const { proof, publicSignals } = await snarkjs.groth16.fullProve(
      {
        birthYear: 1995,
        birthMonth: 2,
        birthDay: 20,
        credentialSalt: '777888999000',
        currentYear: 2026,
        currentMonth: 12,
        currentDay: 15,
        minAge: 21
      },
      ageWasm,
      ageZkey
    );
    const commitment = publicSignals[1];

    // Register active credential bound to commitment
    const regActive = await request(app)
      .post('/api/v1/credentials')
      .set('Authorization', `Bearer ${admin1Token}`)
      .send({
        credentialId: 'CRED-ACTIVE-1',
        credentialCommitment: commitment,
        holderRef: holderId,
        credentialType: 'age_eligibility',
        expiresAt: new Date(Date.now() + 86_400_000).toISOString()
      });
    expect(regActive.status).toBe(201);

    // Proof verifies while active
    const activeVerify = await request(app).post('/api/v1/verifications/verify').send({
      circuitId: 'age_eligibility',
      proof,
      publicSignals,
      credentialId: 'CRED-ACTIVE-1'
    });
    expect(activeVerify.status).toBe(200);
    expect(activeVerify.body.data.verified).toBe(true);
    expect(activeVerify.body.data.revocationStatus).toBe('active');

    // Ordinary holder cannot revoke credentials
    const holderRevokeAttempt = await request(app)
      .post('/api/v1/credentials/CRED-ACTIVE-1/revoke')
      .set('Authorization', `Bearer ${holderToken}`)
      .send({ reason: 'Unauthorized attempt' });
    expect(holderRevokeAttempt.status).toBe(403);

    // Admin revokes credential
    const revokeRes = await request(app)
      .post('/api/v1/credentials/CRED-ACTIVE-1/revoke')
      .set('Authorization', `Bearer ${admin1Token}`)
      .send({ reason: 'Holder reported credential compromised' });
    expect(revokeRes.status).toBe(200);
    expect(revokeRes.body.data.credential.status).toBe('revoked');

    // Revoked credential is rejected during ZKP verification
    const revokedVerify = await request(app).post('/api/v1/verifications/verify').send({
      circuitId: 'age_eligibility',
      proof,
      publicSignals,
      credentialId: 'CRED-ACTIVE-1'
    });
    expect(revokedVerify.status).toBe(200);
    expect(revokedVerify.body.data.verified).toBe(false);
    expect(revokedVerify.body.data.revocationStatus).toBe('revoked');

    // Register expired credential and confirm status & rejection
    await request(app)
      .post('/api/v1/credentials')
      .set('Authorization', `Bearer ${verifierToken}`)
      .send({
        credentialId: 'CRED-EXPIRED-1',
        holderRef: holderId,
        credentialType: 'accreditation',
        expiresAt: new Date(Date.now() - 60_000).toISOString()
      });

    const expiredStatus = await request(app).get('/api/v1/credentials/CRED-EXPIRED-1/status');
    expect(expiredStatus.status).toBe(200);
    expect(expiredStatus.body.data.status).toBe('expired');
    expect(expiredStatus.body.data.isValid).toBe(false);
  });

  it('anchors documents in Merkle Tree ledger and detects document tampering', async () => {
    const doc1Hash = sha256Hex('encrypted-doc-1-envelope');
    const doc2Hash = sha256Hex('encrypted-doc-2-envelope');
    const doc3Hash = sha256Hex('encrypted-doc-3-envelope');

    const anchor1 = await request(app)
      .post('/api/v1/integrity/documents')
      .set('Authorization', `Bearer ${holderToken}`)
      .send({ documentId: 'DOC-1001', documentHash: doc1Hash });
    expect(anchor1.status).toBe(201);

    const anchor2 = await request(app)
      .post('/api/v1/integrity/documents')
      .set('Authorization', `Bearer ${holderToken}`)
      .send({ documentId: 'DOC-1002', documentHash: doc2Hash });
    expect(anchor2.status).toBe(201);

    const anchor3 = await request(app)
      .post('/api/v1/integrity/documents')
      .set('Authorization', `Bearer ${holderToken}`)
      .send({ documentId: 'DOC-1003', documentHash: doc3Hash });
    expect(anchor3.status).toBe(201);

    // Intact check passes even after subsequent documents updated the global Merkle root
    const intactRes = await request(app)
      .post('/api/v1/integrity/verify')
      .send({ documentId: 'DOC-1001', candidateDocumentHash: doc1Hash });
    expect(intactRes.status).toBe(200);
    expect(intactRes.body.data.intact).toBe(true);
    expect(intactRes.body.data.tampered).toBe(false);
    expect(intactRes.body.data.merkleProofValid).toBe(true);

    // Tampered document hash is detected immediately
    const tamperedHash = sha256Hex('tampered-doc-1-envelope');
    const tamperRes = await request(app)
      .post('/api/v1/integrity/verify')
      .send({ documentId: 'DOC-1001', candidateDocumentHash: tamperedHash });
    expect(tamperRes.status).toBe(200);
    expect(tamperRes.body.data.intact).toBe(false);
    expect(tamperRes.body.data.tampered).toBe(true);
    expect(tamperRes.body.data.hashMatchesStored).toBe(false);
    expect(tamperRes.body.data.merkleProofValid).toBe(false);
  });

  it('enforces multi-party authorization quorum before updating protected records', async () => {
    const doc = await DocumentMetadataModel.create({
      ownerId: new mongoose.Types.ObjectId(holderId),
      documentType: 'accreditation_certificate',
      credentialCategory: 'professional_accreditation',
      issuerName: 'Medical Board',
      status: 'stored',
      sha256Commitment: sha256Hex('initial-doc-commitment'),
      encryptionMetadata: {
        csfleEnabled: false,
        kmsProvider: 'unconfigured',
        keyAltName: 'zkpp-holder-dek-v1',
        algorithm: 'AEAD_AES_256_CBC_HMAC_SHA_512-Random',
        schemaVersion: '1.0.0'
      }
    });

    const createApproval = await request(app)
      .post('/api/v1/approvals')
      .set('Authorization', `Bearer ${admin1Token}`)
      .send({
        actionType: 'DOCUMENT_UPDATE',
        targetResourceType: 'DocumentMetadata',
        targetResourceId: doc._id.toString(),
        proposedChanges: {
          status: 'verified',
          sha256Commitment: sha256Hex('updated-doc-commitment')
        },
        requiredApprovals: 2,
        authorizedApprovers: [admin1Id, verifierId, admin2Id]
      });
    expect(createApproval.status).toBe(201);
    const requestId = createApproval.body.data.approvalRequest.requestId as string;

    // Holder cannot approve
    const holderApprove = await request(app)
      .post(`/api/v1/approvals/${requestId}/decisions`)
      .set('Authorization', `Bearer ${holderToken}`)
      .send({ decision: 'approved' });
    expect(holderApprove.status).toBe(403);

    // First approval keeps status pending and does NOT mutate DocumentMetadata yet
    const firstApprove = await request(app)
      .post(`/api/v1/approvals/${requestId}/decisions`)
      .set('Authorization', `Bearer ${admin1Token}`)
      .send({ decision: 'approved', comment: 'First sign-off' });
    expect(firstApprove.status).toBe(200);
    expect(firstApprove.body.data.approvalRequest.status).toBe('pending');

    const docAfterOneApproval = await DocumentMetadataModel.findById(doc._id).lean();
    expect(docAfterOneApproval?.status).toBe('stored');

    // Duplicate vote from same participant is rejected
    const duplicateApprove = await request(app)
      .post(`/api/v1/approvals/${requestId}/decisions`)
      .set('Authorization', `Bearer ${admin1Token}`)
      .send({ decision: 'approved' });
    expect(duplicateApprove.status).toBe(409);

    // Second approval reaches quorum (2/2) and executes protected update
    const secondApprove = await request(app)
      .post(`/api/v1/approvals/${requestId}/decisions`)
      .set('Authorization', `Bearer ${verifierToken}`)
      .send({ decision: 'approved', comment: 'Second sign-off' });
    expect(secondApprove.status).toBe(200);
    expect(secondApprove.body.data.approvalRequest.status).toBe('executed');
    expect(secondApprove.body.data.approvalRequest.approvals).toHaveLength(2);

    const docAfterQuorum = await DocumentMetadataModel.findById(doc._id).lean();
    expect(docAfterQuorum?.status).toBe('verified');
    expect(docAfterQuorum?.sha256Commitment).toBe(sha256Hex('updated-doc-commitment'));
  });

  it('maintains SHA-256 tamper-evident audit logs, blocks holder access, and detects DB tampering', async () => {
    // Generate chained events
    const docHash = sha256Hex('audit-test-doc');
    await request(app)
      .post('/api/v1/integrity/documents')
      .set('Authorization', `Bearer ${holderToken}`)
      .send({ documentId: 'DOC-AUDIT-1', documentHash: docHash });

    await request(app)
      .post('/api/v1/integrity/verify')
      .send({ documentId: 'DOC-AUDIT-1', candidateDocumentHash: docHash });

    // Ordinary holder cannot inspect audit records or chain verification
    const holderAuditAttempt = await request(app)
      .get('/api/v1/audit/records')
      .set('Authorization', `Bearer ${holderToken}`);
    expect(holderAuditAttempt.status).toBe(403);

    // Admin can retrieve audit records and verify intact SHA-256 chain
    const recordsRes = await request(app)
      .get('/api/v1/audit/records')
      .set('Authorization', `Bearer ${admin1Token}`);
    expect(recordsRes.status).toBe(200);
    expect(recordsRes.body.data.total).toBeGreaterThanOrEqual(4);

    const verifyValidRes = await request(app)
      .get('/api/v1/audit/verify-chain')
      .set('Authorization', `Bearer ${admin1Token}`);
    expect(verifyValidRes.status).toBe(200);
    expect(verifyValidRes.body.data.valid).toBe(true);

    // Simulate direct database tampering on sequence #2
    await AuditRecordModel.updateOne(
      { sequenceNumber: 2 },
      { $set: { resourceId: 'TAMPERED-ID' } }
    );

    const verifyTamperedRes = await request(app)
      .get('/api/v1/audit/verify-chain')
      .set('Authorization', `Bearer ${admin1Token}`);
    expect(verifyTamperedRes.status).toBe(409);
    expect(verifyTamperedRes.body.data.valid).toBe(false);
    expect(verifyTamperedRes.body.data.brokenAtSequence).toBe(2);
  });
});

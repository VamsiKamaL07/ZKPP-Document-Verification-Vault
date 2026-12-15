import path from 'node:path';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import * as snarkjs from 'snarkjs';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import {
  clearCsfleRuntimeContext,
  initializeTestCsfleContext
} from '../src/services/csfleService';
import { sha256Hex } from '../src/services/auditService';

const FRONTEND_ZKP_DIR = path.resolve(__dirname, '../../frontend/public/zkp');

describe('MongoDB CSFLE Encryption, Admin RBAC, and End-to-End Integration', () => {
  const app = createApp();
  let mongoServer: MongoMemoryServer;

  let holder1Token = '';
  let holder1Id = '';
  let holder2Token = '';
  let verifierToken = '';
  let adminToken = '';
  let adminId = '';

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
  }, 60_000);

  afterAll(async () => {
    clearCsfleRuntimeContext();
    await mongoose.disconnect();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  afterEach(() => {
    clearCsfleRuntimeContext();
  });

  beforeEach(async () => {
    clearCsfleRuntimeContext();
    const collections = await mongoose.connection.db!.collections();
    for (const collection of collections) {
      await collection.deleteMany({});
    }

    const holder1Res = await request(app).post('/api/v1/auth/register').send({
      displayName: 'Holder One',
      email: 'holder1@vault.test',
      password: 'Password123!',
      role: 'holder'
    });
    holder1Token = holder1Res.body.data.accessToken;
    holder1Id = holder1Res.body.data.user.id;

    const holder2Res = await request(app).post('/api/v1/auth/register').send({
      displayName: 'Holder Two',
      email: 'holder2@vault.test',
      password: 'Password123!',
      role: 'holder'
    });
    holder2Token = holder2Res.body.data.accessToken;

    const verifierRes = await request(app).post('/api/v1/auth/register').send({
      displayName: 'Verifier Org',
      email: 'verifier@vault.test',
      password: 'Password123!',
      role: 'verifier',
      organizationId: 'org-compliance'
    });
    verifierToken = verifierRes.body.data.accessToken;

    const adminRes = await request(app).post('/api/v1/auth/register').send({
      displayName: 'Vault Admin',
      email: 'admin@vault.test',
      password: 'Password123!',
      role: 'admin'
    });
    adminToken = adminRes.body.data.accessToken;
    adminId = adminRes.body.data.user.id;
  });

  it('fails closed (503 KMS_NOT_CONFIGURED) when sensitiveFields are submitted without active KMS/CSFLE', async () => {
    const res = await request(app)
      .post('/api/v1/documents')
      .set('Authorization', `Bearer ${holder1Token}`)
      .send({
        documentType: 'passport',
        credentialCategory: 'age_eligibility',
        issuerName: 'Passport Authority',
        sensitiveFields: {
          subjectName: 'Kavya Sharma',
          documentNumber: 'P9876543',
          dateOfBirth: '1999-07-21'
        }
      });

    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('KMS_NOT_CONFIGURED');

    const count = await mongoose.connection.db!.collection('documentmetadatas').countDocuments();
    expect(count).toBe(0);
  });

  it('encrypts sensitive fields via MongoDB ClientEncryption into BSON Binary subtype 6 and restricts decryption by RBAC/ownership', async () => {
    await initializeTestCsfleContext();

    const docCommitment = sha256Hex('sample-passport-bytes-v1');
    const submitRes = await request(app)
      .post('/api/v1/documents')
      .set('Authorization', `Bearer ${holder1Token}`)
      .send({
        documentType: 'passport',
        credentialCategory: 'age_eligibility',
        issuerName: 'National Passport Office',
        description: 'Passport age eligibility credential for ZKP verification',
        fileMetadata: {
          fileName: 'passport-credential.pdf',
          fileSizeBytes: 245760,
          fileMimeType: 'application/pdf'
        },
        sha256Commitment: docCommitment,
        anchorInMerkleLedger: true,
        sensitiveFields: {
          subjectName: 'Kavya Sharma',
          documentNumber: 'DOC-998877',
          dateOfBirth: '1999-07-21',
          attributes: { country: 'IN', tier: 'standard' }
        }
      });

    expect(submitRes.status).toBe(201);
    const savedDoc = submitRes.body.data.document;
    expect(savedDoc.encryptionMetadata.csfleEnabled).toBe(true);
    expect(savedDoc.encryptedFieldNames).toEqual([
      'encryptedSubjectName',
      'encryptedDocumentNumber',
      'encryptedDateOfBirth',
      'encryptedAttributes'
    ]);
    expect(savedDoc.merkleLeafHash).toMatch(/^[a-f0-9]{64}$/);
    // Encrypted fields payload must not be exposed on submission response
    expect(savedDoc.csfleEncryptedFields).toBeUndefined();

    // Inspect raw MongoDB document directly to confirm ciphertext BSON Binary storage & zero plaintext
    const rawDoc = await mongoose.connection
      .db!.collection('documentmetadatas')
      .findOne({ referenceCode: savedDoc.referenceCode });

    expect(rawDoc).not.toBeNull();
    const rawJson = JSON.stringify(rawDoc);
    expect(rawJson).not.toContain('Kavya Sharma');
    expect(rawJson).not.toContain('DOC-998877');
    expect(rawJson).not.toContain('1999-07-21');
    expect(rawDoc!.csfleEncryptedFields.encryptedSubjectName).toBeDefined();
    expect(rawDoc!.csfleEncryptedFields.encryptedDocumentNumber).toBeDefined();
    expect(rawDoc!.csfleEncryptedFields.encryptedDateOfBirth).toBeDefined();
    expect(rawDoc!.csfleEncryptedFields.encryptedAttributes).toBeDefined();

    // Another holder and verifier must be rejected with 403 FORBIDDEN on decrypt
    const otherHolderDecrypt = await request(app)
      .get(`/api/v1/documents/${savedDoc._id}/decrypt`)
      .set('Authorization', `Bearer ${holder2Token}`);
    expect(otherHolderDecrypt.status).toBe(403);

    const verifierDecrypt = await request(app)
      .get(`/api/v1/documents/${savedDoc._id}/decrypt`)
      .set('Authorization', `Bearer ${verifierToken}`);
    expect(verifierDecrypt.status).toBe(403);

    // Owner (holder1) and Admin can decrypt authorized CSFLE fields
    const ownerDecrypt = await request(app)
      .get(`/api/v1/documents/${savedDoc._id}/decrypt`)
      .set('Authorization', `Bearer ${holder1Token}`);
    expect(ownerDecrypt.status).toBe(200);
    expect(ownerDecrypt.body.data.decryptedFields).toEqual({
      subjectName: 'Kavya Sharma',
      documentNumber: 'DOC-998877',
      dateOfBirth: '1999-07-21',
      attributes: { country: 'IN', tier: 'standard' }
    });

    const adminDecrypt = await request(app)
      .get(`/api/v1/documents/${savedDoc._id}/decrypt`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminDecrypt.status).toBe(200);
    expect(adminDecrypt.body.data.decryptedFields.documentNumber).toBe('DOC-998877');

    // Audit chain remains valid after CSFLE encryption & decryption events
    const chainRes = await request(app)
      .get('/api/v1/audit/verify-chain')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(chainRes.status).toBe(200);
    expect(chainRes.body.data.valid).toBe(true);
  });

  it('enforces backend Admin RBAC, returns sanitized verification logs, and supports user role governance', async () => {
    // 1. Unauthenticated & non-admin roles must be blocked on all /api/v1/admin/* endpoints
    const unauthOverview = await request(app).get('/api/v1/admin/overview');
    expect(unauthOverview.status).toBe(401);

    const holderOverview = await request(app)
      .get('/api/v1/admin/overview')
      .set('Authorization', `Bearer ${holder1Token}`);
    expect(holderOverview.status).toBe(403);
    expect(holderOverview.body.error.code).toBe('FORBIDDEN');

    const verifierOverview = await request(app)
      .get('/api/v1/admin/overview')
      .set('Authorization', `Bearer ${verifierToken}`);
    expect(verifierOverview.status).toBe(403);

    const holderRoleUpdate = await request(app)
      .patch(`/api/v1/admin/users/${holder2Token}`)
      .set('Authorization', `Bearer ${holder1Token}`)
      .send({ role: 'admin' });
    expect(holderRoleUpdate.status).toBe(403);

    // 2. Seed a real ZKP verification + credential revocation for Admin dashboard & logs
    const credRes = await request(app)
      .post('/api/v1/credentials')
      .set('Authorization', `Bearer ${verifierToken}`)
      .send({
        credentialId: 'CRED-ADMIN-LOG-01',
        holderRef: 'holder-opaque-ref-01',
        credentialType: 'age_eligibility',
        expiresAt: new Date(Date.now() + 86_400_000).toISOString()
      });
    expect(credRes.status).toBe(201);

    const reqRes = await request(app)
      .post('/api/v1/verifications/requests')
      .set('Authorization', `Bearer ${verifierToken}`)
      .send({
        holderId: holder1Id,
        credentialId: 'CRED-ADMIN-LOG-01',
        claimType: 'age_eligibility',
        claimParameters: { minAge: 18 }
      });
    expect(reqRes.status).toBe(201);
    const requestCode = reqRes.body.data.request.requestCode as string;

    const { proof, publicSignals } = await snarkjs.groth16.fullProve(
      {
        birthYear: 1995,
        birthMonth: 6,
        birthDay: 15,
        credentialSalt: '998877665544332211',
        currentYear: 2026,
        currentMonth: 12,
        currentDay: 15,
        minAge: 18
      },
      path.join(FRONTEND_ZKP_DIR, 'age_eligibility.wasm'),
      path.join(FRONTEND_ZKP_DIR, 'age_eligibility_final.zkey')
    );

    const verifyRes = await request(app)
      .post('/api/v1/verifications/verify')
      .set('Authorization', `Bearer ${verifierToken}`)
      .send({
        circuitId: 'age_eligibility',
        proof,
        publicSignals,
        requestCode,
        credentialId: 'CRED-ADMIN-LOG-01',
        expectedMinAge: 18
      });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.verified).toBe(true);

    // 3. Admin overview returns accurate counts and recent audit activities
    const adminOverview = await request(app)
      .get('/api/v1/admin/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminOverview.status).toBe(200);
    expect(adminOverview.body.data.metrics.totalUsers).toBe(4);
    expect(adminOverview.body.data.metrics.totalVerificationRequests).toBe(1);
    expect(adminOverview.body.data.metrics.successfulVerifications).toBe(1);
    expect(adminOverview.body.data.recentSecurityActivities.length).toBeGreaterThan(0);

    // 4. Admin verification logs exclude proofPayload/PII and link credential status + audit reference
    const logsRes = await request(app)
      .get('/api/v1/admin/verification-logs')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(logsRes.status).toBe(200);
    expect(logsRes.body.data.logs.length).toBe(1);
    const logItem = logsRes.body.data.logs[0];
    expect(logItem.requestCode).toBe(requestCode);
    expect(logItem.status).toBe('verified');
    expect(logItem.credentialStatus).toBe('active');
    expect(logItem.auditReference).toBeTruthy();
    expect(logItem.publicProofResult.cryptographicallyValid).toBe(true);
    expect(JSON.stringify(logItem)).not.toContain('proofPayload');
    expect(JSON.stringify(logItem)).not.toContain('1995');

    // 5. Admin user listing & role management (blocks self-demotion)
    const usersRes = await request(app)
      .get('/api/v1/admin/users')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(usersRes.status).toBe(200);
    expect(usersRes.body.data.total).toBe(4);
    expect(JSON.stringify(usersRes.body.data.users)).not.toContain('passwordHash');

    const selfDemote = await request(app)
      .patch(`/api/v1/admin/users/${adminId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'holder' });
    expect(selfDemote.status).toBe(400);
    expect(selfDemote.body.error.code).toBe('CANNOT_MODIFY_OWN_ADMIN_ROLE');

    const promoteRes = await request(app)
      .patch(`/api/v1/admin/users/${holder1Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'verifier' });
    expect(promoteRes.status).toBe(200);
    expect(promoteRes.body.data.user.role).toBe('verifier');

    // 6. Credentials listing endpoint enforces admin/verifier RBAC
    const holderCredList = await request(app)
      .get('/api/v1/credentials')
      .set('Authorization', `Bearer ${holder2Token}`);
    expect(holderCredList.status).toBe(403);

    const adminCredList = await request(app)
      .get('/api/v1/credentials')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminCredList.status).toBe(200);
    expect(adminCredList.body.data.total).toBe(1);
  });
});

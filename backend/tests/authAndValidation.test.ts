import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { signAccessToken } from '../src/services/authService';

describe('Authentication, Validation, and Security Boundaries', () => {
  const app = createApp();

  it('GET /api/v1/auth/status reports active HS256 JWT auth architecture', async () => {
    const response = await request(app).get('/api/v1/auth/status');

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.status).toBe('active_jwt_hs256');
    expect(response.body.data.supportedRoles).toEqual(['holder', 'verifier', 'admin']);
  });

  it('GET /api/v1/auth/me fails closed with 401 when Authorization header is missing', async () => {
    const response = await request(app).get('/api/v1/auth/me');

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
  });

  it('GET /api/v1/auth/me rejects forged Bearer tokens with 401 and accepts valid signed JWTs', async () => {
    const forgedResponse = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer forged.token.value');

    expect(forgedResponse.status).toBe(401);
    expect(forgedResponse.body.error.code).toBe('INVALID_TOKEN');

    const validToken = signAccessToken({
      userId: '507f1f77bcf86cd799439011',
      email: 'verifier@example.com',
      role: 'verifier',
      organizationId: 'org-acme'
    });

    const validResponse = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${validToken}`);

    expect(validResponse.status).toBe(200);
    expect(validResponse.body.data.user.email).toBe('verifier@example.com');
    expect(validResponse.body.data.user.role).toBe('verifier');
  });

  it('POST /api/v1/verifications/requests validates body via Zod middleware', async () => {
    const invalidResponse = await request(app)
      .post('/api/v1/verifications/requests')
      .send({ holderId: '', claimType: 'invalid_claim' });

    expect(invalidResponse.status).toBe(400);
    expect(invalidResponse.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('GET /api/v1/documents/csfle-status reports CSFLE prepared status without exposing secrets', async () => {
    const response = await request(app).get('/api/v1/documents/csfle-status');

    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe('prepared_not_active');
    expect(response.body.data.protectedFields.length).toBeGreaterThan(0);
    expect(response.body.data.kms.csfleActive).toBe(false);
  });
});

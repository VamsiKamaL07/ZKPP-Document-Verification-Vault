import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';

describe('Authentication Scaffold, Validation, and Placeholder Boundaries', () => {
  const app = createApp();

  it('GET /api/v1/auth/status reports scaffolded auth architecture', async () => {
    const response = await request(app).get('/api/v1/auth/status');

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.status).toBe('scaffolded_not_active');
    expect(response.body.data.supportedRoles).toEqual(['holder', 'verifier', 'admin']);
  });

  it('GET /api/v1/auth/me fails closed with 401 when Authorization header is missing', async () => {
    const response = await request(app).get('/api/v1/auth/me');

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
  });

  it('GET /api/v1/auth/me returns 501 when a Bearer token is supplied before Phase 2 auth wiring', async () => {
    const response = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer placeholder-token');

    expect(response.status).toBe(501);
    expect(response.body.error.code).toBe('AUTH_PROVIDER_NOT_CONFIGURED');
  });

  it('POST /api/v1/verifications/requests validates body via Zod middleware', async () => {
    const invalidResponse = await request(app)
      .post('/api/v1/verifications/requests')
      .send({ holderId: '', claimType: 'invalid_claim' });

    expect(invalidResponse.status).toBe(400);
    expect(invalidResponse.body.error.code).toBe('VALIDATION_ERROR');

    const validResponse = await request(app)
      .post('/api/v1/verifications/requests')
      .send({
        holderId: '507f1f77bcf86cd799439011',
        claimType: 'age_over_18',
        claimParameters: { minAge: 18 }
      });

    expect(validResponse.status).toBe(501);
    expect(validResponse.body.error.code).toBe('ZKP_VERIFICATION_NOT_IMPLEMENTED');
  });

  it('GET /api/v1/documents/csfle-status reports CSFLE prepared status without exposing secrets', async () => {
    const response = await request(app).get('/api/v1/documents/csfle-status');

    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe('prepared_not_active');
    expect(response.body.data.protectedFields.length).toBeGreaterThan(0);
    expect(response.body.data.kms.csfleActive).toBe(false);
  });
});

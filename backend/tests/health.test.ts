import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';

describe('Health and HTTP Security Middleware', () => {
  const app = createApp();

  it('GET /api/v1/health returns service status and security readiness snapshot', async () => {
    const response = await request(app).get('/api/v1/health');

    expect(response.status).toBe(200);
    expect(response.headers['x-powered-by']).toBeUndefined();
    expect(response.headers['x-request-id']).toBeTruthy();
    expect(response.body.success).toBe(true);
    expect(response.body.data.service).toBe('zkpp-document-verification-vault-api');
    expect(response.body.data.securityReadiness.csfle.implemented).toBe(false);
    expect(response.body.data.securityReadiness.zkp.implemented).toBe(false);
    expect(response.body.data.securityReadiness.authentication.implemented).toBe(false);
    expect(response.body.data.securityReadiness.auditIntegrity.implemented).toBe(true);
  });

  it('GET /api/v1/health/ready returns 503 when MongoDB is disconnected', async () => {
    const response = await request(app).get('/api/v1/health/ready');

    expect(response.status).toBe(503);
    expect(response.body.success).toBe(false);
    expect(response.body.data.ready).toBe(false);
  });

  it('returns structured 404 JSON for unknown routes', async () => {
    const response = await request(app).get('/api/v1/non-existent');

    expect(response.status).toBe(404);
    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('ROUTE_NOT_FOUND');
    expect(response.body.error.requestId).toBeTruthy();
  });
});

import { env } from '../config/env';

export function getAuthArchitectureStatus() {
  return {
    status: 'scaffolded_not_active' as const,
    supportedRoles: ['holder', 'verifier', 'admin'] as const,
    tokenScheme: 'Bearer JWT / OIDC (pending Phase 2 integration)',
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
    jwtSecretConfigured: Boolean(env.JWT_SECRET && env.JWT_SECRET.length >= 32),
    notes:
      'Authentication middleware enforces fail-closed Bearer checks and role guards, but token issuance and signature verification are intentionally deferred to Phase 2.'
  };
}

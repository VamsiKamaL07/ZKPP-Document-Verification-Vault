import { getDatabaseStatus } from '../config/database';
import { env } from '../config/env';
import { getKmsReadinessReport } from '../config/kms';

export interface HealthSnapshot {
  status: 'ok' | 'degraded';
  service: string;
  version: string;
  environment: string;
  timestamp: string;
  uptimeSeconds: number;
  database: ReturnType<typeof getDatabaseStatus>;
  securityReadiness: {
    authentication: {
      implemented: boolean;
      status: 'scaffolded';
      jwtSecretConfigured: boolean;
    };
    csfle: {
      implemented: boolean;
      status: 'prepared';
      kms: ReturnType<typeof getKmsReadinessReport>;
    };
    zkp: {
      implemented: boolean;
      status: 'prepared';
      stack: string[];
      artifactsDir: string;
    };
    auditIntegrity: {
      implemented: boolean;
      status: 'hash-primitives-ready';
      algorithms: string[];
    };
  };
}

export function getHealthSnapshot(): HealthSnapshot {
  const database = getDatabaseStatus();
  const kms = getKmsReadinessReport();

  return {
    status: database.status === 'connected' ? 'ok' : 'degraded',
    service: 'zkpp-document-verification-vault-api',
    version: '0.1.0',
    environment: env.NODE_ENV,
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    database,
    securityReadiness: {
      authentication: {
        implemented: false,
        status: 'scaffolded',
        jwtSecretConfigured: Boolean(env.JWT_SECRET && env.JWT_SECRET.length >= 32)
      },
      csfle: {
        implemented: false,
        status: 'prepared',
        kms
      },
      zkp: {
        implemented: false,
        status: 'prepared',
        stack: ['Circom', 'SnarkJS'],
        artifactsDir: env.ZKP_ARTIFACTS_DIR
      },
      auditIntegrity: {
        implemented: true,
        status: 'hash-primitives-ready',
        algorithms: ['SHA-256', 'Merkle-Tree']
      }
    }
  };
}

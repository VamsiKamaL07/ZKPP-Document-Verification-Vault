import { getDatabaseStatus } from '../config/database';
import { env } from '../config/env';
import { getKmsReadinessReport } from '../config/kms';
import { getZkpReadinessStatus } from './verificationService';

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
      status: 'active_jwt_hs256';
      jwtSecretConfigured: boolean;
    };
    csfle: {
      implemented: boolean;
      status: 'prepared';
      kms: ReturnType<typeof getKmsReadinessReport>;
    };
    zkp: {
      implemented: boolean;
      status: string;
      stack: string[];
      artifactsDir: string;
    };
    auditIntegrity: {
      implemented: boolean;
      status: 'hash-chain-active';
      algorithms: string[];
    };
  };
}

export function getHealthSnapshot(): HealthSnapshot {
  const database = getDatabaseStatus();
  const kms = getKmsReadinessReport();
  const zkp = getZkpReadinessStatus();

  return {
    status: database.status === 'connected' ? 'ok' : 'degraded',
    service: 'zkpp-document-verification-vault-api',
    version: '0.2.0',
    environment: env.NODE_ENV,
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    database,
    securityReadiness: {
      authentication: {
        implemented: true,
        status: 'active_jwt_hs256',
        jwtSecretConfigured: Boolean(env.JWT_SECRET && env.JWT_SECRET.length >= 32)
      },
      csfle: {
        implemented: false,
        status: 'prepared',
        kms
      },
      zkp: {
        implemented: zkp.status === 'active_groth16',
        status: zkp.status,
        stack: zkp.stack,
        artifactsDir: zkp.artifactsDirectory
      },
      auditIntegrity: {
        implemented: true,
        status: 'hash-chain-active',
        algorithms: ['SHA-256', 'Merkle-Tree']
      }
    }
  };
}

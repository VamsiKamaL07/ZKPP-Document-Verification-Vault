export interface HealthResponseData {
  status: 'ok' | 'degraded';
  service: string;
  version: string;
  environment: string;
  timestamp: string;
  uptimeSeconds: number;
  database: {
    status: 'disconnected' | 'connected' | 'connecting' | 'disconnecting';
    readyState: number;
    host?: string;
    name?: string;
  };
  securityReadiness: {
    authentication: {
      implemented: boolean;
      status: string;
      jwtSecretConfigured: boolean;
    };
    csfle: {
      implemented: boolean;
      status: string;
      kms: {
        provider: 'unconfigured' | 'aws' | 'hashicorp-vault';
        configured: boolean;
        csfleActive: boolean;
        keyVaultNamespace: string;
        missingRequirements: string[];
        notes: string;
      };
    };
    zkp: {
      implemented: boolean;
      status: string;
      stack: string[];
      artifactsDir: string;
    };
    auditIntegrity: {
      implemented: boolean;
      status: string;
      algorithms: string[];
    };
  };
}

export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
}

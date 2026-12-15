export type UserRole = 'holder' | 'verifier' | 'admin';

export type DocumentType =
  | 'national_id'
  | 'passport'
  | 'accreditation_certificate'
  | 'academic_credential'
  | 'other';

export type CredentialCategory =
  | 'age_eligibility'
  | 'professional_accreditation'
  | 'identity_attribute';

export type VerificationStatusType = 'Pending' | 'Verified' | 'Rejected' | 'Expired';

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

export interface ApiErrorEnvelope {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
    requestId?: string;
  };
}

export interface AuthArchitectureStatusData {
  status: 'scaffolded_not_active' | 'active_jwt_hs256';
  supportedRoles: UserRole[];
  tokenScheme: string;
  issuer: string;
  audience: string;
  jwtSecretConfigured: boolean;
  notes: string;
}

export interface CsfleProtectedFieldPolicy {
  fieldPath: string;
  bsonType: 'string' | 'object';
  algorithm:
    | 'AEAD_AES_256_CBC_HMAC_SHA_512-Deterministic'
    | 'AEAD_AES_256_CBC_HMAC_SHA_512-Random';
  purpose: string;
}

export interface CsflePreparationStatusData {
  status: 'prepared_not_active';
  kms: HealthResponseData['securityReadiness']['csfle']['kms'];
  protectedFields: CsfleProtectedFieldPolicy[];
  schemaTemplatePath: string;
  integrationNotes: string;
}

export interface ZkpReadinessStatusData {
  status: 'prepared_not_active' | 'active_groth16' | 'keys_missing';
  protocol: string;
  stack: string[];
  artifactsDir?: string;
  artifactsDirectory?: string;
  supportedClaims?: string[];
  supportedClaimTypes?: string[];
  circuits?: Array<{
    circuitId: string;
    verificationKeyLoaded: boolean;
    description: string;
  }>;
  notes: string;
}

export interface AuthUserProfile {
  id: string;
  displayName: string;
  email: string;
  role: UserRole;
  organizationId?: string;
  accountStatus: 'active' | 'pending' | 'demo';
  authMode: 'backend_jwt' | 'demo_session';
  createdAt: string;
}

export interface LoginRequestPayload {
  email: string;
  password: string;
}

export interface RegisterRequestPayload {
  displayName: string;
  email: string;
  password: string;
  role: Extract<UserRole, 'holder' | 'verifier'>;
  organizationId?: string;
}

export interface AuthTokenResponseData {
  user: AuthUserProfile;
  accessToken: string;
}

export interface DocumentSubmissionMetadataPayload {
  documentType: DocumentType;
  credentialCategory: CredentialCategory;
  issuerName: string;
  description?: string;
}

export interface DocumentSubmissionRecord {
  referenceId: string;
  documentType: DocumentType;
  credentialCategory: CredentialCategory;
  issuerName: string;
  description: string;
  fileName: string;
  fileSizeBytes: number;
  fileMimeType: string;
  submittedAt: string;
  status: VerificationStatusType;
  verificationResult: string;
  rejectionReason?: string;
  source: 'demo_seed' | 'local_staged';
}

export interface PendingEndpointSpec {
  method: 'GET' | 'POST' | 'PATCH';
  path: string;
  purpose: string;
  currentBackendState: string;
}

export interface ZkpVerifyRequestPayload {
  circuitId: 'age_eligibility' | 'numeric_threshold';
  proof: {
    pi_a: string[];
    pi_b: string[][];
    pi_c: string[];
    protocol: string;
    curve: string;
  };
  publicSignals: string[];
  requestCode?: string;
  credentialId?: string;
  expectedMinAge?: number;
  expectedRequiredThreshold?: number;
}

export interface ZkpVerifyResponseData {
  verified: boolean;
  cryptographicallyValid: boolean;
  claimSatisfied: boolean;
  circuitId: 'age_eligibility' | 'numeric_threshold';
  credentialCommitment: string;
  revocationStatus: string;
  reason: string;
  requestCode?: string;
  publicMetadata: Record<string, string | number | boolean>;
  verifiedAt: string;
}

export interface CredentialStatusReportData {
  found: boolean;
  credentialId: string;
  credentialCommitment?: string;
  status: 'active' | 'revoked' | 'expired' | 'not_registered';
  isValid: boolean;
  reason: string;
  expiresAt?: string;
  revokedAt?: string;
  revocationReason?: string;
}

export interface IntegritySummaryData {
  totalDocuments: number;
  latestTreeVersion: number;
  latestMerkleRoot: string | null;
  updatedAt: string | null;
}

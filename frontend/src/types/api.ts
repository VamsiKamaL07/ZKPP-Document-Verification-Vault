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
        autoEncryptionConfigured?: boolean;
        csfleActive: boolean;
        keyVaultNamespace: string;
        keyAltName?: string;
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
  status: 'prepared_not_active' | 'active';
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
  userId?: string;
  displayName: string;
  email: string;
  role: UserRole;
  organizationId?: string;
  accountStatus: 'active' | 'pending' | 'suspended' | 'demo';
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
  role: UserRole;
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
  fileMetadata?: {
    fileName: string;
    fileSizeBytes: number;
    fileMimeType: string;
  };
  sha256Commitment?: string;
  zkpCommitment?: string;
  anchorInMerkleLedger?: boolean;
  sensitiveFields?: {
    subjectName?: string;
    documentNumber?: string;
    dateOfBirth?: string;
    attributes?: Record<string, string | number | boolean>;
  };
}

export interface PersistedDocumentRecord {
  _id: string;
  referenceCode: string;
  ownerId: string;
  documentType: DocumentType;
  credentialCategory: CredentialCategory;
  issuerName: string;
  description?: string;
  fileMetadata?: {
    fileName?: string;
    fileSizeBytes?: number;
    fileMimeType?: string;
  };
  status: 'pending_encryption' | 'stored' | 'verified' | 'rejected' | 'revoked' | 'expired';
  rejectionReason?: string;
  sha256Commitment: string;
  merkleLeafHash?: string;
  zkpCommitment?: string;
  encryptionMetadata: {
    csfleEnabled: boolean;
    kmsProvider: 'aws' | 'hashicorp-vault' | 'local-test' | 'unconfigured';
    keyAltName: string;
    algorithm: string;
    schemaVersion: string;
  };
  encryptedFieldNames: string[];
  createdAt: string;
  updatedAt: string;
}

export interface DocumentSubmissionRecord {
  referenceId: string;
  documentId?: string;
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
  sha256Commitment?: string;
  merkleLeafHash?: string;
  csfleEnabled?: boolean;
  encryptedFieldNames?: string[];
  source: 'demo_seed' | 'local_staged' | 'backend_api';
}

export interface PersistedVerificationRequest {
  _id: string;
  requestCode: string;
  requesterId: string;
  holderId: string;
  credentialId?: string;
  claimType: string;
  claimParameters?: {
    minAge?: number;
    requiredThreshold?: number;
    maxAllowedValue?: number;
    requiredAccreditationLevel?: string;
  };
  status: 'requested' | 'proof_submitted' | 'verified' | 'rejected' | 'expired';
  rejectionReason?: string;
  zkpVerification?: {
    protocol: 'groth16' | 'plonk';
    circuitId: string;
    publicSignals: string[];
    credentialCommitment?: string;
    cryptographicallyValid?: boolean;
    claimSatisfied?: boolean;
    revocationChecked?: boolean;
    verifiedAt?: string;
    verifierNotes?: string;
  };
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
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

export interface CredentialRegistryRecord {
  _id: string;
  credentialId: string;
  credentialCommitment?: string;
  issuerId: string;
  holderRef: string;
  credentialType: 'age_eligibility' | 'numeric_threshold' | 'accreditation' | 'identity_attribute';
  status: 'active' | 'revoked' | 'expired';
  effectiveStatus?: 'active' | 'revoked' | 'expired';
  issuedAt: string;
  expiresAt: string;
  revokedAt?: string;
  revokedBy?: string;
  revocationReason?: string;
}

export interface IntegritySummaryData {
  totalDocuments: number;
  latestTreeVersion: number;
  latestMerkleRoot: string | null;
  updatedAt: string | null;
}

export interface IntegrityVerificationResult {
  documentId: string;
  intact: boolean;
  tampered: boolean;
  hashMatchesStored: boolean;
  merkleProofValid: boolean;
  merkleRoot: string;
  treeVersion: number;
  leafIndex: number;
}

export interface AdminOverviewData {
  metrics: {
    totalUsers: number;
    totalVerificationRequests: number;
    successfulVerifications: number;
    rejectedVerifications: number;
    pendingRequests: number;
    expiredRequests: number;
    revokedCredentials: number;
    expiredCredentials: number;
    totalDocuments: number;
    csfleEncryptedDocuments: number;
  };
  recentSecurityActivities: Array<{
    sequenceNumber: number;
    eventType: string;
    actorRole: string;
    resourceType: string;
    resourceId: string;
    entryHash: string;
    createdAt: string;
  }>;
}

export interface AdminVerificationLogEntry {
  requestCode: string;
  timestamp: string;
  status: 'requested' | 'proof_submitted' | 'verified' | 'rejected' | 'expired';
  claimType: string;
  rejectionReason: string | null;
  publicProofResult: {
    protocol: string;
    circuitId: string;
    cryptographicallyValid: boolean;
    claimSatisfied: boolean;
    publicSignalsCount: number;
    verifierNotes: string | null;
  } | null;
  credentialStatus: 'active' | 'revoked' | 'expired' | 'not_registered';
  auditReference: {
    sequenceNumber: number;
    entryHash: string;
    eventType: string;
  } | null;
}

export interface AdminManagedUser {
  id: string;
  displayName: string;
  email: string;
  role: UserRole;
  organizationId: string | null;
  status: 'active' | 'pending' | 'suspended';
  authProvider: 'local' | 'oidc';
  createdAt: string;
}

export interface AuditChainVerificationData {
  valid: boolean;
  checkedCount: number;
  latestSequence: number;
  latestHash: string;
  brokenAtSequence?: number;
  reason?: string;
}

export interface AuditRecordItem {
  sequenceNumber: number;
  eventType: string;
  actorId?: string;
  actorRole: string;
  resourceType: string;
  resourceId: string;
  metadata: Record<string, unknown>;
  integrity: {
    hashAlgorithm: string;
    previousHash: string;
    entryHash: string;
  };
  createdAt: string;
}

export interface ApprovalRequestItem {
  requestId: string;
  actionType: 'DOCUMENT_UPDATE' | 'CREDENTIAL_REVOKE' | 'KEY_ROTATION' | 'SENSITIVE_RECORD_ACCESS';
  targetResourceType: 'DocumentMetadata' | 'CredentialRevocation' | 'KMS';
  targetResourceId: string;
  proposedChanges: Record<string, unknown>;
  requestedBy: string;
  requiredApprovals: number;
  authorizedApprovers: string[];
  approvals: Array<{
    approverId: string;
    approverEmail: string;
    approverRole: UserRole;
    decision: 'approved' | 'rejected';
    comment?: string;
    decidedAt: string;
  }>;
  status: 'pending' | 'approved' | 'rejected' | 'executed';
  executedAt?: string;
  executionSummary?: string;
  createdAt: string;
}

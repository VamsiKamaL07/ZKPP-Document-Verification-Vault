import {
  AdminManagedUser,
  AdminOverviewData,
  AdminVerificationLogEntry,
  ApiEnvelope,
  ApiErrorEnvelope,
  ApprovalRequestItem,
  AuditChainVerificationData,
  AuditRecordItem,
  AuthArchitectureStatusData,
  AuthTokenResponseData,
  AuthUserProfile,
  CredentialRegistryRecord,
  CredentialStatusReportData,
  CsflePreparationStatusData,
  DocumentSubmissionMetadataPayload,
  HealthResponseData,
  IntegritySummaryData,
  IntegrityVerificationResult,
  LoginRequestPayload,
  PersistedDocumentRecord,
  PersistedVerificationRequest,
  RegisterRequestPayload,
  UserRole,
  ZkpReadinessStatusData,
  ZkpVerifyRequestPayload,
  ZkpVerifyResponseData
} from '../types/api';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, '') || 'http://localhost:4000/api/v1';

export class ApiClientError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly requestId?: string;
  public readonly details?: unknown;

  constructor(
    message: string,
    statusCode: number,
    code = 'API_REQUEST_FAILED',
    requestId?: string,
    details?: unknown
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.statusCode = statusCode;
    this.code = code;
    this.requestId = requestId;
    this.details = details;
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  token?: string;
  signal?: AbortSignal;
}

async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, token, signal } = options;

  const headers: Record<string, string> = {
    Accept: 'application/json'
  };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Network error while reaching backend API';
    throw new ApiClientError(message, 0, 'NETWORK_ERROR');
  }

  let jsonPayload: ApiEnvelope<T> | ApiErrorEnvelope | null = null;
  try {
    jsonPayload = (await response.json()) as ApiEnvelope<T> | ApiErrorEnvelope;
  } catch {
    jsonPayload = null;
  }

  if (!response.ok) {
    if (jsonPayload && 'error' in jsonPayload) {
      throw new ApiClientError(
        jsonPayload.error.message,
        response.status,
        jsonPayload.error.code,
        jsonPayload.error.requestId,
        jsonPayload.error.details
      );
    }

    throw new ApiClientError(
      `API request returned HTTP ${response.status}`,
      response.status,
      'HTTP_ERROR'
    );
  }

  if (!jsonPayload || !('data' in jsonPayload)) {
    throw new ApiClientError('Unexpected API response format', response.status, 'INVALID_RESPONSE');
  }

  return jsonPayload.data;
}

export function getConfiguredApiBaseUrl(): string {
  return API_BASE_URL;
}

export function fetchBackendHealth(signal?: AbortSignal): Promise<HealthResponseData> {
  return apiRequest<HealthResponseData>('/health', { signal });
}

export function fetchAuthArchitectureStatus(
  signal?: AbortSignal
): Promise<AuthArchitectureStatusData> {
  return apiRequest<AuthArchitectureStatusData>('/auth/status', { signal });
}

export function fetchDocumentCsfleStatus(
  signal?: AbortSignal
): Promise<CsflePreparationStatusData> {
  return apiRequest<CsflePreparationStatusData>('/documents/csfle-status', { signal });
}

export function fetchVerificationReadinessStatus(
  signal?: AbortSignal
): Promise<ZkpReadinessStatusData> {
  return apiRequest<ZkpReadinessStatusData>('/verifications/status', { signal });
}

export function fetchCurrentAuthenticatedUser(
  token: string,
  signal?: AbortSignal
): Promise<{ user: AuthUserProfile | null }> {
  return apiRequest<{ user: AuthUserProfile | null }>('/auth/me', { token, signal });
}

export function loginWithBackend(
  payload: LoginRequestPayload,
  signal?: AbortSignal
): Promise<AuthTokenResponseData> {
  return apiRequest<AuthTokenResponseData>('/auth/login', {
    method: 'POST',
    body: payload,
    signal
  });
}

export function registerWithBackend(
  payload: RegisterRequestPayload,
  signal?: AbortSignal
): Promise<AuthTokenResponseData> {
  return apiRequest<AuthTokenResponseData>('/auth/register', {
    method: 'POST',
    body: payload,
    signal
  });
}

export function fetchDocumentsMetadata(
  token: string,
  signal?: AbortSignal
): Promise<{ total: number; documents: PersistedDocumentRecord[] }> {
  return apiRequest<{ total: number; documents: PersistedDocumentRecord[] }>('/documents', {
    token,
    signal
  });
}

export function submitDocumentWithBackend(
  payload: DocumentSubmissionMetadataPayload,
  token: string,
  signal?: AbortSignal
): Promise<{ document: PersistedDocumentRecord }> {
  return apiRequest<{ document: PersistedDocumentRecord }>('/documents', {
    method: 'POST',
    body: payload,
    token,
    signal
  });
}

export function decryptAuthorizedDocument(
  documentId: string,
  token: string,
  signal?: AbortSignal
): Promise<{
  referenceCode: string;
  decryptedFields: {
    subjectName?: string;
    documentNumber?: string;
    dateOfBirth?: string;
    attributes?: Record<string, unknown>;
  };
}> {
  return apiRequest(`/documents/${encodeURIComponent(documentId)}/decrypt`, { token, signal });
}

export function fetchVerificationRequests(
  token: string,
  limit = 100,
  signal?: AbortSignal
): Promise<{ requests: PersistedVerificationRequest[] }> {
  return apiRequest<{ requests: PersistedVerificationRequest[] }>(
    `/verifications/requests?limit=${limit}`,
    { token, signal }
  );
}

export function createVerificationRequest(
  payload: {
    holderId: string;
    claimType: 'age_eligibility' | 'numeric_threshold' | 'age_over_18' | 'age_over_21' | 'accreditation_valid';
    credentialId?: string;
    claimParameters?: {
      minAge?: number;
      requiredThreshold?: number;
      maxAllowedValue?: number;
    };
  },
  token?: string,
  signal?: AbortSignal
): Promise<{ request: PersistedVerificationRequest }> {
  return apiRequest<{ request: PersistedVerificationRequest }>('/verifications/requests', {
    method: 'POST',
    body: payload,
    token,
    signal
  });
}

export function verifyZkpProofWithBackend(
  payload: ZkpVerifyRequestPayload,
  token?: string,
  signal?: AbortSignal
): Promise<ZkpVerifyResponseData> {
  return apiRequest<ZkpVerifyResponseData>('/verifications/verify', {
    method: 'POST',
    body: payload,
    token: token ?? undefined,
    signal
  });
}

export function checkCredentialStatusWithBackend(
  identifier: string,
  signal?: AbortSignal
): Promise<CredentialStatusReportData> {
  return apiRequest<CredentialStatusReportData>(
    `/credentials/${encodeURIComponent(identifier)}/status`,
    { signal }
  );
}

export function fetchCredentialsRegistry(
  token: string,
  status?: string,
  signal?: AbortSignal
): Promise<{ total: number; credentials: CredentialRegistryRecord[] }> {
  const qs = status ? `?status=${encodeURIComponent(status)}` : '';
  return apiRequest<{ total: number; credentials: CredentialRegistryRecord[] }>(
    `/credentials${qs}`,
    { token, signal }
  );
}

export function registerCredentialInRegistry(
  payload: {
    credentialId: string;
    credentialCommitment?: string;
    holderRef: string;
    credentialType: 'age_eligibility' | 'numeric_threshold' | 'accreditation' | 'identity_attribute';
    expiresAt: string;
  },
  token: string,
  signal?: AbortSignal
): Promise<{ credential: CredentialRegistryRecord }> {
  return apiRequest<{ credential: CredentialRegistryRecord }>('/credentials', {
    method: 'POST',
    body: payload,
    token,
    signal
  });
}

export function revokeCredentialInRegistry(
  identifier: string,
  reason: string,
  token: string,
  signal?: AbortSignal
): Promise<{ credential: CredentialRegistryRecord }> {
  return apiRequest<{ credential: CredentialRegistryRecord }>(
    `/credentials/${encodeURIComponent(identifier)}/revoke`,
    {
      method: 'POST',
      body: { reason },
      token,
      signal
    }
  );
}

export function fetchIntegritySummary(signal?: AbortSignal): Promise<IntegritySummaryData> {
  return apiRequest<IntegritySummaryData>('/integrity/summary', { signal });
}

export function verifyDocumentMerkleIntegrity(
  payload: { documentId: string; candidateDocumentHash: string },
  token?: string,
  signal?: AbortSignal
): Promise<IntegrityVerificationResult> {
  return apiRequest<IntegrityVerificationResult>('/integrity/verify', {
    method: 'POST',
    body: payload,
    token,
    signal
  });
}

export function fetchAdminOverview(
  token: string,
  signal?: AbortSignal
): Promise<AdminOverviewData> {
  return apiRequest<AdminOverviewData>('/admin/overview', { token, signal });
}

export function fetchAdminVerificationLogs(
  token: string,
  params?: { status?: string; search?: string; limit?: number; offset?: number },
  signal?: AbortSignal
): Promise<{ logs: AdminVerificationLogEntry[]; total: number; limit: number; offset: number }> {
  const qs = new URLSearchParams();
  if (params?.status) qs.set('status', params.status);
  if (params?.search) qs.set('search', params.search);
  if (params?.limit) qs.set('limit', String(params.limit));
  if (params?.offset) qs.set('offset', String(params.offset));
  const query = qs.toString() ? `?${qs.toString()}` : '';
  return apiRequest(`/admin/verification-logs${query}`, { token, signal });
}

export function fetchAdminUsers(
  token: string,
  params?: { role?: string; search?: string },
  signal?: AbortSignal
): Promise<{ total: number; users: AdminManagedUser[] }> {
  const qs = new URLSearchParams();
  if (params?.role) qs.set('role', params.role);
  if (params?.search) qs.set('search', params.search);
  const query = qs.toString() ? `?${qs.toString()}` : '';
  return apiRequest(`/admin/users${query}`, { token, signal });
}

export function updateAdminUser(
  userId: string,
  payload: { role?: UserRole; status?: 'active' | 'pending' | 'suspended' },
  token: string,
  signal?: AbortSignal
): Promise<{ user: AdminManagedUser }> {
  return apiRequest<{ user: AdminManagedUser }>(`/admin/users/${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    body: payload,
    token,
    signal
  });
}

export function fetchAuditRecords(
  token: string,
  limit = 50,
  signal?: AbortSignal
): Promise<{ records: AuditRecordItem[]; total: number; limit: number; offset: number }> {
  return apiRequest(`/audit/records?limit=${limit}`, { token, signal });
}

export function verifyAuditChain(
  token: string,
  signal?: AbortSignal
): Promise<AuditChainVerificationData> {
  return apiRequest<AuditChainVerificationData>('/audit/verify-chain', { token, signal });
}

export function fetchApprovalRequests(
  token: string,
  status?: string,
  signal?: AbortSignal
): Promise<{ requests: ApprovalRequestItem[] }> {
  const qs = status ? `?status=${encodeURIComponent(status)}` : '';
  return apiRequest<{ requests: ApprovalRequestItem[] }>(`/approvals${qs}`, { token, signal });
}

export function createApprovalRequest(
  payload: {
    actionType: 'DOCUMENT_UPDATE' | 'CREDENTIAL_REVOKE' | 'KEY_ROTATION' | 'SENSITIVE_RECORD_ACCESS';
    targetResourceType: 'DocumentMetadata' | 'CredentialRevocation' | 'KMS';
    targetResourceId: string;
    proposedChanges?: Record<string, unknown>;
    requiredApprovals: number;
    authorizedApprovers: string[];
  },
  token: string,
  signal?: AbortSignal
): Promise<{ approvalRequest: ApprovalRequestItem }> {
  return apiRequest<{ approvalRequest: ApprovalRequestItem }>('/approvals', {
    method: 'POST',
    body: payload,
    token,
    signal
  });
}

export function submitApprovalDecision(
  requestId: string,
  payload: { decision: 'approved' | 'rejected'; comment?: string },
  token: string,
  signal?: AbortSignal
): Promise<{ approvalRequest: ApprovalRequestItem }> {
  return apiRequest<{ approvalRequest: ApprovalRequestItem }>(
    `/approvals/${encodeURIComponent(requestId)}/decisions`,
    {
      method: 'POST',
      body: payload,
      token,
      signal
    }
  );
}

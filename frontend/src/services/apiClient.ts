import {
  ApiEnvelope,
  ApiErrorEnvelope,
  AuthArchitectureStatusData,
  AuthTokenResponseData,
  AuthUserProfile,
  CredentialStatusReportData,
  CsflePreparationStatusData,
  DocumentSubmissionMetadataPayload,
  HealthResponseData,
  IntegritySummaryData,
  LoginRequestPayload,
  RegisterRequestPayload,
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

/**
 * Implemented in Phase 1 backend (`GET /api/v1/health`).
 */
export function fetchBackendHealth(signal?: AbortSignal): Promise<HealthResponseData> {
  return apiRequest<HealthResponseData>('/health', { signal });
}

/**
 * Implemented in Phase 1 backend (`GET /api/v1/auth/status`).
 */
export function fetchAuthArchitectureStatus(
  signal?: AbortSignal
): Promise<AuthArchitectureStatusData> {
  return apiRequest<AuthArchitectureStatusData>('/auth/status', { signal });
}

/**
 * Implemented in Phase 1 backend (`GET /api/v1/documents/csfle-status`).
 */
export function fetchDocumentCsfleStatus(
  signal?: AbortSignal
): Promise<CsflePreparationStatusData> {
  return apiRequest<CsflePreparationStatusData>('/documents/csfle-status', { signal });
}

/**
 * Implemented in Phase 1 backend (`GET /api/v1/verifications/status`).
 */
export function fetchVerificationReadinessStatus(
  signal?: AbortSignal
): Promise<ZkpReadinessStatusData> {
  return apiRequest<ZkpReadinessStatusData>('/verifications/status', { signal });
}

/**
 * Calls `GET /api/v1/auth/me`.
 * Note: Phase 1 backend returns 401 without Bearer token and 501 AUTH_PROVIDER_NOT_CONFIGURED
 * until JWT/OIDC verification is implemented.
 */
export function fetchCurrentAuthenticatedUser(
  token: string,
  signal?: AbortSignal
): Promise<{ user: AuthUserProfile | null }> {
  return apiRequest<{ user: AuthUserProfile | null }>('/auth/me', { token, signal });
}

/**
 * Calls `POST /api/v1/auth/login` when backend authentication endpoints are added.
 * Currently unimplemented in Phase 1 backend (returns 404 ROUTE_NOT_FOUND).
 */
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

/**
 * Calls `POST /api/v1/auth/register` when backend registration endpoints are added.
 * Currently unimplemented in Phase 1 backend (returns 404 ROUTE_NOT_FOUND).
 */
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

/**
 * Sends ONLY non-PII metadata matching the Phase 1 Zod contract on `POST /api/v1/documents`.
 * Raw document contents or personal fields are NEVER sent to this endpoint.
 * Note: Phase 1 backend enforces Bearer authentication and returns 401/501 until Phase 3+ CSFLE
 * and JWT verification are completed.
 */
export function submitDocumentMetadataContract(
  payload: Pick<DocumentSubmissionMetadataPayload, 'documentType' | 'credentialCategory' | 'issuerName'>,
  token?: string,
  signal?: AbortSignal
): Promise<unknown> {
  return apiRequest<unknown>('/documents', {
    method: 'POST',
    body: payload,
    token,
    signal
  });
}

/**
 * Verifies a browser-generated Groth16 ZKP proof + publicSignals on the backend.
 * Private inputs (DOB, secret credential values, salts) are NEVER sent here.
 */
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

export function fetchIntegritySummary(signal?: AbortSignal): Promise<IntegritySummaryData> {
  return apiRequest<IntegritySummaryData>('/integrity/summary', { signal });
}

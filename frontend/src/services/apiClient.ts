import { ApiEnvelope, HealthResponseData } from '../types/api';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, '') || 'http://localhost:4000/api/v1';

export async function fetchBackendHealth(signal?: AbortSignal): Promise<HealthResponseData> {
  const response = await fetch(`${API_BASE_URL}/health`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal
  });

  if (!response.ok) {
    throw new Error(`Health endpoint returned HTTP ${response.status}`);
  }

  const payload = (await response.json()) as ApiEnvelope<HealthResponseData>;
  return payload.data;
}

export function getConfiguredApiBaseUrl(): string {
  return API_BASE_URL;
}

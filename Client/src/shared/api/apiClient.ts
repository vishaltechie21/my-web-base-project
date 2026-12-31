import { API_BASE_URL, getAuthHeaders } from '@core/http/api';
import { NoReplyError, fetchWithRetry } from '@core/http/fetchWithRetry';

/**
 * What every module's API answers. Hospital lists send their paging next to
 * `data`; Accounts and Factory send `{ data, total, page, ... }` inside it.
 */
export interface ApiEnvelope<T> {
  success: boolean;
  data?: T;
  error?: string;
  total?: number;
  page?: number;
  limit?: number;
  totalPages?: number;
}

/** Leaves out what is empty, so a cleared filter is not sent. */
export function toQueryString(query?: object): string {
  if (!query) return '';
  const params = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      params.append(key, String(value));
    }
  });
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

/**
 * The one place a module's API is called from, so sign-in headers, retries and
 * the server's own error message work the same everywhere.
 */
export function createApiClient(modulePath: string) {
  const base = `${API_BASE_URL}/api/${modulePath}`;

  /** The whole answer, for lists that send paging next to `data`. */
  async function requestEnvelope<T>(path: string, init: RequestInit = {}): Promise<ApiEnvelope<T>> {
    const response = await fetchWithRetry(`${base}${path}`, {
      ...init,
      headers: { ...getAuthHeaders(), ...(init.headers || {}) },
    });

    let payload: ApiEnvelope<T> | null = null;
    try {
      payload = (await response.json()) as ApiEnvelope<T>;
    } catch {
      payload = null;
    }

    // A gateway answered because the server behind it did not.
    if (response.status >= 502 && !payload) throw new NoReplyError('The server is not answering. Try again in a minute.');
    if (!response.ok || !payload?.success) {
      throw new Error(payload?.error || `Request failed (${response.status} ${response.statusText})`);
    }
    return payload;
  }

  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    return (await requestEnvelope<T>(path, init)).data as T;
  }

  const send = <T>(method: 'POST' | 'PUT', path: string, body: unknown, signal?: AbortSignal) =>
    request<T>(path, { method, body: JSON.stringify(body), signal });

  return { requestEnvelope, request, send };
}

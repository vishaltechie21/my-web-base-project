// Local backend URL used during development
const LOCALHOST_API_BASE_URL = 'http://127.0.0.1:3002';

// Production backend (Azure App Service)
export const PRODUCTION_API_BASE_URL =
  'https://hrms-api-hhfedphyfahzgehb.eastasia-01.azurewebsites.net';

// Optional override via Vite environment variables (e.g. VITE_API_BASE_URL)
const ENV_API_BASE_URL = typeof import.meta !== 'undefined' && import.meta.env
  ? (import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL) as string | undefined
  : undefined;

function resolveApiBaseUrl(): string {
  // 1) Build-time env variable wins (trailing slash removed)
  if (ENV_API_BASE_URL && ENV_API_BASE_URL.trim().length > 0) {
    return ENV_API_BASE_URL.trim().replace(/\/+$/, '');
  }

  // 2) Local development
  if (typeof window !== 'undefined') {
    const hostname = window.location.hostname;
    const isLocalHost = hostname === 'localhost' || hostname === '127.0.0.1';

    if (isLocalHost) {
      return LOCALHOST_API_BASE_URL;
    }
  }

  // 3) Everything else (Azure Static Web App etc.) uses the real backend.
  // No window.location.origin fallback: the frontend host does not serve the API.
  return PRODUCTION_API_BASE_URL;
}

export const API_BASE_URL = resolveApiBaseUrl();

// ✅ CallerDesk external API base URL
export const CALLERDESK_API_BASE_URL = 'https://app.callerdesk.io/api';

/**
 * Read the saved session from sessionStorage (per-tab session) or localStorage ("Remember me").
 * Respects `auth_detached === '1'` so a logged-out isolated tab does not fall back to localStorage.
 * Use this everywhere instead of reading storage directly.
 */
export function readStoredSessionRaw(): string | null {
  try {
    const sessionRaw = sessionStorage.getItem('user_session');
    if (sessionRaw) return sessionRaw;
    if (sessionStorage.getItem('auth_detached') === '1') return null;
    return localStorage.getItem('user_session');
  } catch (e) {
    console.error('Storage access failed', e);
    return null;
  }
}

/**
 * Reject if a promise does not settle within `ms` milliseconds.
 * Works with any promise (UserService calls, Supabase queries, etc).
 */
export function withTimeout<T>(
  promise: Promise<T>,
  ms = 10000,
  label = 'Request',
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out`)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/**
 * fetch() with an abort timeout.
 */
export async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit = {},
  timeoutMs = 10000,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Get headers with authorization token
 */
export function getAuthHeaders() {
  const savedSession = readStoredSessionRaw();
  let token = null;
  let userId = null;
  let userRole = null;
  let organizationId = null;

  if (savedSession) {
    try {
      const parsed = JSON.parse(savedSession);
      token = parsed.token;
      userId = parsed.user_id || parsed.id;
      userRole = parsed.role;
      organizationId = parsed.organization_id;
    } catch (e) {
      console.error('Error parsing session for headers', e);
    }
  }

  return {
    'Content-Type': 'application/json',
    ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
    ...(userId ? { 'X-User-Id': userId } : {}),
    ...(userRole ? { 'X-User-Role': userRole } : {}),
    ...(organizationId ? { 'X-Organization-Id': organizationId } : {})
  };
}
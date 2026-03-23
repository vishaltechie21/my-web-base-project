// Local backend URL used during development
const LOCALHOST_API_BASE_URL = 'http://localhost:3002';

// Render production deployment URL
export const PRODUCTION_API_BASE_URL = 'https://crm.maxpinetechnology.com';

// Optional override via Vite environment variables (e.g. VITE_API_BASE_URL)
const ENV_API_BASE_URL = typeof import.meta !== 'undefined' && import.meta.env
  ? (import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL) as string | undefined
  : undefined;

function resolveApiBaseUrl(): string {
  if (ENV_API_BASE_URL && ENV_API_BASE_URL.trim().length > 0) {
    return ENV_API_BASE_URL.trim();
  }

  if (typeof window !== 'undefined') {
    const hostname = window.location.hostname;
    const isLocalHost = hostname === 'localhost' || hostname === '127.0.0.1';

    if (isLocalHost) {
      return LOCALHOST_API_BASE_URL;
    }
    // Same origin: dev/prod frontend always talks to the backend on the same host (no wrong-server requests)
    return window.location.origin;
  }

  return PRODUCTION_API_BASE_URL;
}

export const API_BASE_URL = resolveApiBaseUrl();

// ✅ CallerDesk external API base URL
export const CALLERDESK_API_BASE_URL = 'https://app.callerdesk.io/api';


/**
 * Get headers with authorization token
 */
export function getAuthHeaders() {
  const savedSession = localStorage.getItem('user_session');
  let token = null;
  
  if (savedSession) {
    try {
      const parsed = JSON.parse(savedSession);
      token = parsed.token;
    } catch (e) {
      console.error('Error parsing session for headers', e);
    }
  }

  return {
    'Content-Type': 'application/json',
    ...(token ? { 'Authorization': `Bearer ${token}` } : {})
  };
}


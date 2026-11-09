import { API_BASE_URL, getAuthHeaders } from '@core/http/api';

export interface UserSession {
  id: string;
  user_id: string;
  session_token: string | null;
  ip_address: string | null;
  browser: string | null;
  device: string | null;
  os: string | null;
  location_city: string | null;
  location_country: string | null;
  is_active: boolean;
  login_at: string;
  logout_at: string | null;
  active_duration: number | null;
  user_agent: string | null;
  last_activity: string | null;
  created_at: string;
  profiles?: {
    id: string;
    name: string;
    email: string;
    role: string;
  } | null;
}

export interface SessionRevokeResponse {
  success: boolean;
  message: string;
}

export interface UserActivityLog {
  id: string;
  user_id: string;
  session_id: string | null;
  activity_type: string;
  activity_name: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  details: any;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
  profiles?: {
    id: string;
    name: string;
    email: string;
    role: string;
  } | null;
}

const API_ENDPOINT = `${API_BASE_URL}/api/session-management`;

export const sessionManagementService = {
  /**
   * Get all user sessions (admin only)
   */
  async getAllSessions(): Promise<UserSession[]> {
    const response = await fetch(`${API_ENDPOINT}/sessions`, {
      method: 'GET',
      headers: getAuthHeaders()
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: 'Failed to fetch sessions' }));
      throw new Error(error.error || 'Failed to fetch sessions');
    }

    const result = await response.json();
    return result.data || [];
  },

  /**
   * Get sessions for a specific user (admin only)
   */
  async getUserSessions(userId: string): Promise<UserSession[]> {
    const response = await fetch(`${API_ENDPOINT}/sessions/user/${userId}`, {
      method: 'GET',
      headers: getAuthHeaders()
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: 'Failed to fetch user sessions' }));
      throw new Error(error.error || 'Failed to fetch user sessions');
    }

    const result = await response.json();
    return result.data || [];
  },

  /**
   * Get active session count for a user
   */
  async getActiveSessionCount(userId?: string): Promise<number> {
    const url = userId
      ? `${API_ENDPOINT}/sessions/active/count?user_id=${userId}`
      : `${API_ENDPOINT}/sessions/active/count`;

    const response = await fetch(url, {
      method: 'GET',
      headers: getAuthHeaders()
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: 'Failed to fetch active session count' }));
      throw new Error(error.error || 'Failed to fetch active session count');
    }

    const result = await response.json();
    return result.activeSessionCount || 0;
  },

  /**
   * Revoke a specific session (admin only)
   */
  async revokeSession(sessionId: string): Promise<SessionRevokeResponse> {
    const response = await fetch(`${API_ENDPOINT}/sessions/${sessionId}/revoke`, {
      method: 'POST',
      headers: getAuthHeaders()
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: 'Failed to revoke session' }));
      throw new Error(error.error || 'Failed to revoke session');
    }

    return response.json();
  },

  /**
   * Revoke all sessions for a specific user (admin only)
   */
  async revokeAllUserSessions(userId: string): Promise<SessionRevokeResponse> {
    const response = await fetch(`${API_ENDPOINT}/sessions/user/${userId}/revoke-all`, {
      method: 'POST',
      headers: getAuthHeaders()
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: 'Failed to revoke all sessions' }));
      throw new Error(error.error || 'Failed to revoke all sessions');
    }

    return response.json();
  }
};
import { API_BASE_URL, readStoredSessionRaw } from '@core/http/api'
import type { CrmUserProfile } from '@shared/types/user'

const BASE = `${API_BASE_URL}/api/session-context`

function buildAuthHeaders(): HeadersInit {
  const savedSession = readStoredSessionRaw()
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  }
  if (savedSession) {
    try {
      const parsed = JSON.parse(savedSession) as { user_id?: string; role?: string; token?: string }
      // Primary auth: JWT Bearer token
      if (parsed.token) {
        headers['Authorization'] = `Bearer ${parsed.token}`
      }
      // Legacy headers as fallback for backward compatibility
      if (parsed.user_id) headers['X-User-Id'] = parsed.user_id
      if (parsed.role) headers['X-User-Role'] = parsed.role
    } catch (error) {
      console.error('Error parsing session from localStorage:', error)
    }
  }
  return headers
}

async function parseJson<T>(response: Response): Promise<T> {
  const body = (await response.json()) as { success?: boolean; error?: string; data?: T }
  if (!response.ok || body.success === false) {
    throw new Error(body.error || response.statusText || 'Request failed')
  }
  return body.data as T
}

export class SessionContextApi {
  static async getOrganizationProfile(organizationId: string): Promise<CrmUserProfile | null> {
    const response = await fetch(`${BASE}/organization/${encodeURIComponent(organizationId)}`, {
      method: 'GET',
      headers: buildAuthHeaders(),
    })
    const data = await parseJson<CrmUserProfile | null>(response)
    return data
  }

  static async getOrganizationsCount(): Promise<number> {
    const response = await fetch(`${BASE}/organizations/count`, {
      method: 'GET',
      headers: buildAuthHeaders(),
    })
    const data = await parseJson<{ count: number }>(response)
    return data.count ?? 0
  }

  static async listOrganizationsSummary(): Promise<Array<{ id: string; name: string | null; email: string | null }>> {
    const response = await fetch(`${BASE}/organizations/list`, {
      method: 'GET',
      headers: buildAuthHeaders(),
    })
    const data = await parseJson<{ organizations: Array<{ id: string; name: string | null; email: string | null }> }>(
      response
    )
    return data.organizations ?? []
  }

  static async getOrganizationPermissions(organizationId: string): Promise<unknown[]> {
    const response = await fetch(
      `${BASE}/organization/${encodeURIComponent(organizationId)}/permissions`,
      {
        method: 'GET',
        headers: buildAuthHeaders(),
      }
    )
    const data = await parseJson<{ permissions: unknown[] }>(response)
    return data.permissions ?? []
  }

  static async getOrganizationFeatures(organizationId: string): Promise<unknown[]> {
    const response = await fetch(`${BASE}/organization/${encodeURIComponent(organizationId)}/features`, {
      method: 'GET',
      headers: buildAuthHeaders(),
    })
    const data = await parseJson<{ features: unknown[] }>(response)
    return data.features ?? []
  }
}

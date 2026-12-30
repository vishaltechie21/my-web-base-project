import { useQuery } from '@tanstack/react-query'
import { API_BASE_URL, getAuthHeaders } from '@core/http/api'

/** What a platform administrator does to any organization. The server refuses everyone else. */

const BASE_URL = `${API_BASE_URL}/api/users/organizations`
export const ORGANIZATIONS_KEY = ['administrator-organizations']

export interface ManagedOrganization {
  id: string
  name: string
  email: string
  status: string
  features: string[]
  permissions: string[]
  /** Switched off by an administrator inside the modules above. Null: access was never saved. */
  blocked_permissions: string[] | null
  organization_token: string | null
  created_at: string
  managers: number
  agents: number
  leads: number
}

export interface OrganizationAccessInput {
  features: string[]
  permissions: string[]
  blockedPermissions: string[]
}

export interface OrganizationDetailsInput {
  name?: string
  email?: string
  status?: string
  password?: string
}

async function request<T>(path: string, init?: { method: string; body?: unknown }): Promise<T> {
  const response = await fetch(`${BASE_URL}${path}`, {
    method: init?.method ?? 'GET',
    headers: getAuthHeaders(),
    body: init?.body === undefined ? undefined : JSON.stringify(init.body),
  })
  const json = (await response.json().catch(() => null)) as { success?: boolean; data?: T; error?: string } | null
  if (!response.ok || !json?.success) {
    throw new Error(json?.error || 'The server did not answer as expected. Try again.')
  }
  return json.data as T
}

export const OrganizationAdminApi = {
  list: () => request<ManagedOrganization[]>(''),
  updateDetails: (id: string, details: OrganizationDetailsInput) =>
    request<void>(`/${encodeURIComponent(id)}`, { method: 'PUT', body: details }),
  updateAccess: (id: string, access: OrganizationAccessInput) =>
    request<OrganizationAccessInput>(`/${encodeURIComponent(id)}/access`, { method: 'PUT', body: access }),
  createToken: (id: string) =>
    request<{ token: string }>(`/${encodeURIComponent(id)}/token`, { method: 'POST' }),
}

/** Every organization with its modules, permissions and counts. */
export function useManagedOrganizations() {
  return useQuery({ queryKey: ORGANIZATIONS_KEY, queryFn: OrganizationAdminApi.list })
}

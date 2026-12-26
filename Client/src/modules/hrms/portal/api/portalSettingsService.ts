import { API_BASE_URL, getAuthHeaders } from '@core/http/api'
import type { PortalSettingsMap, PortalAuditLogEntry, PolicyDocument } from '../types'

export class PortalSettingsService {
  static async getSettings(): Promise<PortalSettingsMap> {
    const response = await fetch(`${API_BASE_URL}/api/portal-settings`, {
      method: 'GET',
      headers: getAuthHeaders(),
    })

    if (!response.ok) {
      throw new Error(`Failed to load portal settings: ${response.statusText}`)
    }

    const result = await response.json()
    if (!result.success || !result.data) {
      throw new Error(result.error || 'Failed to load portal settings')
    }

    return result.data as PortalSettingsMap
  }

  static async updateSetting<K extends keyof PortalSettingsMap>(
    key: K,
    value: PortalSettingsMap[K]
  ): Promise<void> {
    const response = await fetch(`${API_BASE_URL}/api/portal-settings/${String(key)}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify({ value }),
    })

    if (!response.ok) {
      const err = await response.json().catch(() => ({}))
      throw new Error(err.error || `Failed to update ${String(key)}`)
    }
  }

  static async getAuditLogs(): Promise<PortalAuditLogEntry[]> {
    const response = await fetch(`${API_BASE_URL}/api/portal-settings/audit-logs`, {
      method: 'GET',
      headers: getAuthHeaders(),
    })

    if (!response.ok) {
      const err = await response.json().catch(() => ({}))
      throw new Error(err.error || `Failed to fetch audit logs: ${response.statusText}`)
    }

    const result = await response.json()
    return (result.data || []) as PortalAuditLogEntry[]
  }

  static async getPolicies(): Promise<PolicyDocument[]> {
    const response = await fetch(`${API_BASE_URL}/api/portal-settings/policies`, {
      method: 'GET',
      headers: getAuthHeaders(),
    })
    const result = await response.json().catch(() => ({}))
    if (!response.ok || !result.success) {
      throw new Error(result.error || 'Failed to load policies')
    }
    return (result.data || []) as PolicyDocument[]
  }

  static async createPolicy(payload: {
    title: string
    category: string
    summary?: string
    version?: string
    effective_date?: string
    document_url?: string
    file_name?: string
    file_size?: number
    mime_type?: string
    requires_acknowledgement: boolean
  }): Promise<PolicyDocument> {
    const response = await fetch(`${API_BASE_URL}/api/portal-settings/policies`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(payload),
    })
    const result = await response.json().catch(() => ({}))
    if (!response.ok || !result.success) {
      throw new Error(result.error || 'Failed to publish policy')
    }
    return result.data as PolicyDocument
  }

  static async acknowledgePolicy(policyId: string): Promise<{ policy_id: string; acknowledged_at: string }> {
    const response = await fetch(`${API_BASE_URL}/api/portal-settings/policies/${policyId}/acknowledge`, {
      method: 'POST',
      headers: getAuthHeaders(),
    })
    const result = await response.json().catch(() => ({}))
    if (!response.ok || !result.success) {
      throw new Error(result.error || 'Failed to acknowledge policy')
    }
    return result.data
  }

  static async deletePolicy(policyId: string): Promise<void> {
    const response = await fetch(`${API_BASE_URL}/api/portal-settings/policies/${policyId}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
    })
    const result = await response.json().catch(() => ({}))
    if (!response.ok || !result.success) {
      throw new Error(result.error || 'Failed to delete policy')
    }
  }
}

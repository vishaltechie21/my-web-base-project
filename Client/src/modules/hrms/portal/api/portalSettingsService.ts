import { API_BASE_URL, getAuthHeaders } from '@core/http/api'
import type { PortalSettingsMap, PortalAuditLogEntry } from '../types'

export class PortalSettingsService {
  /**
   * Fetch all portal settings for current user's organization
   */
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

  /**
   * Update a specific configuration section
   */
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

  /**
   * Fetch audit logs for portal settings changes
   */
  static async getAuditLogs(): Promise<PortalAuditLogEntry[]> {
    const response = await fetch(`${API_BASE_URL}/api/portal-settings/audit-logs`, {
      method: 'GET',
      headers: getAuthHeaders(),
    })

    if (!response.ok) {
      throw new Error(`Failed to fetch audit logs: ${response.statusText}`)
    }

    const result = await response.json()
    return (result.data || []) as PortalAuditLogEntry[]
  }
}

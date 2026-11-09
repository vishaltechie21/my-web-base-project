import { API_BASE_URL, getAuthHeaders } from '@core/http/api'

// Minimal lead shape used by this service (we only need fields the server uses for assignment)
type Lead = { id: string; city?: string; location?: string; address?: Record<string, string> | string; state?: string; street?: string }

export class AssignmentService {
  static async assignLeadToRule(
    lead: Lead,
    organizationId: string,
    ruleId?: string
  ): Promise<string | null> {
    try {
      const res = await fetch(`${API_BASE_URL}/api/leads/assignment/assign-to-rule`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          lead: lead as Record<string, unknown>,
          organizationId,
          ruleId: ruleId || undefined
        })
      })
      const body = (await res.json()) as { success?: boolean; assignedAgentId?: string | null; error?: string }
      if (!res.ok || !body.success) {
        console.error('assignLeadToRule:', body.error)
        return null
      }
      return body.assignedAgentId ?? null
    } catch (error) {
      console.error('Error in assignLeadToRule:', error)
      return null
    }
  }

  static async hasAssignmentRules(organizationId: string): Promise<boolean> {
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/leads/assignment/has-rules?organizationId=${encodeURIComponent(organizationId)}`,
        { headers: getAuthHeaders() }
      )
      const body = (await res.json()) as { success?: boolean; has?: boolean; error?: string }
      if (!res.ok || !body.success) {
        console.error('hasAssignmentRules:', body.error)
        return false
      }
      return Boolean(body.has)
    } catch (error) {
      console.error('Error in hasAssignmentRules:', error)
      return false
    }
  }
}

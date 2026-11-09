import { API_BASE_URL, getAuthHeaders } from '@core/http/api'
import type { CrmUserProfile } from '@shared/types/user'
import type {
  CreateUnitReleaseRequestPayload,
  DecideUnitReleaseRequestPayload,
  UnitReleaseRequestWithRelations
} from '@crm/deals/unitRelease.types'

class UnitReleaseRequestService {
  private getHeaders() {
    return getAuthHeaders()
  }

  async createReleaseRequest(
    payload: CreateUnitReleaseRequestPayload
  ): Promise<UnitReleaseRequestWithRelations> {
    const res = await fetch(`${API_BASE_URL}/api/unit-release-requests`, {
      method: 'POST',
      headers: {
        ...this.getHeaders(),
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        plotId: payload.plotId,
        leadId: payload.leadId,
        reason: payload.reason,
        newLeadId: payload.newLeadId ?? null,
        organizationId: payload.organizationId,
        requestedBy: payload.requestedBy,
        holdSnapshot: payload.holdSnapshot
      })
    })

    const body = await res.json() as { success?: boolean; data?: UnitReleaseRequestWithRelations; error?: string }
    if (!res.ok || !body.success || !body.data) {
      throw new Error(body.error || 'Failed to create release request')
    }

    return body.data
  }

  async getRequestById(requestId: string): Promise<UnitReleaseRequestWithRelations> {
    const res = await fetch(`${API_BASE_URL}/api/unit-release-requests/${requestId}`, {
      method: 'GET',
      headers: this.getHeaders()
    })

    const body = await res.json() as { success?: boolean; data?: UnitReleaseRequestWithRelations; error?: string }
    if (!res.ok || !body.success || !body.data) {
      throw new Error(body.error || 'Failed to fetch release request')
    }

    return body.data
  }

  async getRequestsByLead(leadId: string): Promise<UnitReleaseRequestWithRelations[]> {
    const res = await fetch(`${API_BASE_URL}/api/unit-release-requests/lead/${leadId}`, {
      method: 'GET',
      headers: this.getHeaders()
    })

    const body = await res.json() as { success?: boolean; data?: UnitReleaseRequestWithRelations[]; error?: string }
    if (!res.ok || !body.success || !body.data) {
      throw new Error(body.error || 'Failed to fetch release requests')
    }

    return body.data
  }

  async checkPendingReleaseRequests(plotIds: string[]): Promise<Map<string, { id: string; plot_number: string; reason: string; requestedBy: string }>> {
    if (plotIds.length === 0) {
      return new Map()
    }

    const res = await fetch(`${API_BASE_URL}/api/unit-release-requests/check-pending`, {
      method: 'POST',
      headers: { ...this.getHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ plotIds })
    })

    const body = await res.json() as { success?: boolean; data?: Array<{ id: string; plot_id: string; plot_number: string; reason: string; requestedBy: string }>; error?: string }
    if (!res.ok || !body.success || !body.data) {
      console.error('Error checking pending release requests:', body.error)
      return new Map()
    }

    const pendingMap = new Map<string, { id: string; plot_number: string; reason: string; requestedBy: string }>()
    for (const item of body.data) {
      pendingMap.set(item.plot_id, item)
    }

    return pendingMap
  }

  async getManagerPendingRequests(managerId: string): Promise<UnitReleaseRequestWithRelations[]> {
    const res = await fetch(`${API_BASE_URL}/api/unit-release-requests/manager/${managerId}/pending`, {
      method: 'GET',
      headers: this.getHeaders()
    })

    const body = await res.json() as { success?: boolean; data?: UnitReleaseRequestWithRelations[]; error?: string }
    if (!res.ok || !body.success || !body.data) {
      throw new Error(body.error || 'Failed to fetch pending requests')
    }

    return body.data
  }

  async getManagerRecentDecisions(managerId: string): Promise<UnitReleaseRequestWithRelations[]> {
    const res = await fetch(`${API_BASE_URL}/api/unit-release-requests/manager/${managerId}/recent-decisions`, {
      method: 'GET',
      headers: this.getHeaders()
    })

    const body = await res.json() as { success?: boolean; data?: UnitReleaseRequestWithRelations[]; error?: string }
    if (!res.ok || !body.success || !body.data) {
      throw new Error(body.error || 'Failed to fetch recent decisions')
    }

    return body.data
  }

  async getAgentReleaseRequests(
    agentId: string
  ): Promise<UnitReleaseRequestWithRelations[]> {
    const res = await fetch(`${API_BASE_URL}/api/unit-release-requests/agent/${agentId}`, {
      method: 'GET',
      headers: this.getHeaders()
    })

    const body = await res.json() as { success?: boolean; data?: UnitReleaseRequestWithRelations[]; error?: string }
    if (!res.ok || !body.success || !body.data) {
      throw new Error(body.error || 'Failed to fetch agent release requests')
    }

    return body.data
  }

  async getPendingRequestsByLead(leadId: string): Promise<UnitReleaseRequestWithRelations[]> {
    const res = await fetch(`${API_BASE_URL}/api/unit-release-requests/lead/${leadId}/pending`, {
      method: 'GET',
      headers: this.getHeaders()
    })

    const body = await res.json() as { success?: boolean; data?: UnitReleaseRequestWithRelations[]; error?: string }
    if (!res.ok || !body.success || !body.data) {
      throw new Error(body.error || 'Failed to fetch pending requests')
    }

    return body.data
  }

  async getUnitWithProjectInfo(plotId: string): Promise<{
    project_id: string | null
    project_name: string | null
    plot_number: string | null
    status: string | null
    hold_by: string | null
    hold_valid_till: string | null
  }> {
    const res = await fetch(`${API_BASE_URL}/api/unit-release-requests/unit-project/${plotId}`, {
      method: 'GET',
      headers: this.getHeaders()
    })

    const body = await res.json() as {
      success?: boolean
      data?: {
        project_id: string | null
        project_name: string | null
        plot_number: string | null
        status: string | null
        hold_by: string | null
        hold_valid_till: string | null
      }
      error?: string
    }
    if (!res.ok || !body.success || !body.data) {
      throw new Error(body.error || 'Failed to fetch unit information')
    }

    return body.data
  }

  async cancelPendingRequestsForLead(
    leadId: string,
    reason: string,
    cancelledBy: CrmUserProfile
  ): Promise<void> {
    const res = await fetch(`${API_BASE_URL}/api/unit-release-requests/lead/${leadId}/cancel-pending`, {
      method: 'POST',
      headers: { ...this.getHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason, cancelledBy: cancelledBy.id })
    })

    const body = await res.json() as { success?: boolean; error?: string }
    if (!res.ok || !body.success) {
      throw new Error(body.error || 'Failed to cancel pending requests')
    }

    // Dispatch custom event to notify timeline components to refresh
    window.dispatchEvent(new CustomEvent('timelineEventCreated', {
      detail: { leadId }
    }))
  }

  async decideReleaseRequest(
    payload: DecideUnitReleaseRequestPayload,
    _profile: CrmUserProfile
  ): Promise<UnitReleaseRequestWithRelations> {
    const res = await fetch(`${API_BASE_URL}/api/unit-release-requests/decide`, {
      method: 'POST',
      headers: { ...this.getHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requestId: payload.requestId,
        action: payload.action,
        decisionNotes: payload.decisionNotes ?? null,
        targetLeadId: payload.targetLeadId ?? null
      })
    })

    const body = await res.json() as { success?: boolean; data?: UnitReleaseRequestWithRelations; error?: string }
    if (!res.ok || !body.success || !body.data) {
      throw new Error(body.error || 'Failed to decide release request')
    }

    return body.data
  }
}

export const unitReleaseRequestService = new UnitReleaseRequestService()

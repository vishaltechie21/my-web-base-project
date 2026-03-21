import { API_BASE_URL } from '../api'
import type { CrmUserProfile } from '../types/user'
import type {
  EmployeeOnboarding,
  OnboardingStatus,
  CreateOnboardingData,
  OnboardingDashboardStats,
  OnboardingListItem,
} from '../types/hrms'

export class OnboardingManagementService {
  constructor(private user: CrmUserProfile) { }

  private getAuthHeaders(organizationId?: string | null): HeadersInit {
    const savedSession = localStorage.getItem('user_session')
    let userId = ''
    let userRole = ''

    if (savedSession) {
      try {
        const session = JSON.parse(savedSession)
        userId = session.user_id || ''
        userRole = session.role || ''
      } catch (e) {
        console.error('Error parsing session:', e)
      }
    }

    const headers: Record<string, string> = {
      'X-User-Id': userId,
      'X-User-Role': userRole,
    }
    const org = organizationId?.trim()
    if (org) {
      headers['X-Organization-Id'] = org
    }
    return headers
  }

  /**
   * Create new onboarding
   */
  async createOnboarding(data: CreateOnboardingData): Promise<{
    user: CrmUserProfile
    onboarding: EmployeeOnboarding
  }> {
    try {
      const formData = new FormData()
      Object.entries(data).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          if (key === 'resume' && value instanceof File) {
            formData.append('resume', value)
          } else {
            formData.append(key, String(value))
          }
        }
      })

      const response = await fetch(`${API_BASE_URL}/api/onboarding/create`, {
        method: 'POST',
        headers: {
          'X-User-Id': (this.getAuthHeaders() as any)['X-User-Id'],
          'X-User-Role': (this.getAuthHeaders() as any)['X-User-Role']
        },
        body: formData
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to create onboarding')
      }
      const result = await response.json()
      return result.data
    } catch (error) {
      console.error('Error in createOnboarding:', error)
      throw error
    }
  }

  /**
   * Start onboarding process
   */
  async startOnboarding(onboardingId: string): Promise<EmployeeOnboarding> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/onboarding/start`, {
        method: 'POST',
        headers: {
          ...this.getAuthHeaders(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ onboarding_id: onboardingId })
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to start onboarding')
      }
      const result = await response.json()
      return result.data
    } catch (error) {
      console.error('Error in startOnboarding:', error)
      throw error
    }
  }

  /**
   * Complete checklist item
   */
  async completeChecklistItem(
    onboardingId: string,
    itemId: string,
    completed: boolean
  ): Promise<EmployeeOnboarding> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/onboarding/complete-checklist-item`, {
        method: 'POST',
        headers: {
          ...this.getAuthHeaders(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ onboarding_id: onboardingId, item_id: itemId, completed })
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to complete checklist item')
      }
      const result = await response.json()
      return result.data
    } catch (error) {
      console.error('Error in completeChecklistItem:', error)
      throw error
    }
  }

  /**
   * Approve onboarding
   */
  async approveOnboarding(onboardingId: string): Promise<EmployeeOnboarding> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/onboarding/approve`, {
        method: 'POST',
        headers: {
          ...this.getAuthHeaders(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ onboarding_id: onboardingId })
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to approve onboarding')
      }
      const result = await response.json()
      return result.updated
    } catch (error) {
      console.error('Error in approveOnboarding:', error)
      throw error
    }
  }

  /**
   * Reject onboarding
   */
  async rejectOnboarding(onboardingId: string, reason?: string): Promise<EmployeeOnboarding> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/onboarding/reject`, {
        method: 'POST',
        headers: {
          ...this.getAuthHeaders(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ onboarding_id: onboardingId, reason })
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to reject onboarding')
      }
      const result = await response.json()
      return result.data
    } catch (error) {
      console.error('Error in rejectOnboarding:', error)
      throw error
    }
  }

  /**
   * Get dashboard stats
   * @param organizationId Required context for administrators (sent as X-Organization-Id)
   */
  async getDashboardStats(organizationId?: string | null): Promise<OnboardingDashboardStats> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/onboarding/dashboard-stats`, {
        headers: this.getAuthHeaders(organizationId)
      })

      if (!response.ok) {
        throw new Error('Failed to fetch dashboard stats')
      }
      const result = await response.json()
      return result.data
    } catch (error) {
      console.error('Error in getDashboardStats:', error)
      throw error
    }
  }

  /**
   * Get onboarding list
   * @param organizationId Required context for administrators (sent as X-Organization-Id)
   */
  async getOnboardingList(
    filters?: { status?: OnboardingStatus; assigned_hr_id?: string },
    organizationId?: string | null
  ): Promise<OnboardingListItem[]> {
    try {
      const params = new URLSearchParams()
      if (filters?.status) params.append('status', filters.status)
      if (filters?.assigned_hr_id) params.append('assigned_hr_id', filters.assigned_hr_id)

      const response = await fetch(`${API_BASE_URL}/api/onboarding/list?${params.toString()}`, {
        headers: this.getAuthHeaders(organizationId)
      })

      if (!response.ok) throw new Error('Failed to fetch onboarding list')
      const result = await response.json()
      return result.data || []
    } catch (error) {
      console.error('Error in getOnboardingList:', error)
      throw error
    }
  }

  /**
   * Get onboarding by ID
   */
  async getOnboardingById(onboardingId: string): Promise<OnboardingListItem | null> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/onboarding/${onboardingId}`, {
        headers: this.getAuthHeaders()
      })

      if (!response.ok) return null
      const result = await response.json()
      return result.data
    } catch (error) {
      console.error('Error in getOnboardingById:', error)
      throw error
    }
  }

  /**
   * Get employee's own onboarding status
   */
  async getMyOnboardingStatus(): Promise<OnboardingListItem | null> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/onboarding/my-status`, {
        headers: this.getAuthHeaders()
      })

      if (!response.ok) return null
      const result = await response.json()
      return result.data
    } catch (error) {
      console.error('Error in getMyOnboardingStatus:', error)
      throw error
    }
  }

  /**
   * Check if organization has a default checklist
   */
  async hasDefaultChecklist(type: 'onboarding' | 'offboarding', organizationId?: string): Promise<boolean> {
    try {
      const effectiveOrgId = organizationId || (this.user.organization_id || this.user.id)
      const response = await fetch(`${API_BASE_URL}/api/onboarding/has-default-checklist?organizationId=${encodeURIComponent(effectiveOrgId)}&type=${type}`, {
        headers: this.getAuthHeaders(this.user.role === 'administrator' ? effectiveOrgId : undefined)
      })

      if (!response.ok) return false
      const result = await response.json()
      return result.hasDefault || false
    } catch (error) {
      console.error(`Error in hasDefaultChecklist (${type}):`, error)
      return false
    }
  }

  /**
   * Reset employee password
   */
  async resetEmployeePassword(userId: string, password: string): Promise<void> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/onboarding/reset-password`, {
        method: 'POST',
        headers: {
          ...this.getAuthHeaders(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ user_id: userId, password })
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to reset password')
      }
    } catch (error) {
      console.error('Error in resetEmployeePassword:', error)
      throw error
    }
  }
}

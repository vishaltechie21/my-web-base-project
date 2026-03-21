import { API_BASE_URL, getAuthHeaders } from '../api'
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

  private getAuthHeaders() {
    return getAuthHeaders()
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
        headers: this.getAuthHeaders(), // fetch correctly handles FormData with auth headers usually, but some browser/server combos need care.
        // Actually, you MUST NOT set Content-Type if using FormData, 
        // but 'getAuthHeaders' might have it.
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
   * Get onboarding list with filters
   */
  async getOnboardingList(filters?: {
    status?: OnboardingStatus
    search?: string
    organization_id?: string
  }): Promise<OnboardingListItem[]> {
    try {
      const params = new URLSearchParams()
      if (filters?.status) params.append('status', filters.status)
      if (filters?.search) params.append('search', filters.search)
      if (filters?.organization_id) params.append('organization_id', filters.organization_id)

      const response = await fetch(`${API_BASE_URL}/api/onboarding/list?${params.toString()}`, {
        headers: this.getAuthHeaders()
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to fetch onboarding list')
      }
      const result = await response.json()
      return result.data || []
    } catch (error) {
      console.error('Error in getOnboardingList:', error)
      throw error
    }
  }

  /**
   * Get dashboard statistics
   */
  async getDashboardStats(organizationId?: string): Promise<OnboardingDashboardStats> {
    try {
      const url = organizationId 
        ? `${API_BASE_URL}/api/onboarding/dashboard-stats?organization_id=${organizationId}`
        : `${API_BASE_URL}/api/onboarding/dashboard-stats`
        
      const response = await fetch(url, {
        headers: this.getAuthHeaders()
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
   * Get onboarding details by ID
   */
  async getOnboardingById(onboardingId: string): Promise<EmployeeOnboarding> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/onboarding/${onboardingId}`, {
        headers: this.getAuthHeaders()
      })

      if (!response.ok) {
        throw new Error('Failed to fetch onboarding details')
      }
      const result = await response.json()
      return result.data
    } catch (error) {
      console.error('Error in getOnboardingById:', error)
      throw error
    }
  }

  /**
   * Complete a checklist item
   */
  async completeChecklistItem(
    onboardingId: string,
    itemId: string,
    remarks?: string
  ): Promise<EmployeeOnboarding> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/onboarding/complete-checklist-item`, {
        method: 'POST',
        headers: {
          ...this.getAuthHeaders(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          onboarding_id: onboardingId,
          item_id: itemId,
          remarks
        })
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
  async approveOnboarding(onboardingId: string, remarks?: string): Promise<EmployeeOnboarding> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/onboarding/approve`, {
        method: 'POST',
        headers: {
          ...this.getAuthHeaders(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ onboarding_id: onboardingId, remarks })
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to approve onboarding')
      }
      const result = await response.json()
      return result.data
    } catch (error) {
       console.error('Error in approveOnboarding:', error)
       throw error
    }
  }

  /**
   * Reject onboarding
   */
  async rejectOnboarding(onboardingId: string, remarks: string): Promise<EmployeeOnboarding> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/onboarding/reject`, {
        method: 'POST',
        headers: {
          ...this.getAuthHeaders(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ onboarding_id: onboardingId, remarks })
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
   * Reset user password
   */
  async resetPassword(userId: string): Promise<{ success: boolean; message: string }> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/onboarding/reset-password`, {
        method: 'POST',
        headers: {
          ...this.getAuthHeaders(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ user_id: userId })
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to reset password')
      }
      return await response.json()
    } catch (error) {
      console.error('Error in resetPassword:', error)
      throw error
    }
  }
}

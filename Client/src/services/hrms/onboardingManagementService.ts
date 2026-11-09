import { API_BASE_URL, getAuthHeaders } from '@core/http/api'
import type { CrmUserProfile } from '@shared/types/user'
import type {
  EmployeeOnboarding,
  OnboardingStatus,
  CreateOnboardingData,
  OnboardingDashboardStats,
  OnboardingListItem,
} from '../../types/hrms'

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

      const headers = this.getAuthHeaders() as Record<string, string>;
      if (headers['Content-Type']) {
        delete headers['Content-Type'];
      }

      const response = await fetch(`${API_BASE_URL}/api/onboarding/create`, {
        method: 'POST',
        headers,
        body: formData
      })

      if (!response.ok) {
        // Safely parse error — server may return plain text (e.g. multer/nginx "Bad Request")
        let errorMessage = 'Failed to create onboarding'
        try {
          const result = await response.json()
          errorMessage = result.error || errorMessage
        } catch {
          const text = await response.text().catch(() => '')
          if (text) errorMessage = text
        }
        throw new Error(errorMessage)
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
  }, organizationId?: string): Promise<OnboardingListItem[]> {
    try {
      const params = new URLSearchParams()
      if (filters?.status) params.append('status', filters.status)
      if (filters?.search) params.append('search', filters.search)
      const effectiveOrgId = filters?.organization_id || organizationId
      if (effectiveOrgId) params.append('organization_id', effectiveOrgId)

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
    completed = true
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
          completed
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
   * Delete onboarding record
   */
  async deleteOnboarding(onboardingId: string): Promise<void> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/onboarding/${onboardingId}`, {
        method: 'DELETE',
        headers: this.getAuthHeaders()
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to delete onboarding')
      }
    } catch (error) {
      console.error('Error in deleteOnboarding:', error)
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

  // Backward-compatible helper used by CreateOnboarding page
  async getNextEmployeeId(organizationId: string): Promise<string> {
    try {
      const list = await this.getOnboardingList({ organization_id: organizationId })
      const ids = (list || [])
        .map(item => item.employee_id || item.user?.employee_id || '')
        .filter(Boolean)
      const numericMax = ids.reduce((max, raw) => {
        const match = String(raw).match(/(\d+)$/)
        const value = match ? Number.parseInt(match[1], 10) : 0
        return Number.isFinite(value) && value > max ? value : max
      }, 0)
      return `EMP${String(numericMax + 1).padStart(4, '0')}`
    } catch (error) {
      console.error('Error in getNextEmployeeId:', error)
      return `EMP${Date.now().toString().slice(-6)}`
    }
  }

  // Backward-compatible helper used by MyOnboardingStatus page
  async getMyOnboardingStatus(): Promise<OnboardingListItem | null> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/onboarding/my-status`, {
        headers: this.getAuthHeaders()
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to fetch onboarding status')
      }

      const result = await response.json()
      return (result.data || null) as OnboardingListItem | null
    } catch (error) {
      console.error('Error in getMyOnboardingStatus:', error)
      throw error
    }
  }

  // Backward-compatible helper used by OnboardingDashboard page
  async hasDefaultChecklist(type: 'onboarding' | 'offboarding', organizationId?: string): Promise<boolean> {
    if (!organizationId) {
      return false
    }

    try {
      const params = new URLSearchParams({
        type,
        organizationId
      })
      const response = await fetch(`${API_BASE_URL}/api/onboarding/has-default-checklist?${params.toString()}`, {
        headers: this.getAuthHeaders()
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to check default checklist')
      }

      const result = await response.json()
      return !!result.hasDefault
    } catch (error) {
      console.error('Error in hasDefaultChecklist:', error)
      return false
    }
  }

  // Backward-compatible helper used by OnboardingDetail page
  async resetEmployeePassword(userId: string, password: string): Promise<{ success: boolean; message: string }> {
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

      return await response.json()
    } catch (error) {
      console.error('Error in resetEmployeePassword:', error)
      throw error
    }
  }
}

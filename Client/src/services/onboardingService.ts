import { API_BASE_URL, getAuthHeaders } from '../api'
import type { CrmUserProfile } from '../types/user'
import type {
  OnboardingChecklist,
  EmployeeOnboarding,
  OffboardingChecklist,
  EmployeeOffboarding,
  ChecklistItem,
  OnboardingStatus
} from '../types/hrms'

export class OnboardingService {
  constructor(private user: CrmUserProfile) { }

  private getHeaders() {
    return getAuthHeaders()
  }

  // ========== ONBOARDING ==========

  /**
   * Get onboarding checklists for organization
   */
  async getOnboardingChecklists(organizationId: string): Promise<OnboardingChecklist[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/onboarding/checklists/${organizationId}`, {
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to fetch onboarding checklists')
      }

      const result = await response.json()
      return (result.data as OnboardingChecklist[]) || []
    } catch (error) {
      console.error('Error in getOnboardingChecklists:', error)
      throw error
    }
  }

  /**
   * Create onboarding checklist template (HR only)
   */
  async createOnboardingChecklist(
    organizationId: string,
    data: {
      name: string
      is_default?: boolean
      items: ChecklistItem[]
    }
  ): Promise<OnboardingChecklist> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/onboarding/checklists`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({
          organization_id: organizationId,
          ...data
        })
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to create onboarding checklist')
      }

      const result = await response.json()
      return result.data as OnboardingChecklist
    } catch (error) {
      console.error('Error in createOnboardingChecklist:', error)
      throw error
    }
  }

  /**
   * Set onboarding checklist as default
   */
  async setDefaultOnboardingChecklist(organizationId: string, checklistId: string): Promise<void> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/onboarding/checklists/${checklistId}/default`, {
        method: 'PATCH',
        headers: this.getHeaders(),
        body: JSON.stringify({ organizationId })
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to update default checklist')
      }
    } catch (error) {
      console.error('Error in setDefaultOnboardingChecklist:', error)
      throw error
    }
  }

  /**
   * Update onboarding checklist
   */
  async updateOnboardingChecklist(
    checklistId: string,
    data: {
      name?: string
      is_default?: boolean
      items?: ChecklistItem[]
    }
  ): Promise<OnboardingChecklist> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/onboarding/checklists/${checklistId}`, {
        method: 'PUT',
        headers: this.getHeaders(),
        body: JSON.stringify(data)
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to update onboarding checklist')
      }

      const result = await response.json()
      return result.data as OnboardingChecklist
    } catch (error) {
      console.error('Error in updateOnboardingChecklist:', error)
      throw error
    }
  }

  /**
   * Delete onboarding checklist
   */
  async deleteOnboardingChecklist(checklistId: string): Promise<void> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/onboarding/checklists/${checklistId}`, {
        method: 'DELETE',
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to delete onboarding checklist')
      }
    } catch (error) {
      console.error('Error in deleteOnboardingChecklist:', error)
      throw error
    }
  }

  /**
   * Start onboarding for employee
   */
  async startOnboarding(
    userId: string,
    checklistTemplateId: string,
    assignedHrId: string
  ): Promise<EmployeeOnboarding> {
    try {
      // Original service logic had manual template fetch and progress initialization
      // Backend OnboardingService.startOnboarding handles this now.
      // We'll need another method 'create' if startOnboarding just marks as started.
      // Wait, OnboardingController has `createOnboarding` and `startOnboarding`.
      // Let's use `startOnboarding` from backend if it maps.
      const response = await fetch(`${API_BASE_URL}/api/onboarding/start`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({
          user_id: userId,
          checklist_template_id: checklistTemplateId,
          assigned_hr_id: assignedHrId
        })
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to start onboarding')
      }

      const result = await response.json()
      return result.data as EmployeeOnboarding
    } catch (error) {
      console.error('Error in startOnboarding:', error)
      throw error
    }
  }

  /**
   * Update onboarding progress
   */
  async updateOnboardingProgress(
    onboardingId: string,
    itemId: string,
    completed: boolean
  ): Promise<EmployeeOnboarding> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/onboarding/complete-checklist-item`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({
          onboarding_id: onboardingId,
          item_id: itemId,
          completed
        })
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to update onboarding progress')
      }

      const result = await response.json()
      return result.data as EmployeeOnboarding
    } catch (error) {
      console.error('Error in updateOnboardingProgress:', error)
      throw error
    }
  }

  /**
   * Complete/Finalize onboarding
   */
  async completeOnboarding(onboardingId: string): Promise<EmployeeOnboarding> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/onboarding/approve`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({ onboarding_id: onboardingId })
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to complete onboarding')
      }

      const result = await response.json()
      return result.data as EmployeeOnboarding
    } catch (error) {
      console.error('Error in completeOnboarding:', error)
      throw error
    }
  }

  /**
   * Get employee onboarding
   */
  async getEmployeeOnboarding(userId: string): Promise<EmployeeOnboarding | null> {
    try {
      // Backend has getMyOnboardingStatus for the logged in user, 
      // but maybe not for a specific userId if viewer is HR.
      // Let's use getOnboardingList or similar.
      const response = await fetch(`${API_BASE_URL}/api/onboarding/list?user_id=${userId}`, {
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to fetch employee onboarding')
      }

      const result = await response.json()
      const list = result.data as EmployeeOnboarding[]
      const active = list.find(o => ['pending', 'in_progress'].includes(o.status))
      return active || null
    } catch (error) {
      console.error('Error in getEmployeeOnboarding:', error)
      throw error
    }
  }

  // ========== OFFBOARDING ==========

  /**
   * Get offboarding checklists for organization
   */
  async getOffboardingChecklists(organizationId: string): Promise<OffboardingChecklist[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/offboarding/checklists/${organizationId}`, {
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to fetch offboarding checklists')
      }

      const result = await response.json()
      return (result.data as OffboardingChecklist[]) || []
    } catch (error) {
      console.error('Error in getOffboardingChecklists:', error)
      throw error
    }
  }

  /**
   * Create offboarding checklist template (HR only)
   */
  async createOffboardingChecklist(
    organizationId: string,
    data: {
      name: string
      is_default?: boolean
      items: ChecklistItem[]
    }
  ): Promise<OffboardingChecklist> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/offboarding/checklists`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({
          organization_id: organizationId,
          ...data
        })
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to create offboarding checklist')
      }

      const result = await response.json()
      return result.data as OffboardingChecklist
    } catch (error) {
      console.error('Error in createOffboardingChecklist:', error)
      throw error
    }
  }

  /**
   * Set offboarding checklist as default
   */
  async setDefaultOffboardingChecklist(organizationId: string, checklistId: string): Promise<void> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/offboarding/checklists/${checklistId}/default`, {
        method: 'PATCH',
        headers: this.getHeaders(),
        body: JSON.stringify({ organizationId })
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to update default checklist')
      }
    } catch (error) {
      console.error('Error in setDefaultOffboardingChecklist:', error)
      throw error
    }
  }

  /**
   * Update offboarding checklist
   */
  async updateOffboardingChecklist(
    checklistId: string,
    data: {
      name?: string
      is_default?: boolean
      items?: ChecklistItem[]
    }
  ): Promise<OffboardingChecklist> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/offboarding/checklists/${checklistId}`, {
        method: 'PUT',
        headers: this.getHeaders(),
        body: JSON.stringify(data)
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to update offboarding checklist')
      }

      const result = await response.json()
      return result.data as OffboardingChecklist
    } catch (error) {
      console.error('Error in updateOffboardingChecklist:', error)
      throw error
    }
  }

  /**
   * Delete offboarding checklist
   */
  async deleteOffboardingChecklist(checklistId: string): Promise<void> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/offboarding/checklists/${checklistId}`, {
        method: 'DELETE',
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to delete offboarding checklist')
      }
    } catch (error) {
      console.error('Error in deleteOffboardingChecklist:', error)
      throw error
    }
  }

  /**
   * Start offboarding for employee
   */
  async startOffboarding(
    userId: string,
    checklistTemplateId: string,
    exitDate: string,
    exitReason: string,
    assignedHrId: string
  ): Promise<EmployeeOffboarding> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/offboarding/create`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({
          user_id: userId,
          checklist_template_id: checklistTemplateId,
          exit_date: exitDate,
          exit_reason: exitReason,
          assigned_hr_id: assignedHrId
        })
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to start offboarding')
      }

      const result = await response.json()
      return result.data as EmployeeOffboarding
    } catch (error) {
      console.error('Error in startOffboarding:', error)
      throw error
    }
  }

  /**
   * Update offboarding progress
   */
  async updateOffboardingProgress(
    offboardingId: string,
    itemId: string,
    completed: boolean
  ): Promise<EmployeeOffboarding> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/offboarding/complete-item`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({
          offboarding_id: offboardingId,
          item_id: itemId,
          completed
        })
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to update offboarding progress')
      }

      const result = await response.json()
      return result.data as EmployeeOffboarding
    } catch (error) {
      console.error('Error in updateOffboardingProgress:', error)
      throw error
    }
  }

  /**
   * Complete offboarding
   */
  async completeOffboarding(offboardingId: string): Promise<EmployeeOffboarding> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/offboarding/finalize`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({ offboarding_id: offboardingId })
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to complete offboarding')
      }

      const result = await response.json()
      return result.data as EmployeeOffboarding
    } catch (error) {
      console.error('Error in completeOffboarding:', error)
      throw error
    }
  }

  /**
   * Get employee offboarding
   */
  async getEmployeeOffboarding(userId: string): Promise<EmployeeOffboarding | null> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/offboarding/list?user_id=${userId}`, {
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to fetch employee offboarding')
      }

      const result = await response.json()
      const list = result.data as EmployeeOffboarding[]
      const active = list.find(o => ['pending', 'in_progress'].includes(o.status))
      return active || null
    } catch (error) {
      console.error('Error in getEmployeeOffboarding:', error)
      throw error
    }
  }
}

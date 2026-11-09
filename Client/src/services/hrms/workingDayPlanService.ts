import { API_BASE_URL, getAuthHeaders } from '@core/http/api'
import type { CrmUserProfile } from '@shared/types/user'
import type {
  WorkingDayPlan,
  CreateWorkingDayPlanData,
  UpdateWorkingDayPlanData,
  WeekDay
} from '../../types/hrms'

/** Short day labels indexed by WeekDay (0–6) */
export const DAY_LABELS: Record<WeekDay, string> = {
  0: 'Sun',
  1: 'Mon',
  2: 'Tue',
  3: 'Wed',
  4: 'Thu',
  5: 'Fri',
  6: 'Sat'
}

export const ALL_WEEK_DAYS: WeekDay[] = [0, 1, 2, 3, 4, 5, 6]

export class WorkingDayPlanService {
  constructor(private user: CrmUserProfile) {}

  // ── Permission ──────────────────────────────────────────────

  private canManagePlans(): boolean {
    return (
      this.user.role === 'administrator' ||
      this.user.role === 'organization' ||
      this.user.role === 'hr'
    )
  }

  private getHeaders() {
    return {
      ...getAuthHeaders(),
      'Content-Type': 'application/json'
    }
  }

  // ── CRUD ────────────────────────────────────────────────────

  async getPlans(organizationId: string): Promise<WorkingDayPlan[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/working-day-plans/${organizationId}`, {
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to fetch plans')
      }

      const result = await response.json()
      return (result.data as WorkingDayPlan[]) || []
    } catch (error) {
      console.error('Error in getPlans:', error)
      throw error
    }
  }

  async getPlanById(planId: string): Promise<WorkingDayPlan | null> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/working-day-plans/plan/${planId}`, {
        headers: this.getHeaders()
      })

      if (response.status === 404) return null

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to fetch plan')
      }

      const result = await response.json()
      return result.data as WorkingDayPlan
    } catch (error) {
      console.error('Error in getPlanById:', error)
      throw error
    }
  }

  async createPlan(
    organizationId: string,
    data: CreateWorkingDayPlanData
  ): Promise<WorkingDayPlan> {
    if (!this.canManagePlans()) {
      throw new Error('You do not have permission to create working day plans')
    }

    try {
      const response = await fetch(`${API_BASE_URL}/api/working-day-plans`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({
          organization_id: organizationId,
          ...data,
          created_by: this.user.id
        })
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to create plan')
      }

      const result = await response.json()
      return result.data as WorkingDayPlan
    } catch (error) {
      console.error('Error in createPlan:', error)
      throw error
    }
  }

  async updatePlan(
    planId: string,
    data: UpdateWorkingDayPlanData
  ): Promise<WorkingDayPlan> {
    if (!this.canManagePlans()) {
      throw new Error('You do not have permission to update working day plans')
    }

    try {
      const response = await fetch(`${API_BASE_URL}/api/working-day-plans/${planId}`, {
        method: 'PUT',
        headers: this.getHeaders(),
        body: JSON.stringify(data)
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to update plan')
      }

      const result = await response.json()
      return result.data as WorkingDayPlan
    } catch (error) {
      console.error('Error in updatePlan:', error)
      throw error
    }
  }

  async deletePlan(planId: string): Promise<void> {
    if (!this.canManagePlans()) {
      throw new Error('You do not have permission to delete working day plans')
    }

    try {
      const response = await fetch(`${API_BASE_URL}/api/working-day-plans/${planId}`, {
        method: 'DELETE',
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to delete plan')
      }
    } catch (error) {
      console.error('Error in deletePlan:', error)
      throw error
    }
  }

  // ── Assignment ──────────────────────────────────────────────

  async assignPlanToEmployee(
    employeeId: string,
    planId: string | null
  ): Promise<void> {
    if (!this.canManagePlans()) {
      throw new Error('You do not have permission to assign working day plans')
    }

    try {
      const response = await fetch(`${API_BASE_URL}/api/working-day-plans/assign`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({
          employeeId,
          planId
        })
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to assign plan')
      }
    } catch (error) {
      console.error('Error in assignPlanToEmployee:', error)
      throw error
    }
  }

  /** Count how many employees are assigned a given plan */
  async getEmployeeCountByPlan(planId: string): Promise<number> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/working-day-plans/count/${planId}`, {
        headers: this.getHeaders()
      })

      if (!response.ok) return 0

      const result = await response.json()
      return result.count ?? 0
    } catch (error) {
      console.error('Error in getEmployeeCountByPlan:', error)
      return 0
    }
  }

  // ── Static helpers ──────────────────────────────────────────

  /**
   * Check if a given date falls on a working day in the plan.
   * If no plan is provided, all days are working days.
   */
  static isWorkingDay(plan: WorkingDayPlan | null, date: Date): boolean {
    if (!plan) return true // No plan → all days are working days
    const dayOfWeek = date.getDay() as WeekDay
    return plan.working_days.includes(dayOfWeek)
  }

  /**
   * Count working days in a date range (inclusive).
   * If no plan is provided, all days count.
   */
  static getWorkingDaysInRange(
    plan: WorkingDayPlan | null,
    startDate: Date,
    endDate: Date
  ): number {
    if (!plan) {
      // All days count
      const timeDiff = endDate.getTime() - startDate.getTime()
      return Math.ceil(timeDiff / (1000 * 60 * 60 * 24)) + 1
    }

    let count = 0
    const current = new Date(startDate)
    current.setHours(0, 0, 0, 0)
    const end = new Date(endDate)
    end.setHours(0, 0, 0, 0)

    while (current <= end) {
      if (plan.working_days.includes(current.getDay() as WeekDay)) {
        count++
      }
      current.setDate(current.getDate() + 1)
    }
    return count
  }

  /**
   * Get the holiday (non-working) days from a plan.
   */
  static getHolidayDays(plan: WorkingDayPlan): WeekDay[] {
    return ALL_WEEK_DAYS.filter(d => !plan.working_days.includes(d))
  }
}

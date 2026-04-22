import { supabase } from '../../supabase/lib/supabase'
import type { CrmUserProfile } from '../types/user'
import type {
  WorkingDayPlan,
  CreateWorkingDayPlanData,
  UpdateWorkingDayPlanData,
  WeekDay
} from '../types/hrms'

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

  // ── CRUD ────────────────────────────────────────────────────

  async getPlans(organizationId: string): Promise<WorkingDayPlan[]> {
    try {
      const { data, error } = await supabase
        .from('working_day_plans')
        .select('*')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false })

      if (error) {
        console.error('Error fetching working day plans:', error)
        throw new Error(`Failed to fetch plans: ${error.message}`)
      }

      return (data as WorkingDayPlan[]) || []
    } catch (error) {
      console.error('Error in getPlans:', error)
      throw error
    }
  }

  async getPlanById(planId: string): Promise<WorkingDayPlan | null> {
    try {
      const { data, error } = await supabase
        .from('working_day_plans')
        .select('*')
        .eq('id', planId)
        .single()

      if (error) {
        if (error.code === 'PGRST116') return null
        console.error('Error fetching plan:', error)
        throw new Error(`Failed to fetch plan: ${error.message}`)
      }

      return data as WorkingDayPlan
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
      const { data: created, error } = await supabase
        .from('working_day_plans')
        .insert({
          organization_id: organizationId,
          plan_name: data.plan_name,
          working_days: data.working_days,
          created_by: this.user.id
        })
        .select()
        .single()

      if (error) {
        console.error('Error creating plan:', error)
        throw new Error(`Failed to create plan: ${error.message}`)
      }

      return created as WorkingDayPlan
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
      const updatePayload: Record<string, string | number[] | number> = {}
      if (data.plan_name !== undefined) updatePayload.plan_name = data.plan_name
      if (data.working_days !== undefined) updatePayload.working_days = data.working_days
      updatePayload.updated_at = new Date().toISOString()

      const { data: updated, error } = await supabase
        .from('working_day_plans')
        .update(updatePayload)
        .eq('id', planId)
        .select()
        .single()

      if (error) {
        console.error('Error updating plan:', error)
        throw new Error(`Failed to update plan: ${error.message}`)
      }

      return updated as WorkingDayPlan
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
      // Unassign this plan from all employees first
      const { error: unassignError } = await supabase
        .from('users')
        .update({ working_day_plan_id: null })
        .eq('working_day_plan_id', planId)

      if (unassignError) {
        console.error('Error unassigning plan from employees:', unassignError)
      }

      const { error } = await supabase
        .from('working_day_plans')
        .delete()
        .eq('id', planId)

      if (error) {
        console.error('Error deleting plan:', error)
        throw new Error(`Failed to delete plan: ${error.message}`)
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
      const { error } = await supabase
        .from('users')
        .update({ working_day_plan_id: planId, updated_at: new Date().toISOString() })
        .eq('id', employeeId)

      if (error) {
        console.error('Error assigning plan:', error)
        throw new Error(`Failed to assign plan: ${error.message}`)
      }
    } catch (error) {
      console.error('Error in assignPlanToEmployee:', error)
      throw error
    }
  }

  /** Count how many employees are assigned a given plan */
  async getEmployeeCountByPlan(planId: string): Promise<number> {
    try {
      const { count, error } = await supabase
        .from('users')
        .select('id', { count: 'exact', head: true })
        .eq('working_day_plan_id', planId)

      if (error) {
        console.error('Error counting plan employees:', error)
        return 0
      }

      return count ?? 0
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

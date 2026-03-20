/**
 * Auto-initialize leave balances for new employees
 * This utility should be called when an employee is created or when onboarding is completed
 */

import { LeaveBalanceService } from '../services/leaveBalanceService'
import type { CrmUserProfile } from '../types/user'

/**
 * Initialize leave balances for a new employee
 * This should be called automatically when:
 * 1. A new employee is created (role: 'agent')
 * 2. Employee onboarding is completed
 * 3. Leave types are added to organization
 */
export async function autoInitializeLeaveBalances(
  user: CrmUserProfile | null,
  userId: string,
  organizationId: string
): Promise<void> {
  if (!user) {
    console.error('No user profile found for leave balance initialization')
    return
  }

  try {
    const balanceService = new LeaveBalanceService(user)
    const response = await balanceService.initializeLeaveBalanceForEmployee(userId, organizationId)

    if (response.success) {
      console.log(`Leave balances initialized for employee ${userId}:`, response.message)
    } else {
      console.warn(`Failed to initialize leave balances for employee ${userId}:`, response.message)
      // Don't throw - initialization failures should not block the main flow
    }
  } catch (error) {
    console.error('Error auto-initializing leave balances:', error)
    // Don't throw - initialization failures should not block the main flow
  }
}


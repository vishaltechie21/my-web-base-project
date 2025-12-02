import type { LeaveBalance } from '../types/hrms'

export interface LeaveBalanceMetrics {
  allocated: number
  used: number
  carriedForward: number
  available: number
  utilizationPercent: number
}

/**
 * Returns normalized metrics for a leave balance entry.
 * Falls back to the leave type definition when numeric fields have not yet been initialized.
 */
export function getLeaveBalanceMetrics(balance: LeaveBalance): LeaveBalanceMetrics {
  const recordedAllocation = Math.max(balance.allocated_days ?? 0, 0)
  const fallbackAllocation = balance.leave_type?.max_days_per_year ?? 0
  const effectiveAllocation = recordedAllocation > 0 ? recordedAllocation : fallbackAllocation

  const used = Math.max(balance.used_days ?? 0, 0)
  const carriedForward = Math.max(balance.carried_forward_days ?? 0, 0)
  const available = Math.max(effectiveAllocation + carriedForward - used, 0)
  const utilizationPercent = effectiveAllocation > 0 ? (used / effectiveAllocation) * 100 : 0

  return {
    allocated: effectiveAllocation,
    used,
    carriedForward,
    available,
    utilizationPercent
  }
}


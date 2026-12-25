import { formatMoney, formatDate, todayInputValue } from '@shared/utils/formatters';
export { formatMoney, formatDate, todayInputValue };
import { differenceInCalendarDays, isValid, parseISO, startOfDay } from 'date-fns';
import type { HmsPrescriptionStatus } from '@hospital/types';

/** Rupees with exactly two decimals and Indian digit grouping. */

/** ISO date or timestamp -> display string. Returns an em dash for empty/bad input. */

/** Today as `yyyy-MM-dd`, for <input type="date"> defaults. */

/**
 * Whole days a follow-up is past due. Negative means it is still ahead,
 * null means the prescription carries no follow-up date at all.
 */
export function daysOverdue(followUpDate: string | null | undefined): number | null {
  if (!followUpDate) return null;
  const parsed = parseISO(followUpDate);
  if (!isValid(parsed)) return null;
  return differenceInCalendarDays(startOfDay(new Date()), startOfDay(parsed));
}

export const PRESCRIPTION_STATUSES: HmsPrescriptionStatus[] = [
  'draft',
  'active',
  'completed',
  'cancelled',
];

export const PRESCRIPTION_STATUS_LABELS: Record<HmsPrescriptionStatus, string> = {
  draft: 'Draft',
  active: 'Active',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

/** Maps a prescription status onto a StatusBadge variant the kit already styles. */
export function statusBadgeVariant(status: HmsPrescriptionStatus): string {
  switch (status) {
    case 'active':
      return 'in_progress';
    case 'completed':
      return 'completed';
    case 'cancelled':
      return 'cancelled';
    case 'draft':
    default:
      return 'pending';
  }
}

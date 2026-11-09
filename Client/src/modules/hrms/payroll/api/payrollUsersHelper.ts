import { supabase } from '@core/supabase/client';
import { filterHrmsRosterEmployees } from '@shared/utils/hrmsTeamOnly';

export interface PayrollUserBasic {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  employee_id?: string | null;
  department?: string | null;
  designation?: string | null;
  date_of_joining?: string | null;
  date_of_exit?: string | null;
  working_day_plan_id?: string | null;
  state?: string | null;
  pan_number?: string | null;
  bank_account_number?: string | null;
  bank_ifsc?: string | null;
  bank_name?: string | null;
  uan_number?: string | null;
  esi_number?: string | null;
  hrms_team_only?: boolean | null;
}

export const PAYROLL_USER_SELECT =
  'id, name, email, role, status, employee_id, department, designation, date_of_joining, date_of_exit, working_day_plan_id, state, pan_number, bank_account_number, bank_ifsc, bank_name, uan_number, esi_number, hrms_team_only';

/**
 * Batch-fetches user details by IDs to avoid PostgREST multi-FK embed ambiguity (PGRST201).
 */
export async function fetchPayrollUsersMap(
  userIds: string[]
): Promise<Map<string, PayrollUserBasic>> {
  const map = new Map<string, PayrollUserBasic>();
  const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
  if (uniqueIds.length === 0) return map;

  const { data, error } = await supabase
    .from('users')
    .select(PAYROLL_USER_SELECT)
    .in('id', uniqueIds);

  if (error) {
    console.warn('Error fetching payroll users map:', error.message);
    return map;
  }

  for (const row of (data || []) as unknown as PayrollUserBasic[]) {
    map.set(row.id, row);
  }
  return map;
}

/**
 * Fetches active HRMS roster employees for an organization (excludes admins, org owners, and team-only users).
 */
export async function fetchHrmsRosterEmployees(
  organizationId: string
): Promise<PayrollUserBasic[]> {
  if (!organizationId) return [];

  const { data, error } = await supabase
    .from('users')
    .select(PAYROLL_USER_SELECT)
    .eq('organization_id', organizationId)
    .eq('status', 'active')
    .order('name', { ascending: true });

  if (error) {
    throw new Error(error.message || 'Failed to load organization employees');
  }

  const nonAdmin = ((data || []) as unknown as PayrollUserBasic[]).filter(
    (u) => u.role !== 'administrator' && u.role !== 'organization'
  );
  return filterHrmsRosterEmployees(nonAdmin);
}

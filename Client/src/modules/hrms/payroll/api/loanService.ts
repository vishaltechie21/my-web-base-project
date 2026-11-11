import { supabase } from '@core/supabase/client';
import type { EmployeeLoan, EmployeeLoanRepayment } from '../types';
import { EmployeeLoanInputSchema } from '../engine/validation';
import { fetchPayrollUsersMap } from './payrollUsersHelper';

function normalizeRepayments(raw: unknown, loanId: string): EmployeeLoanRepayment[] {
  if (!Array.isArray(raw)) return [];
  return (raw as EmployeeLoanRepayment[])
    .map((r, idx) => ({
      ...r,
      id: r.id || `${loanId}:rep:${idx}`,
      loan_id: r.loan_id || loanId,
      amount: Number(r.amount || 0),
    }))
    .sort((a, b) => {
      const dateDiff = String(b.repayment_date || '').localeCompare(String(a.repayment_date || ''));
      if (dateDiff !== 0) return dateDiff;
      return String(b.created_at || '').localeCompare(String(a.created_at || ''));
    });
}

export class LoanService {
  /**
   * Fetch salary advances / loans for organization (optionally filtered by employee).
   */
  static async getLoans(organizationId: string, employeeId?: string): Promise<EmployeeLoan[]> {
    if (!organizationId) return [];

    let query = supabase
      .from('employee_loans')
      .select('*')
      .eq('organization_id', organizationId);

    if (employeeId) {
      query = query.eq('employee_id', employeeId);
    }

    const { data, error } = await query.order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching employee loans:', error);
      throw new Error(error.message || 'Failed to fetch advances/loans');
    }

    const rows = (data || []) as EmployeeLoan[];
    const userMap = await fetchPayrollUsersMap(rows.map((r) => r.employee_id));

    return rows.map((r) => ({
      ...r,
      principal: Number(r.principal || 0),
      emi: Number(r.emi || 0),
      outstanding: Number(r.outstanding || 0),
      repayments: normalizeRepayments(r.repayments, r.id),
      employee: userMap.get(r.employee_id),
    }));
  }

  /**
   * Create a new employee advance / loan record.
   */
  static async createLoan(
    organizationId: string,
    loan: Partial<EmployeeLoan>
  ): Promise<EmployeeLoan> {
    const validated = EmployeeLoanInputSchema.parse({
      ...loan,
      organization_id: organizationId,
      principal: Number(loan.principal || 0),
      emi: Number(loan.emi || 0),
      outstanding: Number(
        loan.outstanding !== undefined ? loan.outstanding : loan.principal || 0
      ),
    });

    const { data, error } = await supabase
      .from('employee_loans')
      .insert([
        {
          organization_id: validated.organization_id,
          employee_id: validated.employee_id,
          principal: validated.principal,
          emi: validated.emi,
          start_month: validated.start_month,
          start_year: validated.start_year,
          outstanding: validated.outstanding,
          reason: validated.reason || null,
          status: 'active',
          repayments: [],
        },
      ])
      .select('*')
      .single();

    if (error) throw new Error(error.message || 'Failed to create loan/advance');

    const created = data as EmployeeLoan;
    const userMap = await fetchPayrollUsersMap([created.employee_id]);
    return {
      ...created,
      principal: Number(created.principal || 0),
      emi: Number(created.emi || 0),
      outstanding: Number(created.outstanding || 0),
      repayments: [],
      employee: userMap.get(created.employee_id),
    };
  }

  /**
   * Update loan status (active, paused, closed) or EMI / balance.
   */
  static async updateLoan(
    organizationId: string,
    loanId: string,
    updates: Partial<EmployeeLoan>
  ): Promise<void> {
    const { employee: _ignoreEmp, repayments: _ignoreRepayments, ...cleanUpdates } = updates;
    const { error } = await supabase
      .from('employee_loans')
      .update({
        ...cleanUpdates,
        updated_at: new Date().toISOString(),
      })
      .eq('id', loanId)
      .eq('organization_id', organizationId);

    if (error) throw new Error(error.message || 'Failed to update loan/advance');
  }

  /**
   * Fetch repayment ledger history stored inside employee_loans.repayments.
   */
  static async getRepayments(loanId: string): Promise<EmployeeLoanRepayment[]> {
    if (!loanId) return [];

    const { data, error } = await supabase
      .from('employee_loans')
      .select('id, repayments')
      .eq('id', loanId)
      .maybeSingle();

    if (error) {
      console.error('Error fetching loan repayments:', error);
      throw new Error(error.message || 'Failed to fetch repayment history');
    }

    return normalizeRepayments(data?.repayments, loanId);
  }
}

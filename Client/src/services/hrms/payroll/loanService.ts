import { supabase } from '@core/supabase/client';
import type { EmployeeLoan, EmployeeLoanRepayment } from '../../../types/payroll';
import { EmployeeLoanInputSchema } from '../../../lib/payroll/validation';

export class LoanService {
  /**
   * Fetch loans for organization (or filtered by employee)
   */
  static async getLoans(organizationId: string, employeeId?: string): Promise<EmployeeLoan[]> {
    if (!organizationId) return [];

    let query = supabase
      .from('employee_loans')
      .select('*, employee:users(id, name, email, employee_id, department, designation)')
      .eq('organization_id', organizationId);

    if (employeeId) {
      query = query.eq('employee_id', employeeId);
    }

    const { data, error } = await query.order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching employee loans:', error);
      throw new Error(error.message || 'Failed to fetch loans');
    }

    return (data || []) as EmployeeLoan[];
  }

  /**
   * Create an employee loan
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
      outstanding: Number(loan.outstanding !== undefined ? loan.outstanding : loan.principal || 0),
    });

    const { data, error } = await supabase
      .from('employee_loans')
      .insert([{
        organization_id: validated.organization_id,
        employee_id: validated.employee_id,
        principal: validated.principal,
        emi: validated.emi,
        start_month: validated.start_month,
        start_year: validated.start_year,
        outstanding: validated.outstanding,
        reason: validated.reason || null,
        status: 'active',
      }])
      .select('*, employee:users(id, name, email, employee_id, department, designation)')
      .single();

    if (error) throw new Error(error.message || 'Failed to create loan');
    return data as EmployeeLoan;
  }

  /**
   * Update loan status or balance
   */
  static async updateLoan(
    organizationId: string,
    loanId: string,
    updates: Partial<EmployeeLoan>
  ): Promise<void> {
    const { error } = await supabase
      .from('employee_loans')
      .update({
        ...updates,
        updated_at: new Date().toISOString(),
      })
      .eq('id', loanId)
      .eq('organization_id', organizationId);

    if (error) throw new Error(error.message || 'Failed to update loan');
  }
}

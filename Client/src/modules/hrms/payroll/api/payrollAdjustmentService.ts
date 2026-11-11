import { supabase } from '@core/supabase/client';
import type { PayrollAdjustment } from '../types';
import { PayrollAdjustmentInputSchema } from '../engine/validation';
import { fetchPayrollUsersMap } from './payrollUsersHelper';

export class PayrollAdjustmentService {
  /**
   * Fetch adjustments for a specific month and year with joined employee metadata.
   */
  static async getAdjustments(
    organizationId: string,
    month: number,
    year: number,
    employeeId?: string
  ): Promise<PayrollAdjustment[]> {
    if (!organizationId) return [];

    let query = supabase
      .from('payroll_adjustments')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('month', month)
      .eq('year', year);

    if (employeeId) {
      query = query.eq('employee_id', employeeId);
    }

    const { data, error } = await query.order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching adjustments:', error);
      throw new Error(error.message || 'Failed to fetch adjustments');
    }

    const rows = (data || []) as PayrollAdjustment[];
    const userMap = await fetchPayrollUsersMap(rows.map((r) => r.employee_id));

    return rows.map((r) => ({
      ...r,
      amount: Number(r.amount || 0),
      employee: userMap.get(r.employee_id),
    }));
  }

  /**
   * Create an adjustment (arrear, bonus, reimbursement, or one-time deduction).
   */
  static async createAdjustment(
    organizationId: string,
    adjustment: Partial<PayrollAdjustment>
  ): Promise<PayrollAdjustment> {
    const validated = PayrollAdjustmentInputSchema.parse({
      ...adjustment,
      organization_id: organizationId,
      amount: Number(adjustment.amount || 0),
    });

    const { data, error } = await supabase
      .from('payroll_adjustments')
      .insert([
        {
          organization_id: validated.organization_id,
          employee_id: validated.employee_id,
          month: validated.month,
          year: validated.year,
          component_id: validated.component_id || null,
          label: validated.label,
          type: validated.type,
          amount: validated.amount,
          reason: validated.reason,
          status: 'pending',
          created_by: adjustment.created_by || null,
        },
      ])
      .select('*')
      .single();

    if (error) throw new Error(error.message || 'Failed to create adjustment');

    const created = data as PayrollAdjustment;
    const userMap = await fetchPayrollUsersMap([created.employee_id]);
    return {
      ...created,
      amount: Number(created.amount || 0),
      employee: userMap.get(created.employee_id),
    };
  }

  /**
   * Delete a pending adjustment.
   */
  static async deleteAdjustment(organizationId: string, adjustmentId: string): Promise<void> {
    const { data: existing } = await supabase
      .from('payroll_adjustments')
      .select('status')
      .eq('id', adjustmentId)
      .eq('organization_id', organizationId)
      .maybeSingle();

    if (existing?.status === 'applied') {
      throw new Error('Cannot delete an adjustment that has already been applied to a locked payroll run.');
    }

    const { error } = await supabase
      .from('payroll_adjustments')
      .delete()
      .eq('id', adjustmentId)
      .eq('organization_id', organizationId);

    if (error) throw new Error(error.message || 'Failed to delete adjustment');
  }
}

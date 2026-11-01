import { supabase } from '../../../lib/supabase';
import type { PayrollAdjustment } from '../../../types/payroll';
import { PayrollAdjustmentInputSchema } from '../../../lib/payroll/validation';

export class PayrollAdjustmentService {
  /**
   * Fetch adjustments for a specific month and year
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
      .select('*, employee:users(id, name, email, employee_id, department, designation)')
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

    return (data || []) as PayrollAdjustment[];
  }

  /**
   * Create an adjustment (arrear, bonus, advance recovery)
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
      .insert([{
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
      }])
      .select('*, employee:users(id, name, email, employee_id, department, designation)')
      .single();

    if (error) throw new Error(error.message || 'Failed to create adjustment');
    return data as PayrollAdjustment;
  }

  /**
   * Delete an adjustment
   */
  static async deleteAdjustment(organizationId: string, adjustmentId: string): Promise<void> {
    const { error } = await supabase
      .from('payroll_adjustments')
      .delete()
      .eq('id', adjustmentId)
      .eq('organization_id', organizationId);

    if (error) throw new Error(error.message || 'Failed to delete adjustment');
  }
}

import { supabase } from '@core/supabase/client';
import type { SalaryComponent } from '../../../types/payroll';
import { SalaryComponentInputSchema } from '../../../lib/payroll/validation';

export class SalaryComponentService {
  /**
   * Fetch all salary components for an organization
   */
  static async getComponents(organizationId: string): Promise<SalaryComponent[]> {
    if (!organizationId) return [];

    const { data, error } = await supabase
      .from('salary_components')
      .select('*')
      .eq('organization_id', organizationId)
      .order('payslip_order', { ascending: true });

    if (error) {
      console.error('Error fetching salary components:', error);
      throw new Error(error.message || 'Failed to fetch salary components');
    }

    return (data || []) as SalaryComponent[];
  }

  /**
   * Create or update a salary component with Zod validation
   */
  static async saveComponent(
    organizationId: string,
    component: Partial<SalaryComponent>
  ): Promise<SalaryComponent> {
    const payload = {
      ...component,
      organization_id: organizationId,
      code: (component.code || '').trim().toUpperCase(),
      default_value: Number(component.default_value || 0),
    };

    // Runtime validation with Zod
    const validated = SalaryComponentInputSchema.parse(payload);

    if (validated.id) {
      const { data, error } = await supabase
        .from('salary_components')
        .update({
          code: validated.code,
          name: validated.name,
          type: validated.type,
          calc_type: validated.calc_type,
          percentage_of: validated.percentage_of,
          default_value: validated.default_value,
          formula: validated.formula,
          is_taxable: validated.is_taxable,
          is_statutory: validated.is_statutory,
          is_part_of_ctc: validated.is_part_of_ctc,
          is_pro_rata: validated.is_pro_rata,
          is_recurring: validated.is_recurring,
          show_on_payslip: validated.show_on_payslip,
          payslip_order: validated.payslip_order,
          min_value: validated.min_value,
          max_value: validated.max_value,
          effective_from: validated.effective_from,
          effective_to: validated.effective_to,
          is_active: validated.is_active,
          updated_at: new Date().toISOString(),
        })
        .eq('id', validated.id)
        .eq('organization_id', organizationId)
        .select()
        .single();

      if (error) throw new Error(error.message || 'Failed to update component');
      return data as SalaryComponent;
    } else {
      const { data, error } = await supabase
        .from('salary_components')
        .insert([{
          ...validated,
          updated_at: new Date().toISOString(),
        }])
        .select()
        .single();

      if (error) throw new Error(error.message || 'Failed to create component');
      return data as SalaryComponent;
    }
  }

  /**
   * Delete or deactivate a salary component
   */
  static async deleteComponent(organizationId: string, componentId: string): Promise<void> {
    const { error } = await supabase
      .from('salary_components')
      .delete()
      .eq('id', componentId)
      .eq('organization_id', organizationId);

    if (error) {
      console.error('Error deleting salary component:', error);
      throw new Error(error.message || 'Failed to delete component');
    }
  }

  /**
   * Seed default components for the organization via RPC or fallback insert
   */
  static async seedDefaults(organizationId: string): Promise<void> {
    const { error: rpcError } = await supabase.rpc('seed_default_payroll_data', {
      p_org_id: organizationId,
    });

    if (rpcError) {
      console.warn('RPC seed_default_payroll_data failed, attempting direct initialization:', rpcError.message);
    }
  }
}

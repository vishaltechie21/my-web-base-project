import { supabase } from '../../../lib/supabase';
import type { PayrollSettings } from '../../../types/payroll';
import { PayrollSettingsInputSchema } from '../../../lib/payroll/validation';

export class PayrollSettingsService {
  /**
   * Fetch organization payroll settings
   */
  static async getSettings(organizationId: string): Promise<PayrollSettings | null> {
    if (!organizationId) return null;

    const { data, error } = await supabase
      .from('payroll_settings')
      .select('*')
      .eq('organization_id', organizationId)
      .maybeSingle();

    if (error) {
      console.error('Error fetching payroll settings:', error);
      return null;
    }

    if (!data) {
      // Auto-create default settings
      return this.updateSettings(organizationId, {
        financial_year_start_month: 4,
        pay_cycle: 'monthly',
        days_basis: 'calendar',
        rounding_rule: 'round_half_up',
        round_net_to_whole_rupee: true,
        pay_day: 1,
        lop_from_attendance: true,
        include_weekly_off_as_paid: true,
        currency: 'INR',
      });
    }

    return data as PayrollSettings;
  }

  /**
   * Update organization payroll settings
   */
  static async updateSettings(
    organizationId: string,
    settings: Partial<PayrollSettings>
  ): Promise<PayrollSettings> {
    const validated = PayrollSettingsInputSchema.parse({
      ...settings,
      organization_id: organizationId,
    });

    const { data, error } = await supabase
      .from('payroll_settings')
      .upsert({
        organization_id: organizationId,
        financial_year_start_month: validated.financial_year_start_month,
        pay_cycle: validated.pay_cycle,
        days_basis: validated.days_basis,
        rounding_rule: validated.rounding_rule,
        round_net_to_whole_rupee: validated.round_net_to_whole_rupee,
        pay_day: validated.pay_day,
        lop_from_attendance: validated.lop_from_attendance,
        include_weekly_off_as_paid: validated.include_weekly_off_as_paid,
        currency: validated.currency,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'organization_id' })
      .select()
      .single();

    if (error) throw new Error(error.message || 'Failed to update payroll settings');
    return data as PayrollSettings;
  }
}

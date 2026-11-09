import { supabase } from '@core/supabase/client';
import type { PayrollSettings } from '../types';
import { PayrollSettingsInputSchema } from '../engine/validation';

export class PayrollSettingsService {
  /**
   * Fetch organization payroll settings (auto-creating defaults on first visit).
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
   * Update organization payroll settings with Zod validation + audit trail.
   */
  static async updateSettings(
    organizationId: string,
    settings: Partial<PayrollSettings>,
    userId?: string | null
  ): Promise<PayrollSettings> {
    const validated = PayrollSettingsInputSchema.parse({
      ...settings,
      organization_id: organizationId,
    });

    const { data, error } = await supabase
      .from('payroll_settings')
      .upsert(
        {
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
        },
        { onConflict: 'organization_id' }
      )
      .select()
      .single();

    if (error) throw new Error(error.message || 'Failed to update payroll settings');

    if (userId && data?.id) {
      await supabase.from('payroll_audit_log').insert([
        {
          organization_id: organizationId,
          entity: 'payroll_settings',
          entity_id: data.id,
          action: 'SETTINGS_UPDATED',
          new_value: validated as unknown as Record<string, unknown>,
          user_id: userId,
        },
      ]);
    }

    return data as PayrollSettings;
  }
}

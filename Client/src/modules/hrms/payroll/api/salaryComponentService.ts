import { supabase } from '@core/supabase/client';
import type { SalaryComponent } from '../types';
import { SalaryComponentInputSchema } from '../engine/validation';
import { PayrollSettingsService } from './payrollSettingsService';
import { StatutoryConfigService } from './statutoryConfigService';

const DEFAULT_INDIAN_COMPONENTS: Array<Partial<SalaryComponent>> = [
  {
    code: 'BASIC',
    name: 'Basic Salary',
    type: 'income',
    calc_type: 'percentage',
    percentage_of: 'CTC',
    default_value: 40,
    formula: null,
    is_taxable: true,
    is_statutory: true,
    is_part_of_ctc: true,
    is_pro_rata: true,
    show_on_payslip: true,
    payslip_order: 10,
    is_active: true,
  },
  {
    code: 'HRA',
    name: 'House Rent Allowance',
    type: 'income',
    calc_type: 'percentage',
    percentage_of: 'BASIC',
    default_value: 50,
    formula: null,
    is_taxable: true,
    is_statutory: false,
    is_part_of_ctc: true,
    is_pro_rata: true,
    show_on_payslip: true,
    payslip_order: 20,
    is_active: true,
  },
  {
    code: 'DA',
    name: 'Dearness Allowance',
    type: 'income',
    calc_type: 'fixed',
    percentage_of: null,
    default_value: 0,
    formula: null,
    is_taxable: true,
    is_statutory: true,
    is_part_of_ctc: true,
    is_pro_rata: true,
    show_on_payslip: true,
    payslip_order: 30,
    is_active: true,
  },
  {
    code: 'CONV',
    name: 'Conveyance Allowance',
    type: 'income',
    calc_type: 'fixed',
    percentage_of: null,
    default_value: 1600,
    formula: null,
    is_taxable: true,
    is_statutory: false,
    is_part_of_ctc: true,
    is_pro_rata: true,
    show_on_payslip: true,
    payslip_order: 40,
    is_active: true,
  },
  {
    code: 'SPECIAL',
    name: 'Special Allowance',
    type: 'income',
    calc_type: 'formula',
    percentage_of: null,
    default_value: 0,
    formula: 'MAX(0, (CTC / 12) - (BASIC + HRA + DA + CONV + PF_ER + ESI_ER + GRATUITY))',
    is_taxable: true,
    is_statutory: false,
    is_part_of_ctc: true,
    is_pro_rata: true,
    show_on_payslip: true,
    payslip_order: 50,
    is_active: true,
  },
  {
    code: 'PF_EE',
    name: 'Provident Fund (Employee)',
    type: 'deduction',
    calc_type: 'formula',
    percentage_of: null,
    default_value: 0,
    formula: 'ROUND(0.12 * MIN(BASIC + DA, 15000), 2)',
    is_taxable: false,
    is_statutory: true,
    is_part_of_ctc: false,
    is_pro_rata: false,
    show_on_payslip: true,
    payslip_order: 100,
    is_active: true,
  },
  {
    code: 'ESI_EE',
    name: 'ESI (Employee)',
    type: 'deduction',
    calc_type: 'formula',
    percentage_of: null,
    default_value: 0,
    formula: 'IF(GROSS <= 21000, CEIL(0.0075 * GROSS), 0)',
    is_taxable: false,
    is_statutory: true,
    is_part_of_ctc: false,
    is_pro_rata: false,
    show_on_payslip: true,
    payslip_order: 110,
    is_active: true,
  },
  {
    code: 'PT',
    name: 'Professional Tax',
    type: 'deduction',
    calc_type: 'slab',
    percentage_of: null,
    default_value: 200,
    formula: null,
    is_taxable: false,
    is_statutory: true,
    is_part_of_ctc: false,
    is_pro_rata: false,
    show_on_payslip: true,
    payslip_order: 120,
    is_active: true,
  },
  {
    code: 'TDS',
    name: 'Income Tax (TDS)',
    type: 'deduction',
    calc_type: 'fixed',
    percentage_of: null,
    default_value: 0,
    formula: null,
    is_taxable: false,
    is_statutory: true,
    is_part_of_ctc: false,
    is_pro_rata: false,
    show_on_payslip: true,
    payslip_order: 130,
    is_active: true,
  },
  {
    code: 'LOP',
    name: 'Loss of Pay Deduction',
    type: 'deduction',
    calc_type: 'attendance_based',
    percentage_of: null,
    default_value: 0,
    formula: null,
    is_taxable: false,
    is_statutory: false,
    is_part_of_ctc: false,
    is_pro_rata: false,
    show_on_payslip: true,
    payslip_order: 140,
    is_active: true,
  },
  {
    code: 'ADVANCE',
    name: 'Advance / Loan Recovery',
    type: 'deduction',
    calc_type: 'fixed',
    percentage_of: null,
    default_value: 0,
    formula: null,
    is_taxable: false,
    is_statutory: false,
    is_part_of_ctc: false,
    is_pro_rata: false,
    show_on_payslip: true,
    payslip_order: 150,
    is_active: true,
  },
  {
    code: 'PF_ER',
    name: 'Provident Fund (Employer)',
    type: 'contribution',
    calc_type: 'formula',
    percentage_of: null,
    default_value: 0,
    formula: 'ROUND(0.12 * MIN(BASIC + DA, 15000), 2)',
    is_taxable: false,
    is_statutory: true,
    is_part_of_ctc: true,
    is_pro_rata: false,
    show_on_payslip: false,
    payslip_order: 200,
    is_active: true,
  },
  {
    code: 'ESI_ER',
    name: 'ESI (Employer)',
    type: 'contribution',
    calc_type: 'formula',
    percentage_of: null,
    default_value: 0,
    formula: 'IF(GROSS <= 21000, CEIL(0.0325 * GROSS), 0)',
    is_taxable: false,
    is_statutory: true,
    is_part_of_ctc: true,
    is_pro_rata: false,
    show_on_payslip: false,
    payslip_order: 210,
    is_active: true,
  },
  {
    code: 'EDLI',
    name: 'EDLI (Employer)',
    type: 'contribution',
    calc_type: 'formula',
    percentage_of: null,
    default_value: 0,
    formula: 'ROUND(0.005 * MIN(BASIC + DA, 15000), 2)',
    is_taxable: false,
    is_statutory: true,
    is_part_of_ctc: true,
    is_pro_rata: false,
    show_on_payslip: false,
    payslip_order: 220,
    is_active: true,
  },
  {
    code: 'EPF_ADMIN',
    name: 'EPF Admin Charges',
    type: 'contribution',
    calc_type: 'formula',
    percentage_of: null,
    default_value: 0,
    formula: 'ROUND(0.005 * MIN(BASIC + DA, 15000), 2)',
    is_taxable: false,
    is_statutory: true,
    is_part_of_ctc: true,
    is_pro_rata: false,
    show_on_payslip: false,
    payslip_order: 230,
    is_active: true,
  },
  {
    code: 'GRATUITY',
    name: 'Gratuity Accrual',
    type: 'contribution',
    calc_type: 'formula',
    percentage_of: null,
    default_value: 0,
    formula: 'ROUND(0.0481 * BASIC, 2)',
    is_taxable: false,
    is_statutory: true,
    is_part_of_ctc: true,
    is_pro_rata: false,
    show_on_payslip: false,
    payslip_order: 240,
    is_active: true,
  },
];

const STANDARD_STRUCTURE_CODE_ORDER = [
  'BASIC',
  'HRA',
  'DA',
  'CONV',
  'PF_ER',
  'ESI_ER',
  'EDLI',
  'EPF_ADMIN',
  'GRATUITY',
  'SPECIAL',
  'PF_EE',
  'ESI_EE',
  'PT',
  'TDS',
  'LOP',
  'ADVANCE',
];

export class SalaryComponentService {
  /**
   * Fetch all salary components for an organization ordered by payslip_order.
   */
  static async getComponents(organizationId: string): Promise<SalaryComponent[]> {
    if (!organizationId) return [];

    const { data, error } = await supabase
      .from('salary_components')
      .select('*')
      .eq('organization_id', organizationId)
      .order('payslip_order', { ascending: true })
      .order('name', { ascending: true });

    if (error) {
      console.error('Error fetching salary components:', error);
      throw new Error(error.message || 'Failed to fetch salary components');
    }

    return (data || []) as SalaryComponent[];
  }

  /**
   * Create or update a salary component with Zod validation.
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
    }

    const { data, error } = await supabase
      .from('salary_components')
      .insert([
        {
          ...validated,
          updated_at: new Date().toISOString(),
        },
      ])
      .select()
      .single();

    if (error) throw new Error(error.message || 'Failed to create component');
    return data as SalaryComponent;
  }

  /**
   * Delete a salary component.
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
   * Seed default components, structure, statutory config, settings, and payslip template
   * via SQL RPC `seed_default_payroll_data`, with an idempotent client-side fallback.
   */
  static async seedDefaults(organizationId: string): Promise<void> {
    if (!organizationId) return;

    const { error: rpcError } = await supabase.rpc('seed_default_payroll_data', {
      p_org_id: organizationId,
    });

    if (rpcError) {
      console.warn('RPC seed_default_payroll_data unavailable, running fallback seed:', rpcError.message);
    }

    // Ensure settings exist
    await PayrollSettingsService.getSettings(organizationId);

    // Verify & fill missing components idempotently
    const existingComponents = await this.getComponents(organizationId);
    const compByCode = new Map<string, SalaryComponent>();
    for (const c of existingComponents) {
      compByCode.set(c.code.toUpperCase(), c);
    }

    for (const def of DEFAULT_INDIAN_COMPONENTS) {
      const code = (def.code || '').toUpperCase();
      if (!compByCode.has(code)) {
        try {
          const saved = await this.saveComponent(organizationId, def);
          compByCode.set(code, saved);
        } catch (err) {
          console.warn(`Seed skip ${code}:`, err);
        }
      }
    }

    // Ensure Standard Indian CTC Structure exists
    const { data: existingStruct } = await supabase
      .from('salary_structures')
      .select('id')
      .eq('organization_id', organizationId)
      .eq('name', 'Standard Indian CTC Structure')
      .maybeSingle();

    let structureId = existingStruct?.id;
    if (!structureId) {
      const { data: createdStruct } = await supabase
        .from('salary_structures')
        .insert([
          {
            organization_id: organizationId,
            name: 'Standard Indian CTC Structure',
            description:
              'Standard Indian salary breakdown with PF, ESI, Gratuity and balancing Special Allowance.',
            is_active: true,
          },
        ])
        .select('id')
        .single();
      structureId = createdStruct?.id;
    }

    if (structureId) {
      const { data: existingLinks } = await supabase
        .from('salary_structure_components')
        .select('component_id')
        .eq('structure_id', structureId);

      const linkedIds = new Set((existingLinks || []).map((l: { component_id: string }) => l.component_id));
      const linksToInsert: Array<{ structure_id: string; component_id: string; sort_order: number }> = [];

      STANDARD_STRUCTURE_CODE_ORDER.forEach((code, idx) => {
        const comp = compByCode.get(code);
        if (comp && !linkedIds.has(comp.id)) {
          linksToInsert.push({
            structure_id: structureId!,
            component_id: comp.id,
            sort_order: idx + 1,
          });
        }
      });

      if (linksToInsert.length > 0) {
        await supabase.from('salary_structure_components').insert(linksToInsert);
      }
    }

    // Ensure statutory configs (PF, ESI, PT) exist
    const existingStat = await StatutoryConfigService.getConfigs(organizationId);
    if (!existingStat.PF) {
      await StatutoryConfigService.saveConfig(organizationId, 'PF', {
        ee_rate_percent: 12.0,
        er_rate_percent: 12.0,
        wage_ceiling: 15000,
        eps_rate_percent: 8.33,
        epf_diff_rate_percent: 3.67,
        edli_rate_percent: 0.5,
        admin_rate_percent: 0.5,
        allow_actual_wage: false,
        notice: 'Standard EPFO rates. Verify before use.',
      });
    }
    if (!existingStat.ESI) {
      await StatutoryConfigService.saveConfig(organizationId, 'ESI', {
        ee_rate_percent: 0.75,
        er_rate_percent: 3.25,
        wage_ceiling: 21000,
        round_rule: 'round_up_to_next_rupee',
        notice: 'Standard ESIC rates. Verify before use.',
      });
    }
    if (!existingStat.PT) {
      await StatutoryConfigService.saveConfig(organizationId, 'PT', {
        states: {
          Maharashtra: {
            male_slabs: [
              { min_gross: 0, max_gross: 7500, tax: 0 },
              { min_gross: 7501, max_gross: 10000, tax: 175 },
              { min_gross: 10001, max_gross: null, tax: 200, february_tax: 300 },
            ],
            female_slabs: [
              { min_gross: 0, max_gross: 25000, tax: 0 },
              { min_gross: 25001, max_gross: null, tax: 200, february_tax: 300 },
            ],
          },
          Karnataka: {
            slabs: [
              { min_gross: 0, max_gross: 14999, tax: 0 },
              { min_gross: 15000, max_gross: null, tax: 200 },
            ],
          },
          Default: {
            slabs: [
              { min_gross: 0, max_gross: 15000, tax: 0 },
              { min_gross: 15001, max_gross: null, tax: 200 },
            ],
          },
        },
        notice: 'State specific PT slabs. Verify with current government notification.',
      });
    }

    // Ensure a default payslip template exists
    const { data: existingTpl } = await supabase
      .from('payslip_templates')
      .select('id')
      .eq('organization_id', organizationId)
      .limit(1)
      .maybeSingle();

    if (!existingTpl) {
      await supabase
        .from('payslip_templates')
        .insert([
          {
            organization_id: organizationId,
            name: 'Standard Payslip Template',
            is_default: true,
          },
        ]);
    }
  }
}

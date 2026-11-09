import { supabase } from '@core/supabase/client';
import type { SalaryStructure, ComponentCalcType, SalaryStructureComponent } from '../types';
import { SalaryStructureInputSchema } from '../engine/validation';

export interface SaveStructureInput {
  id?: string;
  name: string;
  description?: string | null;
  is_active?: boolean;
  components: Array<{
    component_id: string;
    sort_order: number;
    override_calc_type?: ComponentCalcType | null;
    override_value?: number | null;
    override_formula?: string | null;
  }>;
}

export class SalaryStructureService {
  /**
   * Fetch all salary structures for an organization with bound components.
   */
  static async getStructures(organizationId: string): Promise<SalaryStructure[]> {
    if (!organizationId) return [];

    const { data, error } = await supabase
      .from('salary_structures')
      .select('*, components:salary_structure_components(*, component:salary_components(*))')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching salary structures:', error);
      throw new Error(error.message || 'Failed to fetch structures');
    }

    return ((data || []) as SalaryStructure[]).map((s) => ({
      ...s,
      components: [...(s.components || [])].sort(
        (a: SalaryStructureComponent, b: SalaryStructureComponent) =>
          (a.sort_order || 0) - (b.sort_order || 0)
      ),
    }));
  }

  /**
   * Get single structure by ID with detailed components.
   */
  static async getStructureById(
    organizationId: string,
    structureId: string
  ): Promise<SalaryStructure | null> {
    const { data, error } = await supabase
      .from('salary_structures')
      .select('*, components:salary_structure_components(*, component:salary_components(*))')
      .eq('id', structureId)
      .eq('organization_id', organizationId)
      .single();

    if (error) {
      console.error('Error fetching structure:', error);
      return null;
    }

    const structure = data as SalaryStructure;
    if (structure?.components) {
      structure.components.sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
    }

    return structure;
  }

  /**
   * Create or update salary structure and its component bindings.
   */
  static async saveStructure(
    organizationId: string,
    structure: SaveStructureInput
  ): Promise<SalaryStructure> {
    const payload = {
      ...structure,
      organization_id: organizationId,
      is_active: structure.is_active ?? true,
    };

    const validated = SalaryStructureInputSchema.parse(payload);
    let structureId = validated.id;

    if (structureId) {
      const { error: headerErr } = await supabase
        .from('salary_structures')
        .update({
          name: validated.name,
          description: validated.description,
          is_active: validated.is_active,
          updated_at: new Date().toISOString(),
        })
        .eq('id', structureId)
        .eq('organization_id', organizationId);

      if (headerErr) throw new Error(headerErr.message || 'Failed to update structure');

      const { error: delErr } = await supabase
        .from('salary_structure_components')
        .delete()
        .eq('structure_id', structureId);
      if (delErr) throw new Error(delErr.message || 'Failed to replace structure components');
    } else {
      const { data: newStruct, error: insertErr } = await supabase
        .from('salary_structures')
        .insert([
          {
            organization_id: organizationId,
            name: validated.name,
            description: validated.description,
            is_active: validated.is_active,
          },
        ])
        .select()
        .single();

      if (insertErr || !newStruct) {
        throw new Error(insertErr?.message || 'Failed to create structure');
      }
      structureId = newStruct.id;
    }

    if (structureId && validated.components.length > 0) {
      const junctionRows = validated.components.map((c) => ({
        structure_id: structureId,
        component_id: c.component_id,
        sort_order: c.sort_order,
        override_calc_type: c.override_calc_type || null,
        override_value: c.override_value !== undefined ? c.override_value : null,
        override_formula: c.override_formula || null,
      }));

      const { error: juncErr } = await supabase
        .from('salary_structure_components')
        .insert(junctionRows);

      if (juncErr) throw new Error(juncErr.message || 'Failed to save structure components');
    }

    const saved = await this.getStructureById(organizationId, structureId!);
    return saved!;
  }

  /**
   * Clone an existing salary structure.
   */
  static async cloneStructure(
    organizationId: string,
    sourceStructureId: string,
    newName: string
  ): Promise<SalaryStructure> {
    const source = await this.getStructureById(organizationId, sourceStructureId);
    if (!source) throw new Error('Source structure not found');

    const components = (source.components || []).map((sc, idx) => ({
      component_id: sc.component_id,
      sort_order: sc.sort_order ?? idx + 1,
      override_calc_type: sc.override_calc_type,
      override_value: sc.override_value,
      override_formula: sc.override_formula,
    }));

    return this.saveStructure(organizationId, {
      name: newName,
      description: source.description ? `Cloned from ${source.name}` : `Cloned template`,
      is_active: true,
      components,
    });
  }

  /**
   * Delete a salary structure.
   */
  static async deleteStructure(organizationId: string, structureId: string): Promise<void> {
    const { error } = await supabase
      .from('salary_structures')
      .delete()
      .eq('id', structureId)
      .eq('organization_id', organizationId);

    if (error) {
      throw new Error(
        error.message || 'Failed to delete structure. It may currently be assigned to employees.'
      );
    }
  }
}

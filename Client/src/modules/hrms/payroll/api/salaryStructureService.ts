import { supabase } from '@core/supabase/client';
import type {
  SalaryStructure,
  ComponentCalcType,
  SalaryStructureComponent,
  SalaryComponent,
} from '../types';
import { SalaryStructureInputSchema } from '../engine/validation';
import { SalaryComponentService } from './salaryComponentService';
import { createPayrollId } from '../utils/id';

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

function hydrateStructureComponents(
  structure: SalaryStructure,
  compMap: Map<string, SalaryComponent>
): SalaryStructure {
  const rawComps = Array.isArray(structure.components) ? structure.components : [];
  const hydrated: SalaryStructureComponent[] = rawComps
    .filter((sc) => sc && compMap.has(sc.component_id))
    .map((sc, idx) => ({
      id: sc.id || `${structure.id}:${sc.component_id}`,
      structure_id: sc.structure_id || structure.id,
      component_id: sc.component_id,
      sort_order: Number(sc.sort_order ?? idx + 1),
      override_calc_type: sc.override_calc_type || null,
      override_value:
        sc.override_value !== null && sc.override_value !== undefined
          ? Number(sc.override_value)
          : null,
      override_formula: sc.override_formula || null,
      component: compMap.get(sc.component_id),
      created_at: sc.created_at || structure.created_at,
      updated_at: sc.updated_at || structure.updated_at,
    }))
    .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));

  return {
    ...structure,
    components: hydrated,
  };
}

export class SalaryStructureService {
  /**
   * Fetch all salary structures for an organization with hydrated bound components.
   */
  static async getStructures(organizationId: string): Promise<SalaryStructure[]> {
    if (!organizationId) return [];

    const [structRes, componentsCatalog] = await Promise.all([
      supabase
        .from('salary_structures')
        .select('*')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false }),
      SalaryComponentService.getComponents(organizationId),
    ]);

    if (structRes.error) {
      console.error('Error fetching salary structures:', structRes.error);
      throw new Error(structRes.error.message || 'Failed to fetch structures');
    }

    const compMap = new Map<string, SalaryComponent>();
    for (const c of componentsCatalog) {
      compMap.set(c.id, c);
    }

    return ((structRes.data || []) as SalaryStructure[]).map((s) =>
      hydrateStructureComponents(s, compMap)
    );
  }

  /**
   * Get single structure by ID with detailed components.
   */
  static async getStructureById(
    organizationId: string,
    structureId: string
  ): Promise<SalaryStructure | null> {
    const [structRes, componentsCatalog] = await Promise.all([
      supabase
        .from('salary_structures')
        .select('*')
        .eq('id', structureId)
        .eq('organization_id', organizationId)
        .maybeSingle(),
      SalaryComponentService.getComponents(organizationId),
    ]);

    if (structRes.error || !structRes.data) {
      if (structRes.error) console.error('Error fetching structure:', structRes.error);
      return null;
    }

    const compMap = new Map<string, SalaryComponent>();
    for (const c of componentsCatalog) {
      compMap.set(c.id, c);
    }

    return hydrateStructureComponents(structRes.data as SalaryStructure, compMap);
  }

  /**
   * Create or update salary structure and its embedded JSONB component bindings.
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
    const structureId = validated.id || createPayrollId();
    const nowIso = new Date().toISOString();

    const componentsJson = validated.components.map((c, idx) => ({
      id: createPayrollId(),
      structure_id: structureId,
      component_id: c.component_id,
      sort_order: c.sort_order ?? idx + 1,
      override_calc_type: c.override_calc_type || null,
      override_value: c.override_value !== undefined ? c.override_value : null,
      override_formula: c.override_formula || null,
      created_at: nowIso,
      updated_at: nowIso,
    }));

    if (validated.id) {
      const { error: updErr } = await supabase
        .from('salary_structures')
        .update({
          name: validated.name,
          description: validated.description || null,
          is_active: validated.is_active,
          components: componentsJson,
          updated_at: nowIso,
        })
        .eq('id', structureId)
        .eq('organization_id', organizationId);

      if (updErr) throw new Error(updErr.message || 'Failed to update structure');
    } else {
      const { error: insertErr } = await supabase
        .from('salary_structures')
        .insert([
          {
            id: structureId,
            organization_id: organizationId,
            name: validated.name,
            description: validated.description || null,
            is_active: validated.is_active,
            components: componentsJson,
          },
        ]);

      if (insertErr) {
        throw new Error(insertErr.message || 'Failed to create structure');
      }
    }

    const saved = await this.getStructureById(organizationId, structureId);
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

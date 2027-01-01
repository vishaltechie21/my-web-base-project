import { supabase } from '../config/database.js';
import { wholeNumber } from '../utils/inputChecks.js';

/** An error the user can act on, with the status to answer. */
const refuse = (status: number, message: string) => Object.assign(new Error(message), { status });

const NOT_FOUND = 'Department not found';

/** The fields a person may set. The company never comes from here. */
const fieldsOf = (input: Record<string, unknown> = {}) => {
  const fields: Record<string, unknown> = {};
  for (const key of ['name', 'description', 'department_type', 'capacity', 'is_active']) {
    if (input[key] !== undefined) fields[key] = input[key];
  }
  if (fields.name !== undefined) {
    fields.name = String(fields.name ?? '').trim();
    if (!fields.name) throw refuse(400, 'Department name is required');
  }
  if (fields.capacity !== undefined) fields.capacity = wholeNumber(fields.capacity, 'Capacity');
  return fields;
};

const check = (error: { code?: string; message: string } | null) => {
  if (error?.code === '23505') throw refuse(409, 'A department with this name already exists');
  if (error) throw error;
};

/** Departments of one company. `null` is an administrator who named no company. */
export class DepartmentService {
  static async list(organizationId: string | null) {
    let query = supabase.from('departments').select('*').order('created_at', { ascending: false });
    if (organizationId) query = query.eq('organization_id', organizationId);
    const { data, error } = await query;
    check(error);
    return data;
  }

  static async create(organizationId: string | null, input: Record<string, unknown>) {
    if (!organizationId) throw refuse(400, 'Choose a company first');
    const fields = fieldsOf({ ...input, name: input?.name ?? '' });
    const { data, error } = await supabase
      .from('departments')
      .insert([{ ...fields, capacity: fields.capacity || 0, is_active: true, organization_id: organizationId }])
      .select()
      .single();
    check(error);
    return data;
  }

  static async update(organizationId: string | null, id: string, input: Record<string, unknown>) {
    let query = supabase.from('departments').update(fieldsOf(input)).eq('id', id);
    if (organizationId) query = query.eq('organization_id', organizationId);
    const { data, error } = await query.select().maybeSingle();
    check(error);
    if (!data) throw refuse(404, NOT_FOUND);
    return data;
  }

  static async remove(organizationId: string | null, id: string) {
    let query = supabase.from('departments').delete().eq('id', id);
    if (organizationId) query = query.eq('organization_id', organizationId);
    const { data, error } = await query.select('id').maybeSingle();
    check(error);
    if (!data) throw refuse(404, NOT_FOUND);
    return data;
  }

  /** Puts people of the same company in the department. People of another company are left alone. */
  static async addMembers(organizationId: string | null, id: string, userIds: unknown) {
    if (!Array.isArray(userIds) || userIds.length === 0) throw refuse(400, 'Choose at least one person');
    let query = supabase.from('departments').select('name, organization_id').eq('id', id);
    if (organizationId) query = query.eq('organization_id', organizationId);
    const { data: department, error } = await query.maybeSingle();
    check(error);
    if (!department) throw refuse(404, NOT_FOUND);
    if (!department.organization_id) throw refuse(400, 'This department has no company yet');

    const { data, error: usersError } = await supabase
      .from('users')
      .update({ department: department.name })
      .in('id', userIds.map(String))
      .eq('organization_id', department.organization_id)
      .select('id');
    check(usersError);
    return { added: data?.length ?? 0 };
  }
}

/** Shifts and working-day plans: two lists of a company that its people are put on. */

import { supabase } from '../config/database.js';
import { companyOfPerson, type StaffMember } from '../authorization/hrmsCompany.js';
import { clockTime, fail, isUuid, text, wholeNumber } from '../utils/inputChecks.js';
import { ServiceError } from '../utils/serviceHelpers.js';

type Input = Record<string, unknown>;

export interface ScheduleKind {
  table: 'working_shifts' | 'working_day_plans';
  /** The column of a person that says which one they follow. */
  personColumn: 'shift_id' | 'working_day_plan_id';
  label: string;
  /** Each field with its check. A new one needs them all. */
  fields: Record<string, (value: unknown) => unknown>;
}

const DAY_MINUTES = 24 * 60;
const name = (label: string) => (value: unknown) => text(value, 100) || fail(`Enter the name of the ${label}`);

function weekDays(value: unknown): number[] {
  const days = Array.isArray(value) ? [...new Set(value.map(Number))] : [];
  if (days.length === 0) return fail('Choose at least one working day');
  return days.every((day) => Number.isInteger(day) && day >= 0 && day <= 6) ? days.sort() : fail('One of the working days does not exist');
}

export const SHIFT: ScheduleKind = {
  table: 'working_shifts',
  personColumn: 'shift_id',
  label: 'Shift',
  fields: {
    shift_name: name('shift'),
    start_time: (value) => clockTime(value, 'The start time'),
    end_time: (value) => clockTime(value, 'The end time'),
    grace_minutes: (value) => wholeNumber(value, 'Grace minutes', DAY_MINUTES),
  },
};

export const WORKING_DAY_PLAN: ScheduleKind = {
  table: 'working_day_plans',
  personColumn: 'working_day_plan_id',
  label: 'Working day plan',
  fields: { plan_name: name('plan'), working_days: weekDays },
};

/** `company` is `null` for an administrator, who works for every company. */
export class WorkScheduleService {
  constructor(private readonly kind: ScheduleKind) {}

  private clean(input: Input, isNew: boolean): Input {
    const checked = Object.entries(this.kind.fields).filter(([key]) => isNew || input[key] !== undefined);
    return Object.fromEntries(checked.map(([key, check]) => [key, check(input[key])]));
  }

  async list(company: string | null) {
    let query = supabase.from(this.kind.table).select('*').order('created_at', { ascending: false });
    if (company) query = query.eq('organization_id', company);
    const { data, error } = await query;
    if (error) throw error;
    return data ?? [];
  }

  async get(company: string | null, id: string) {
    const missing = new ServiceError(`${this.kind.label} not found`, 404);
    if (!isUuid(id)) throw missing;
    let query = supabase.from(this.kind.table).select('*').eq('id', id);
    if (company) query = query.eq('organization_id', company);
    const { data, error } = await query.maybeSingle();
    if (error) throw error;
    if (!data) throw missing;
    return data;
  }

  async create(company: string, actorId: string, input: Input) {
    const { data, error } = await supabase
      .from(this.kind.table)
      .insert({ ...this.clean(input, true), organization_id: company, created_by: actorId })
      .select()
      .single();
    if (error) throw error;
    return data;
  }

  async update(company: string | null, id: string, input: Input) {
    await this.get(company, id);
    const { data, error } = await supabase
      .from(this.kind.table)
      .update({ ...this.clean(input, false), updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return data;
  }

  /** People who follow it are taken off first. */
  async remove(company: string | null, id: string) {
    await this.get(company, id);
    const { error: peopleError } = await supabase.from('users').update({ [this.kind.personColumn]: null }).eq(this.kind.personColumn, id);
    if (peopleError) throw peopleError;
    const { error } = await supabase.from(this.kind.table).delete().eq('id', id);
    if (error) throw error;
  }

  /** Puts a person on it, or on none when `id` is blank. */
  async assign(person: StaffMember, id: unknown) {
    if (id) await this.get(companyOfPerson(person), String(id));
    const { error } = await supabase
      .from('users')
      .update({ [this.kind.personColumn]: id || null, updated_at: new Date().toISOString() })
      .eq('id', person.id);
    if (error) throw error;
  }

  async countPeople(company: string | null, id: string): Promise<number> {
    await this.get(company, id);
    const { count, error } = await supabase.from('users').select('id', { count: 'exact', head: true }).eq(this.kind.personColumn, id);
    if (error) throw error;
    return count ?? 0;
  }
}

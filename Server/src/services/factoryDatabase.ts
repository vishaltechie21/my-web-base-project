/** How the Factory services reach the database. Every read names the organization. */

import { supabase } from '../config/database.js';
import type { FactorySettings } from '../config/factoryTemplates.js';
import { toServiceError, type DatabaseError } from '../utils/databaseErrors.js';
import type { OrganizationScope } from '../utils/requestScope.js';
import { ServiceError, resolvePage } from '../utils/serviceHelpers.js';
import { fail, type Row } from './factoryInput.js';

const MIGRATION = 'the files 107 to 113, in order,';

export function databaseProblem(error: DatabaseError): unknown {
  if (error.code === 'P0002') return new ServiceError(error.message, 404);
  if (error.code === '23503') return new ServiceError('Something chosen here no longer exists. Open the form again.', 409);
  return toServiceError(error, MIGRATION);
}

export async function call<T>(name: string, args: Row): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw databaseProblem(error);
  return data as T;
}

/** The organization of the request. An administrator has to name one. */
export function organizationOf(scope: OrganizationScope): string {
  return scope.organizationId ?? fail('Choose an organization first');
}

export type Named = { id: string; name: string };

export type PartyRow = Named & { gstin?: string; state_code?: string; address?: string; phone?: string };

export interface SetupRow {
  settings: { id: string; version: number; data: FactorySettings } | null;
  places: Named[];
  stages: Named[];
  workers: Named[];
  job_workers: Named[];
  /** Logins a worker can be linked to. */
  employees: Named[];
  suppliers: PartyRow[];
  customers: PartyRow[];
}

export const readSetup = (org: string) => call<SetupRow>('fn_fac_setup', { p_org: org });

export const byId = <T extends { id: string }>(rows: T[]) => new Map(rows.map((row) => [row.id, row]));
export const namesById = (rows: Named[]) => new Map(rows.map(({ id, name }) => [id, name]));

/** Entries of one list, or of any when `kind` is null, in one query. */
export async function mastersById(org: string, kind: string | null, ids: string[]): Promise<Array<Row & { id: string }>> {
  if (ids.length === 0) return [];
  let request = supabase.from('fac_masters').select('id, name, unit, is_active, parent_id, data').eq('organization_id', org).in('id', ids);
  if (kind) request = request.eq('kind', kind);
  const { data, error } = await request;
  if (error) throw databaseProblem(error);
  return (data ?? []) as Array<Row & { id: string }>;
}

export function pageOf(query: Row) {
  return resolvePage({ page: query['page'], limit: query['limit'] });
}

/**
 * Factory module: lists, papers and stock.
 *
 * All papers go through one save and one cancel. What a paper does to stock is
 * decided in `factoryMovementPlanner.ts` and applied by the database in one
 * transaction, so nothing here changes stock directly. Every query names the
 * organization.
 */

import { supabase } from '../config/database.js';
import {
  DOCUMENT_KINDS,
  MASTER_KINDS,
  documentKind,
  masterKind,
  type DocumentKindKey,
  type MasterKindKey,
} from '../config/factoryKinds.js';
import { FACTORY_TEMPLATES, type FactorySettings } from '../config/factoryTemplates.js';
import { toServiceError, type DatabaseError } from '../utils/databaseErrors.js';
import type { OrganizationScope } from '../utils/requestScope.js';
import { ServiceError, hasOwn, paginate, resolvePage, sanitizeSearch, type PaginatedResult } from '../utils/serviceHelpers.js';
import { AccountsService } from './accountsService.js';
import { date, fail, fieldsOf, importRows, isUuid, masterRow, pastDate, settingsFrom, supplierRow, text, uuid, type Row } from './factoryInput.js';
import { itemIdsOf, planDocument, type PlanItem, type PlanParent } from './factoryMovementPlanner.js';

const MIGRATION = '107_factory_core.sql and 108_factory_reads.sql';
const FIRST_STORE = 'Main store';

function databaseProblem(error: DatabaseError): unknown {
  if (error.code === 'P0002') return new ServiceError(error.message, 404);
  if (error.code === '23503') return new ServiceError('Something chosen here no longer exists. Open the form again.', 409);
  return toServiceError(error, MIGRATION);
}

async function call<T>(name: string, args: Row): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw databaseProblem(error);
  return data as T;
}

/** The organization of the request. An administrator has to name one. */
function organizationOf(scope: OrganizationScope): string {
  return scope.organizationId ?? fail('Choose an organization first');
}

const MONEY_KEYS = new Set(['rate', 'value', 'total_amount', 'stock_value']);

/** Leaves out every rate and amount, for people who may see stock but not its cost. */
export function withoutMoney<T>(value: T): T {
  if (Array.isArray(value)) return value.map(withoutMoney) as T;
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(
    Object.entries(value).filter(([key]) => !MONEY_KEYS.has(key)).map(([key, entry]) => [key, withoutMoney(entry)])
  ) as T;
}

interface SetupRow {
  settings: { id: string; version: number; data: FactorySettings } | null;
  places: Array<{ id: string; code: string; name: string }>;
  suppliers: Array<{ id: string; name: string }>;
}

const readSetup = (org: string) => call<SetupRow>('fn_fac_setup', { p_org: org });

function pageOf(query: Row) {
  return resolvePage({ page: query['page'], limit: query['limit'] });
}

interface ListAnswer {
  data: unknown[];
  total: number;
  counts: Record<string, number>;
}

export class FactoryRecordService {
  // --- Setup ---------------------------------------------------------------

  /** Everything the forms need, in one answer. The screens keep it until it changes. */
  static async setup(scope: OrganizationScope) {
    const { settings, ...lists } = await readSetup(organizationOf(scope));
    return {
      ...lists,
      settings: settings?.data ?? null,
      settings_version: settings?.version ?? 0,
      masters: MASTER_KINDS,
      documents: DOCUMENT_KINDS,
      factory_types: Object.entries(FACTORY_TEMPLATES).map(([key, { label }]) => ({ key, label })),
    };
  }

  /** The first save chooses the type of factory and creates its first store. */
  static async saveSettings(scope: OrganizationScope, input: Row) {
    const org = organizationOf(scope);
    const { settings, places } = await readSetup(org);
    if (settings) {
      await call('fn_fac_save_master', {
        p_org: org,
        p_kind: 'setting',
        p_row: { data: settingsFrom(input, settings.data) },
        p_id: settings.id,
        p_version: Number(input['version']),
      });
    } else {
      const type = text(input['factory_type']);
      const template = hasOwn(FACTORY_TEMPLATES, type) ? FACTORY_TEMPLATES[type]! : fail('Choose the type of factory');
      if (places.length === 0) {
        await call('fn_fac_save_master', { p_org: org, p_kind: 'place', p_row: { name: FIRST_STORE }, p_prefix: MASTER_KINDS.place.codePrefix });
      }
      await call('fn_fac_save_master', {
        p_org: org,
        p_kind: 'setting',
        p_row: { code: 'factory', name: template.label, data: { factory_type: type, ...template.settings } },
      });
    }
    return this.setup(scope);
  }

  /** Suppliers live in Accounts, so what is owed to them is kept in one place. */
  static async createSupplier(scope: OrganizationScope, input: Row) {
    const organizationId = organizationOf(scope);
    const supplier = supplierRow(input);
    const { suppliers } = await readSetup(organizationId);
    const known = suppliers.find(({ name }) => name.toLowerCase() === supplier.name.toLowerCase());
    if (known) throw new ServiceError(`${known.name} is already in the list`, 409);
    try {
      const { id, name } = await AccountsService.createLedger(
        { organizationId, actorId: scope.actorId },
        { ...supplier, category: 'liability', type: 'vendor', opening_balance_type: 'CR' }
      );
      return { id, name };
    } catch (error) {
      if (error instanceof ServiceError && error.status === 409) {
        throw new ServiceError(`Accounts already has a ledger called ${supplier.name}`, 409);
      }
      throw error;
    }
  }

  // --- Lists: materials, stores --------------------------------------------

  static async listMasters(scope: OrganizationScope, kind: MasterKindKey, query: Row): Promise<PaginatedResult<Row>> {
    const page = pageOf(query);
    let request = supabase
      .from('fac_masters')
      .select('id, code, name, unit, reorder_level, data, is_active, version', { count: 'exact' })
      .eq('organization_id', organizationOf(scope))
      .eq('kind', kind);
    if (query['active'] !== 'all') request = request.eq('is_active', query['active'] !== 'no');
    const search = sanitizeSearch(query['search']);
    if (search) request = request.or(`name.ilike.%${search}%,code.ilike.%${search}%`);
    const category = text(query['category'], 60);
    if (category) request = request.eq('data->>category', category);
    const { data, error, count } = await request.order('name').order('id').range(page.from, page.to);
    if (error) throw databaseProblem(error);
    return paginate((data ?? []) as Row[], count ?? 0, page);
  }

  static async saveMaster(scope: OrganizationScope, kind: MasterKindKey, input: Row, id: string | null = null) {
    const org = organizationOf(scope);
    const definition = masterKind(kind);
    const { settings } = await readSetup(org);
    const fields = fieldsOf(kind, definition.fields, settings?.data ?? null);
    return call<Row>('fn_fac_save_master', {
      p_org: org,
      p_kind: kind,
      p_row: masterRow(definition, fields, input, id === null),
      p_prefix: definition.codePrefix,
      ...(id === null ? {} : { p_id: uuid(id, 'Record not found'), p_version: Number(input['version']) }),
    });
  }

  /** A whole Excel sheet of materials with opening stock: all of it, or none. */
  static async importMaterials(scope: OrganizationScope, input: Row) {
    const org = organizationOf(scope);
    const { settings, places } = await readSetup(org);
    const placeId = places.find(({ id }) => id === input['place_id'])?.id ?? fail('Choose the store that holds the opening stock');
    const definition = masterKind('material');
    return call<{ created: number; updated: number; document_id: string | null }>('fn_fac_import_materials', {
      p_org: org,
      p_actor: scope.actorId,
      p_rows: importRows(fieldsOf('material', definition.fields, settings?.data ?? null), input['rows']),
      p_place: placeId,
      p_prefix: definition.codePrefix,
      p_doc: {
        kind: 'stock_count',
        prefix: DOCUMENT_KINDS.stock_count.prefix,
        status: 'done',
        doc_date: pastDate(input['doc_date']),
        request_key: uuid(input['request_key'], 'This form is out of date. Open it again.'),
        data: { place_id: placeId, notes: 'Opening stock from Excel', opening: true },
      },
    });
  }

  // --- Papers ---------------------------------------------------------------

  static async listDocuments(scope: OrganizationScope, kind: DocumentKindKey, query: Row) {
    const page = pageOf(query);
    const status = ['open', 'late', 'done', 'cancelled'].find((entry) => entry === query['status']) ?? null;
    const answer = await call<ListAnswer>('fn_fac_document_list', {
      p_org: organizationOf(scope),
      p_kind: kind,
      p_search: sanitizeSearch(query['search']),
      p_status: status,
      p_party: isUuid(query['party_id']) ? query['party_id'] : null,
      p_limit: page.limit,
      p_offset: page.from,
    });
    return { ...paginate(answer.data, answer.total, page), counts: answer.counts };
  }

  static async getDocument(scope: OrganizationScope, kind: DocumentKindKey, id: string) {
    const document = isUuid(id)
      ? await call<Row | null>('fn_fac_document_get', { p_org: organizationOf(scope), p_kind: kind, p_id: id })
      : null;
    if (!document) throw new ServiceError(`${documentKind(kind).label} not found`, 404);
    return document;
  }

  static async createDocument(scope: OrganizationScope, kind: DocumentKindKey, input: Row) {
    const org = organizationOf(scope);
    const parentId = documentKind(kind).parent && isUuid(input['parent_id']) ? input['parent_id'] : null;
    const itemIds = itemIdsOf(input);
    const [setup, items, parent] = await Promise.all([
      readSetup(org),
      itemIds.length === 0
        ? { data: [], error: null }
        : supabase.from('fac_masters').select('id, name, is_active').eq('organization_id', org).eq('kind', 'material').in('id', itemIds),
      parentId === null
        ? { data: null, error: null }
        : supabase.from('fac_documents').select('id, kind, doc_no, status, party_ledger_id, lines').eq('organization_id', org).eq('id', parentId).maybeSingle(),
    ]);
    if (items.error) throw databaseProblem(items.error);
    if (parent.error) throw databaseProblem(parent.error);
    if (parentId !== null && !parent.data) throw new ServiceError('The order was not found', 404);
    if (!setup.settings) fail('Set up the factory first, under Settings');

    const settings = setup.settings!.data;
    const plan = planDocument(kind, input, {
      items: new Map(((items.data ?? []) as PlanItem[]).map((item) => [item.id, item])),
      placeIds: new Set(setup.places.map(({ id }) => id)),
      supplierIds: new Set(setup.suppliers.map(({ id }) => id)),
      parent: parent.data as PlanParent | null,
      fields: fieldsOf(kind, documentKind(kind).fields, settings),
      tolerance: settings.receive_tolerance ?? 0,
    });
    const saved = await call<{ id: string }>('fn_fac_post_document', {
      p_org: org,
      p_actor: scope.actorId,
      p_doc: plan.document,
      p_moves: plan.moves,
    });
    return this.getDocument(scope, kind, saved.id);
  }

  /** Changes the promised date, or closes and reopens an order. Never stock. */
  static async updateDocument(scope: OrganizationScope, kind: DocumentKindKey, id: string, input: Row) {
    const org = organizationOf(scope);
    const definition = documentKind(kind);
    await this.getDocument(scope, kind, id);
    const patch: Row = {};
    if (definition.dueLabel && input['due_date'] !== undefined) patch['due_date'] = date(input['due_date'], definition.dueLabel);
    if (definition.isOrder && (input['status'] === 'open' || input['status'] === 'done')) patch['status'] = input['status'];
    if (Object.keys(patch).length === 0) fail('There is nothing to change');
    await call('fn_fac_update_document', { p_org: org, p_actor: scope.actorId, p_id: id, p_version: Number(input['version']), p_patch: patch });
    return this.getDocument(scope, kind, id);
  }

  static async cancelDocument(scope: OrganizationScope, kind: DocumentKindKey, id: string, reason: unknown) {
    const why = text(reason, 200) || fail('Say why it is cancelled');
    await this.getDocument(scope, kind, id);
    await call('fn_fac_cancel_document', { p_org: organizationOf(scope), p_actor: scope.actorId, p_id: id, p_reason: why });
    return this.getDocument(scope, kind, id);
  }

  // --- Stock and dashboard ---------------------------------------------------

  static board(scope: OrganizationScope) {
    return call<Row>('fn_fac_board', { p_org: organizationOf(scope) });
  }

  static async listStock(scope: OrganizationScope, query: Row) {
    const page = pageOf(query);
    const filter = ['in', 'low', 'out'].find((entry) => entry === query['filter']) ?? null;
    const answer = await call<ListAnswer & { value: number }>('fn_fac_stock_list', {
      p_org: organizationOf(scope),
      p_search: sanitizeSearch(query['search']),
      p_filter: filter,
      p_place: isUuid(query['place_id']) ? query['place_id'] : null,
      p_limit: page.limit,
      p_offset: page.from,
    });
    return { ...paginate(answer.data, answer.total, page), counts: answer.counts, value: answer.value };
  }

  static async itemLedger(scope: OrganizationScope, id: string, query: Row) {
    const page = pageOf(query);
    const ledger = isUuid(id)
      ? await call<Row | null>('fn_fac_item_ledger', { p_org: organizationOf(scope), p_item: id, p_limit: page.limit, p_offset: page.from })
      : null;
    if (!ledger) throw new ServiceError('Material not found', 404);
    return ledger;
  }

  /** What should be in one store: the sheet a stock count starts from. */
  static placeStock(scope: OrganizationScope, placeId: string) {
    return call<Row[]>('fn_fac_place_stock', { p_org: organizationOf(scope), p_place: uuid(placeId, 'Choose the store') });
  }
}

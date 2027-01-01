/**
 * Factory module: papers and stock.
 *
 * All papers go through one save and one cancel. What a paper does to stock is
 * decided in the planners and applied by the database in one transaction, so
 * nothing here changes stock directly.
 */

import { supabase } from '../config/database.js';
import { documentKind, type DocumentKindKey } from '../config/factoryKinds.js';
import type { OrganizationScope } from '../utils/requestScope.js';
import { ServiceError, paginate, sanitizeSearch } from '../utils/serviceHelpers.js';
import { byId, call, databaseProblem, mastersById, namesById, organizationOf, pageOf, readSetup } from './factoryDatabase.js';
import { asRow, fail, fieldValues, fieldsOf, isUuid, text, uuid, type Row } from './factoryInput.js';
import { dueDateOf, itemIdsOf, planDocument, type PlanContext, type PlanItem, type PlanParent } from './factoryMovementPlanner.js';
import { sizesOf, type Recipe } from './factoryRecipe.js';

/** They move pieces of a work order, so they are checked against it. */
const WORK_PAPERS: ReadonlySet<DocumentKindKey> = new Set(['production', 'jobwork_out', 'jobwork_in']);
/** Nobody picks an item on them: the lines are the ones of the paper before. */
const LINES_FROM_PARENT: ReadonlySet<DocumentKindKey> = new Set(['production', 'jobwork_in', 'sales_return']);

interface ListAnswer {
  data: unknown[];
  total: number;
  counts: Record<string, number>;
}

export class FactoryRecordService {
  // --- Papers ---------------------------------------------------------------

  static async listDocuments(scope: OrganizationScope, kind: DocumentKindKey, query: Row) {
    const page = pageOf(query);
    const status = ['open', 'late', 'unbilled', 'done', 'cancelled'].find((entry) => entry === query['status']) ?? null;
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
      ? await call<Row | null>('fn_fac_document_page', { p_org: organizationOf(scope), p_kind: kind, p_id: id })
      : null;
    if (!document) throw new ServiceError(`${documentKind(kind).label} not found`, 404);
    return document;
  }

  static async createDocument(scope: OrganizationScope, kind: DocumentKindKey, input: Row) {
    const org = organizationOf(scope);
    const definition = documentKind(kind);
    const parentId = definition.parent && isUuid(input['parent_id']) ? input['parent_id'] : null;
    const [setup, chosen, parent] = await Promise.all([
      readSetup(org),
      // Only products and materials that a person picked. A paper made from another has them on its lines.
      LINES_FROM_PARENT.has(kind) ? [] : mastersById(org, definition.itemKind === 'article' ? 'article' : 'material', itemIdsOf(input)),
      parentId === null
        ? { data: null, error: null }
        : supabase.from('fac_documents').select('id, kind, doc_no, doc_date, status, party_ledger_id, lines, data').eq('organization_id', org).eq('id', parentId).maybeSingle(),
    ]);
    if (parent.error) throw databaseProblem(parent.error);
    if (parentId !== null && !parent.data) throw new ServiceError('The order was not found', 404);
    if (!setup.settings) fail('Set up the factory first, under Settings');
    if (definition.needsParent && !parent.data) fail(`Choose the ${documentKind(definition.parent as DocumentKindKey).label.toLowerCase()}`);
    const order = parent.data as PlanParent | null;
    const fromParent = kind === 'production' ? [asRow(order?.data)['article_id']] : LINES_FROM_PARENT.has(kind) ? order!.lines.map(({ item_id }) => item_id) : null;
    const items = fromParent ? await mastersById(org, null, [...new Set(fromParent)].filter(isUuid)) : chosen;

    // Sizes and recipe are kept once, on the product each colour belongs to.
    const styles = byId(await mastersById(org, 'style', [...new Set(items.map((item) => item['parent_id']).filter(isUuid))]));
    const styleOf = (item: Row) => asRow(styles.get(String(item['parent_id']))?.['data']);
    const settings = setup.settings!.data;
    const context: PlanContext = {
      items: new Map(items.map((item) => [item.id, { ...(item as unknown as PlanItem), sizes: sizesOf(styleOf(item)['sizes']) }])),
      recipes: new Map(items.map((item) => [item.id, { route: styleOf(item)['route'] ?? [], bom: styleOf(item)['bom'] ?? [] } as Recipe])),
      placeIds: new Set(setup.places.map(({ id }) => id)),
      supplierIds: new Set(setup.suppliers.map(({ id }) => id)),
      customerIds: new Set(setup.customers.map(({ id }) => id)),
      workers: namesById(setup.workers),
      jobWorkers: namesById(setup.job_workers),
      parent: parent.data as PlanParent | null,
      fields: fieldsOf(kind, definition.fields, settings),
      tolerance: settings.receive_tolerance ?? 0,
    };
    let plan: ReturnType<typeof planDocument>;
    try {
      plan = planDocument(kind, input, context);
    } catch (error) {
      // A phone that lost the reply sends the same paper again. It may be the one that closed its order.
      const saved = await this.savedBefore(org, kind, input['request_key']);
      if (saved) return this.getDocument(scope, kind, saved);
      throw error;
    }
    const saved = await call<{ id: string }>(WORK_PAPERS.has(kind) ? 'fn_fac_post_production' : 'fn_fac_post_document', {
      p_org: org,
      p_actor: scope.actorId,
      p_doc: plan.document,
      p_moves: plan.moves,
    });
    return this.getDocument(scope, kind, saved.id);
  }

  /** The paper an earlier try with the same key has saved. */
  private static async savedBefore(org: string, kind: DocumentKindKey, key: unknown): Promise<string | null> {
    if (!isUuid(key)) return null;
    const { data, error } = await supabase.from('fac_documents').select('id').eq('organization_id', org).eq('kind', kind).eq('request_key', key).maybeSingle();
    if (error) throw databaseProblem(error);
    return data?.id ?? null;
  }

  /** Changes the promised date or transport details, or closes and reopens an order. Never stock. */
  static async updateDocument(scope: OrganizationScope, kind: DocumentKindKey, id: string, input: Row) {
    const org = organizationOf(scope);
    const definition = documentKind(kind);
    const document = await this.getDocument(scope, kind, id);
    const patch: Row = {};
    if (definition.dueLabel && input['due_date'] !== undefined) patch['due_date'] = dueDateOf(definition, input['due_date'], String(document['doc_date']));
    if (definition.isOrder && !definition.closesItself && (input['status'] === 'open' || input['status'] === 'done')) patch['status'] = input['status'];
    const typed = asRow(input['data']);
    const later = definition.fields.filter(({ key, canComeLater }) => canComeLater && typed[key] !== undefined);
    if (later.length > 0) patch['data'] = fieldValues(later, typed);
    if (Object.keys(patch).length === 0) fail('There is nothing to change');
    await call('fn_fac_update_document', { p_org: org, p_actor: scope.actorId, p_id: id, p_version: Number(input['version']), p_patch: patch });
    return this.getDocument(scope, kind, id);
  }

  /** What the box label of each product on a paper says besides its name and size. */
  static async labelDetails(scope: OrganizationScope, kind: DocumentKindKey, id: string) {
    const org = organizationOf(scope);
    const document = await this.getDocument(scope, kind, id);
    const items = await mastersById(org, 'article', [...new Set((document['lines'] as Array<{ item_id: string }>).map(({ item_id }) => item_id))]);
    const styles = byId(await mastersById(org, 'style', [...new Set(items.map((item) => item['parent_id']).filter(isUuid))]));
    return Object.fromEntries(items.map((item) => {
      const { mrp = null, bis_standard = null, bis_licence = null } = asRow(styles.get(String(item['parent_id']))?.['data']);
      return [item.id, { mrp, bis_standard, bis_licence }];
    }));
  }

  static async cancelDocument(scope: OrganizationScope, kind: DocumentKindKey, id: string, reason: unknown) {
    const why = text(reason, 200) || fail('Say why it is cancelled');
    await this.getDocument(scope, kind, id);
    await call('fn_fac_cancel_document', { p_org: organizationOf(scope), p_actor: scope.actorId, p_id: id, p_reason: why });
    return this.getDocument(scope, kind, id);
  }

  // --- Stock and dashboard ---------------------------------------------------

  static board(scope: OrganizationScope) {
    return call<Row>('fn_fac_dashboard', { p_org: organizationOf(scope) });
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
      p_kind: query['kind'] === 'article' ? 'article' : 'material',
    });
    return { ...paginate(answer.data, answer.total, page), counts: answer.counts, value: answer.value };
  }

  static async itemLedger(scope: OrganizationScope, id: string, query: Row) {
    const page = pageOf(query);
    const ledger = isUuid(id)
      ? await call<Row | null>('fn_fac_item_ledger', { p_org: organizationOf(scope), p_item: id, p_limit: page.limit, p_offset: page.from })
      : null;
    if (!ledger) throw new ServiceError('Not found', 404);
    return ledger;
  }

  /** What should be in one store: the sheet a stock count starts from, and what can be sent. */
  static placeStock(scope: OrganizationScope, placeId: string, kind: unknown) {
    return call<Row[]>('fn_fac_place_stock', { p_org: organizationOf(scope), p_place: uuid(placeId, 'Choose the store'), p_kind: kind === 'article' ? 'article' : 'material' });
  }
}

/**
 * What a factory sets up before it works: its settings, suppliers and customers,
 * and its lists of materials, stores, products, stages and workers.
 */

import { supabase } from '../config/database.js';
import { DOCUMENT_KINDS, MASTER_KINDS, masterKind, type FactoryPermission, type MasterKindKey } from '../config/factoryKinds.js';
import { FACTORY_TEMPLATES, gstOf } from '../config/factoryTemplates.js';
import { GST_STATES } from '../config/gstStates.js';
import type { OrganizationScope } from '../utils/requestScope.js';
import { ServiceError, hasOwn, paginate, sanitizeSearch, type PaginatedResult } from '../utils/serviceHelpers.js';
import { AccountsService } from './accountsService.js';
import { byId, call, databaseProblem, mastersById, namesById, organizationOf, pageOf, readSetup, type Named, type PartyRow } from './factoryDatabase.js';
import { asRow, fail, fieldsOf, importRows, masterRow, partyDetails, partyRow, pastDate, settingsFrom, text, uuid, type Row } from './factoryInput.js';
import { coloursFrom, recipeFrom, recipeItemIds, sizesOf, type NamedItem } from './factoryRecipe.js';

const FIRST_STORE = 'Main store';

/** The login of a worker is a column of its own. Forms and lists read every field from `data`. */
const withLogin = ({ user_id, ...row }: Row): Row => (user_id ? { ...row, data: { ...asRow(row['data']), user_id } } : row);

/** Whether the person asking has a permission. */
export type May = (permission: FactoryPermission) => Promise<boolean>;

export class FactorySetupService {
  // --- Setup ---------------------------------------------------------------

  /** Everything the forms need, in one answer. The screens keep it until it changes. */
  static async setup(scope: OrganizationScope, may: May) {
    const [{ settings, employees, ...lists }, seesWages] = await Promise.all([readSetup(organizationOf(scope)), may('wages')]);
    return {
      ...lists,
      // Only needed to link a worker to a login, which is about wages.
      employees: seesWages ? employees : [],
      settings: settings ? { ...settings.data, gst: gstOf(settings.data) } : null,
      settings_version: settings?.version ?? 0,
      masters: MASTER_KINDS,
      documents: DOCUMENT_KINDS,
      states: Object.entries(GST_STATES).map(([code, name]) => ({ code, name })),
      factory_types: Object.entries(FACTORY_TEMPLATES).map(([key, { label }]) => ({ key, label })),
    };
  }

  /** The first save chooses the type of factory and creates its first store. */
  static async saveSettings(scope: OrganizationScope, input: Row, may: May) {
    const org = organizationOf(scope);
    const { settings, places, stages } = await readSetup(org);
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
      if (stages.length === 0) {
        // One after another, so they keep the order of the work.
        for (const name of template.stages) {
          await call('fn_fac_save_master', { p_org: org, p_kind: 'stage', p_row: { name }, p_prefix: MASTER_KINDS.stage.codePrefix });
        }
      }
      await call('fn_fac_save_master', {
        p_org: org,
        p_kind: 'setting',
        p_row: { code: 'factory', name: template.label, data: { factory_type: type, ...template.settings } },
      });
    }
    return this.setup(scope, may);
  }

  /** Suppliers and customers live in Accounts, so what is owed is kept in one place. */
  static async createParty(scope: OrganizationScope, type: 'supplier' | 'customer', input: Row) {
    const organizationId = organizationOf(scope);
    const { address, phone, ...party } = partyRow(input);
    const details = { ...party, metadata: { ...(address ? { address } : {}), ...(phone ? { phone } : {}) } };
    const setup = await readSetup(organizationId);
    const known = (type === 'supplier' ? setup.suppliers : setup.customers).find(({ name }) => name.toLowerCase() === party.name.toLowerCase());
    if (known) throw new ServiceError(`${known.name} is already in the list`, 409);
    try {
      const { id, name } = await AccountsService.createLedger(
        { organizationId, actorId: scope.actorId },
        type === 'supplier'
          ? { ...details, category: 'liability', type: 'vendor', opening_balance_type: 'CR' }
          : { ...details, category: 'asset', type: 'customer', opening_balance_type: 'DR' }
      );
      return { ...party, id, name, address, phone };
    } catch (error) {
      if (error instanceof ServiceError && error.status === 409) {
        throw new ServiceError(`Accounts already has a ledger called ${party.name}`, 409);
      }
      throw error;
    }
  }

  /** What a bill needs: GSTIN, state and address. The name is changed in Accounts. */
  static updateParty(scope: OrganizationScope, type: 'supplier' | 'customer', id: string, input: Row) {
    return call<PartyRow>('fn_fac_save_party', {
      p_org: organizationOf(scope),
      p_id: uuid(id, `Choose the ${type}`),
      p_type: type === 'supplier' ? 'vendor' : 'customer',
      p_row: partyDetails(input),
    });
  }

  // --- Lists: materials, stores, products, stages, workers -------------------

  static async listMasters(scope: OrganizationScope, kind: MasterKindKey, query: Row): Promise<PaginatedResult<Row>> {
    const page = pageOf(query);
    let request = supabase
      .from('fac_masters')
      .select('id, code, name, unit, reorder_level, user_id, data, is_active, version', { count: 'exact' })
      .eq('organization_id', organizationOf(scope))
      .eq('kind', kind);
    if (query['active'] !== 'all') request = request.eq('is_active', query['active'] !== 'no');
    const search = sanitizeSearch(query['search']);
    if (search) request = request.or(`name.ilike.%${search}%,code.ilike.%${search}%`);
    const category = text(query['category'], 60);
    if (category) request = request.eq('data->>category', category);
    const { data, error, count } = await request.order('name').order('id').range(page.from, page.to);
    if (error) throw databaseProblem(error);
    return paginate(((data ?? []) as Row[]).map(withLogin), count ?? 0, page);
  }

  static async saveMaster(scope: OrganizationScope, kind: MasterKindKey, input: Row, may: May, id: string | null = null) {
    const org = organizationOf(scope);
    const definition = masterKind(kind);
    const { settings, stages } = await readSetup(org);
    // A field this person may not see is left as it is, not cleared.
    const allowed = await Promise.all(definition.fields.map(({ permission }) => (permission ? may(permission) : true)));
    const fields = fieldsOf(kind, definition.fields.filter((_, index) => allowed[index]), settings?.data ?? null);
    if (kind === 'style') return this.saveStyle(org, stages, masterRow(definition, fields, input, id === null), input, id);
    const saved = await call<Row>('fn_fac_save_master', {
      p_org: org,
      p_kind: kind,
      p_row: masterRow(definition, fields, input, id === null),
      p_prefix: definition.codePrefix,
      ...(id === null ? {} : { p_id: uuid(id, 'Record not found'), p_version: Number(input['version']) }),
    });
    return withLogin(saved);
  }

  /** A product with its colours, stages and materials: all of it, or none. */
  private static async saveStyle(org: string, stages: Named[], row: Row, input: Row, id: string | null) {
    const materials = await mastersById(org, 'material', recipeItemIds(input));
    const recipe = recipeFrom(input, namesById(stages), byId(materials as unknown as NamedItem[]));
    const unit = text(input['unit'], 20) || fail('Choose the unit');
    const data = asRow(row['data']);
    const sizes = sizesOf(data['sizes']).join(', ') || null;
    return call<Row>('fn_fac_save_style', {
      p_org: org,
      p_row: { ...row, unit, data: { ...data, sizes, ...recipe } },
      p_colours: coloursFrom(input['colours']),
      p_prefix: MASTER_KINDS.style.codePrefix,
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
}

/**
 * HRMS Asset Management service — compact 3-table design:
 *   1. hrms_assets             (master registry + current custody)
 *   2. hrms_asset_assignments  (issue, ack, return, transfer, recovery ledger)
 *   3. hrms_asset_activities   (unified request | maintenance | audit | history)
 *
 * Categories, locations, kits & AUP policy reuse `portal_settings` (`asset_config`).
 */
import { supabase } from '../config/database.js';
import { amount } from '../utils/inputChecks.js';
import {
  paginate,
  resolvePage,
  round2,
  sanitizeSearch,
  ServiceError,
} from '../utils/serviceHelpers.js';
import { DEFAULT_PORTAL_SETTINGS } from '../controllers/portalSettingsController.js';

export interface AssetScope {
  organizationId: string | null;
  actorId: string;
  role: string;
}

const VALID_KINDS = ['hardware', 'software', 'accessory', 'vehicle', 'furniture', 'access_card', 'other'] as const;
const VALID_STATUSES = [
  'available',
  'pending_acknowledgement',
  'assigned',
  'in_maintenance',
  'reserved',
  'lost',
  'retired',
  'disposed',
] as const;
const VALID_CONDITIONS = ['new', 'good', 'fair', 'poor', 'damaged'] as const;
const VALID_RECOVERY = ['none', 'pending', 'approved', 'recovered_payroll', 'waived'] as const;

type Json = Record<string, unknown>;

function requireOrg(scope: AssetScope): string {
  if (!scope.organizationId) throw new ServiceError('Organization context is required', 400);
  return scope.organizationId;
}

function str(value: unknown, limit = 300): string | null {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, limit) : null;
}

function num(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

/** Straight-line current book value helper (reused by dashboard & depreciation report). */
export function computeBookValue(asset: {
  purchase_cost?: number | string | null;
  purchase_date?: string | null;
  useful_life_months?: number | null;
  salvage_percent?: number | string | null;
}): { book_value: number; depreciated_amount: number } {
  const cost = Math.max(0, num(asset.purchase_cost, 0));
  const salvagePct = Math.min(100, Math.max(0, num(asset.salvage_percent, 0)));
  const salvage = round2((cost * salvagePct) / 100);
  const lifeMonths = Math.max(1, Math.floor(num(asset.useful_life_months, 36)));

  if (!asset.purchase_date || cost <= 0) {
    return { book_value: round2(cost), depreciated_amount: 0 };
  }
  const purchased = new Date(asset.purchase_date);
  if (Number.isNaN(purchased.getTime())) {
    return { book_value: round2(cost), depreciated_amount: 0 };
  }
  const now = new Date();
  const elapsedMonths = Math.max(
    0,
    (now.getUTCFullYear() - purchased.getUTCFullYear()) * 12 +
      (now.getUTCMonth() - purchased.getUTCMonth()),
  );
  const depreciable = Math.max(0, cost - salvage);
  const depreciated = round2(Math.min(depreciable, (depreciable * elapsedMonths) / lifeMonths));
  return {
    book_value: round2(Math.max(salvage, cost - depreciated)),
    depreciated_amount: depreciated,
  };
}

export class HrmsAssetService {
  /** Reads org `asset_config` from portal_settings, falling back to defaults. */
  private static async getConfig(orgId: string): Promise<Json> {
    const { data } = await supabase
      .from('portal_settings')
      .select('value')
      .eq('organization_id', orgId)
      .eq('key', 'asset_config')
      .maybeSingle();
    const defaults = (DEFAULT_PORTAL_SETTINGS['asset_config'] ?? {}) as Json;
    return { ...defaults, ...((data?.value as Json | null) ?? {}) };
  }

  private static async nextAssetTag(orgId: string, prefixRaw: string | null): Promise<string> {
    const prefix = (prefixRaw || 'GEN').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'GEN';
    const fullPrefix = `AST-${prefix}-`;
    const { data } = await supabase
      .from('hrms_assets')
      .select('asset_tag')
      .eq('organization_id', orgId)
      .like('asset_tag', `${fullPrefix}%`)
      .order('asset_tag', { ascending: false })
      .limit(1);
    const last = (data?.[0] as { asset_tag?: string } | undefined)?.asset_tag ?? '';
    const lastNum = Number.parseInt(last.slice(fullPrefix.length), 10);
    const next = Number.isFinite(lastNum) && lastNum > 0 ? lastNum + 1 : 1;
    return `${fullPrefix}${String(next).padStart(4, '0')}`;
  }

  private static async logHistory(params: {
    orgId: string;
    assetId: string;
    employeeId?: string | null;
    title: string;
    notes?: string | null;
    details?: Json;
    actorId: string;
  }): Promise<void> {
    try {
      await supabase.from('hrms_asset_activities').insert({
        organization_id: params.orgId,
        record_type: 'history',
        asset_id: params.assetId,
        employee_id: params.employeeId ?? null,
        title: params.title,
        status: 'logged',
        notes: params.notes ?? null,
        details: params.details ?? {},
        created_by: params.actorId,
      });
    } catch {
      // History is non-blocking so primary operations stay reliable.
    }
  }

  /** Used by dashboard and reports. */
  static async getDashboard(scope: AssetScope) {
    let assetsQ = supabase.from('hrms_assets').select('*').eq('is_active', true);
    let reqQ = supabase
      .from('hrms_asset_activities')
      .select('id', { count: 'exact', head: true })
      .eq('record_type', 'request')
      .in('status', ['pending_manager', 'pending_asset_team', 'approved']);
    let maintQ = supabase
      .from('hrms_asset_activities')
      .select('id', { count: 'exact', head: true })
      .eq('record_type', 'maintenance')
      .in('status', ['open', 'in_progress']);
    let ackQ = supabase
      .from('hrms_asset_assignments')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'active')
      .eq('ack_required', true)
      .eq('ack_status', 'pending');

    if (scope.organizationId) {
      assetsQ = assetsQ.eq('organization_id', scope.organizationId);
      reqQ = reqQ.eq('organization_id', scope.organizationId);
      maintQ = maintQ.eq('organization_id', scope.organizationId);
      ackQ = ackQ.eq('organization_id', scope.organizationId);
    }

    const [assetsRes, reqRes, maintRes, ackRes] = await Promise.all([assetsQ, reqQ, maintQ, ackQ]);
    if (assetsRes.error) throw new ServiceError(assetsRes.error.message, 500);

    const rows = (assetsRes.data ?? []) as Array<Record<string, unknown>>;
    const today = new Date();
    const soon = new Date(today.getTime() + 30 * 86_400_000).toISOString().slice(0, 10);
    const todayIso = today.toISOString().slice(0, 10);

    let totalCost = 0;
    let totalBookValue = 0;
    let warrantyExpiring = 0;
    const byStatus: Record<string, number> = {};
    const byCategory: Record<string, number> = {};

    for (const row of rows) {
      const status = String(row['status'] ?? 'available');
      const category = String(row['category'] ?? 'Other');
      byStatus[status] = (byStatus[status] ?? 0) + 1;
      byCategory[category] = (byCategory[category] ?? 0) + 1;
      totalCost += num(row['purchase_cost'], 0);
      totalBookValue += computeBookValue(row).book_value;
      const wExp = typeof row['warranty_expiry_date'] === 'string' ? row['warranty_expiry_date'] : '';
      if (wExp && wExp >= todayIso && wExp <= soon) warrantyExpiring += 1;
    }

    return {
      total_assets: rows.length,
      available: byStatus['available'] ?? 0,
      assigned: (byStatus['assigned'] ?? 0) + (byStatus['pending_acknowledgement'] ?? 0),
      pending_acknowledgement: ackRes.count ?? 0,
      in_maintenance: byStatus['in_maintenance'] ?? 0,
      lost_or_retired: (byStatus['lost'] ?? 0) + (byStatus['retired'] ?? 0) + (byStatus['disposed'] ?? 0),
      warranty_expiring_30d: warrantyExpiring,
      open_requests: reqRes.count ?? 0,
      open_maintenance: maintRes.count ?? 0,
      total_purchase_cost: round2(totalCost),
      total_book_value: round2(totalBookValue),
      by_category: byCategory,
    };
  }

  static async listAssets(scope: AssetScope, query: Json) {
    const page = resolvePage({ page: query['page'], limit: query['limit'] });
    const search = sanitizeSearch(query['search']);
    let req = supabase
      .from('hrms_assets')
      .select('*, assignee:users!hrms_assets_assigned_to_user_id_fkey(id, name, email, department)', {
        count: 'exact',
      })
      .eq('is_active', true)
      .order('created_at', { ascending: false })
      .range(page.from, page.to);

    if (scope.organizationId) req = req.eq('organization_id', scope.organizationId);
    if (query['status'] && query['status'] !== 'all') req = req.eq('status', String(query['status']));
    if (query['category'] && query['category'] !== 'all') req = req.eq('category', String(query['category']));
    if (query['condition'] && query['condition'] !== 'all') req = req.eq('condition', String(query['condition']));
    if (query['location'] && query['location'] !== 'all') req = req.eq('location', String(query['location']));
    if (query['employeeId']) req = req.eq('assigned_to_user_id', String(query['employeeId']));
    if (query['warranty'] === 'expiring') {
      const today = new Date().toISOString().slice(0, 10);
      const soon = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
      req = req.gte('warranty_expiry_date', today).lte('warranty_expiry_date', soon);
    }
    if (search) {
      req = req.or(`asset_tag.ilike.%${search}%,name.ilike.%${search}%,serial_number.ilike.%${search}%,brand.ilike.%${search}%,model.ilike.%${search}%`);
    }

    const { data, error, count } = await req;
    if (error) throw new ServiceError(error.message, 500);
    const enriched = ((data ?? []) as Array<Record<string, unknown>>).map((row) => ({
      ...row,
      ...computeBookValue(row),
    }));
    return paginate(enriched, count ?? enriched.length, page);
  }

  static async getAssetById(scope: AssetScope, id: string) {
    let req = supabase
      .from('hrms_assets')
      .select('*, assignee:users!hrms_assets_assigned_to_user_id_fkey(id, name, email, department)')
      .eq('id', id);
    if (scope.organizationId) req = req.eq('organization_id', scope.organizationId);
    const { data: asset, error } = await req.maybeSingle();
    if (error) throw new ServiceError(error.message, 500);
    if (!asset) throw new ServiceError('Asset not found', 404);

    const orgId = String((asset as { organization_id: string }).organization_id);
    const [assignRes, actRes] = await Promise.all([
      supabase
        .from('hrms_asset_assignments')
        .select('*, employee:users!hrms_asset_assignments_employee_id_fkey(id, name, email, department), issuer:users!hrms_asset_assignments_assigned_by_fkey(name), receiver:users!hrms_asset_assignments_received_by_fkey(name)')
        .eq('organization_id', orgId)
        .eq('asset_id', id)
        .order('assigned_at', { ascending: false }),
      supabase
        .from('hrms_asset_activities')
        .select('*, creator:users!hrms_asset_activities_created_by_fkey(name), handler:users!hrms_asset_activities_handled_by_fkey(name)')
        .eq('organization_id', orgId)
        .eq('asset_id', id)
        .order('created_at', { ascending: false }),
    ]);

    return {
      ...(asset as Record<string, unknown>),
      ...computeBookValue(asset as Record<string, unknown>),
      assignments: assignRes.data ?? [],
      activities: actRes.data ?? [],
    };
  }

  static async createAsset(scope: AssetScope, body: Json) {
    const orgId = requireOrg(scope);
    const name = str(body['name'], 180);
    const category = str(body['category'], 80);
    if (!name) throw new ServiceError('Asset name is required', 400);
    if (!category) throw new ServiceError('Category is required', 400);

    const config = await HrmsAssetService.getConfig(orgId);
    const categories = (config['categories'] as Array<{ name: string; prefix?: string; kind?: string; useful_life_months?: number; salvage_percent?: number }>) ?? [];
    const matched = categories.find((c) => c.name.toLowerCase() === category.toLowerCase());
    const prefix = str(body['category_prefix'], 10) ?? matched?.prefix ?? category.slice(0, 3);
    const assetTag = str(body['asset_tag'], 60) ?? (await HrmsAssetService.nextAssetTag(orgId, prefix));

    const payload = {
      organization_id: orgId,
      asset_tag: assetTag,
      name,
      category,
      category_prefix: prefix.toUpperCase(),
      asset_kind: pick(body['asset_kind'] ?? matched?.kind, VALID_KINDS, 'hardware'),
      location: str(body['location'], 120),
      brand: str(body['brand'], 100),
      model: str(body['model'], 120),
      serial_number: str(body['serial_number'], 120),
      imei: str(body['imei'], 60),
      status: pick(body['status'], VALID_STATUSES, 'available'),
      condition: pick(body['condition'], VALID_CONDITIONS, 'new'),
      purchase_date: str(body['purchase_date'], 20),
      purchase_cost: amount(body['purchase_cost'], 'The price', 2),
      vendor_name: str(body['vendor_name'], 160),
      invoice_no: str(body['invoice_no'], 80),
      invoice_url: str(body['invoice_url'], 500),
      warranty_expiry_date: str(body['warranty_expiry_date'], 20),
      useful_life_months: Math.max(1, Math.floor(num(body['useful_life_months'] ?? matched?.useful_life_months, 36))),
      salvage_percent: Math.min(100, Math.max(0, num(body['salvage_percent'] ?? matched?.salvage_percent, 0))),
      total_seats: body['total_seats'] ? Math.max(1, Math.floor(num(body['total_seats'], 1))) : null,
      custom_fields: typeof body['custom_fields'] === 'object' && body['custom_fields'] !== null ? body['custom_fields'] : {},
      notes: str(body['notes'], 1000),
      created_by: scope.actorId,
    };

    const { data, error } = await supabase.from('hrms_assets').insert(payload).select('*').single();
    if (error) {
      if (error.code === '23505') throw new ServiceError(`Asset tag "${assetTag}" already exists`, 409);
      throw new ServiceError(error.message, 500);
    }

    await HrmsAssetService.logHistory({
      orgId,
      assetId: String((data as { id: string }).id),
      title: `Asset registered (${assetTag})`,
      actorId: scope.actorId,
    });
    return data;
  }

  static async updateAsset(scope: AssetScope, id: string, body: Json) {
    const orgId = requireOrg(scope);
    const { data: existing, error: fetchErr } = await supabase
      .from('hrms_assets')
      .select('*')
      .eq('id', id)
      .eq('organization_id', orgId)
      .maybeSingle();
    if (fetchErr) throw new ServiceError(fetchErr.message, 500);
    if (!existing) throw new ServiceError('Asset not found', 404);

    const patch: Json = { updated_at: new Date().toISOString() };
    const textFields = ['name', 'category', 'location', 'brand', 'model', 'serial_number', 'imei', 'purchase_date', 'vendor_name', 'invoice_no', 'invoice_url', 'warranty_expiry_date', 'notes'];
    for (const key of textFields) {
      if (key in body) patch[key] = str(body[key], key === 'notes' ? 1000 : 200);
    }
    if ('asset_kind' in body) patch['asset_kind'] = pick(body['asset_kind'], VALID_KINDS, 'hardware');
    if ('condition' in body) patch['condition'] = pick(body['condition'], VALID_CONDITIONS, 'good');
    if ('status' in body) patch['status'] = pick(body['status'], VALID_STATUSES, 'available');
    if ('purchase_cost' in body) patch['purchase_cost'] = amount(body['purchase_cost'], 'The price', 2);
    if ('useful_life_months' in body) patch['useful_life_months'] = Math.max(1, Math.floor(num(body['useful_life_months'], 36)));
    if ('salvage_percent' in body) patch['salvage_percent'] = Math.min(100, Math.max(0, num(body['salvage_percent'], 0)));
    if ('total_seats' in body) patch['total_seats'] = body['total_seats'] ? Math.max(1, Math.floor(num(body['total_seats'], 1))) : null;
    if ('custom_fields' in body && typeof body['custom_fields'] === 'object' && body['custom_fields'] !== null) {
      patch['custom_fields'] = body['custom_fields'];
    }

    const { data, error } = await supabase
      .from('hrms_assets')
      .update(patch)
      .eq('id', id)
      .eq('organization_id', orgId)
      .select('*')
      .single();
    if (error) throw new ServiceError(error.message, 500);

    await HrmsAssetService.logHistory({
      orgId,
      assetId: id,
      title: 'Asset updated',
      actorId: scope.actorId,
      details: { updated_fields: Object.keys(patch).filter((k) => k !== 'updated_at') },
    });
    return data;
  }

  static async retireAsset(scope: AssetScope, id: string, reason?: unknown) {
    const orgId = requireOrg(scope);
    const { data: existing } = await supabase
      .from('hrms_assets')
      .select('id, status, assigned_to_user_id')
      .eq('id', id)
      .eq('organization_id', orgId)
      .maybeSingle();
    if (!existing) throw new ServiceError('Asset not found', 404);
    if ((existing as { assigned_to_user_id?: string | null }).assigned_to_user_id) {
      throw new ServiceError('Return this asset from its holder before retiring it', 409);
    }

    const { data, error } = await supabase
      .from('hrms_assets')
      .update({ status: 'retired', is_active: false, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('organization_id', orgId)
      .select('*')
      .single();
    if (error) throw new ServiceError(error.message, 500);

    await HrmsAssetService.logHistory({
      orgId,
      assetId: id,
      title: 'Asset retired',
      notes: str(reason, 500),
      actorId: scope.actorId,
    });
    return data;
  }

  static async bulkImportAssets(scope: AssetScope, items: unknown) {
    if (!Array.isArray(items) || items.length === 0 || items.length > 500) {
      throw new ServiceError('Provide between 1 and 500 assets to import', 400);
    }
    const created: unknown[] = [];
    const errors: Array<{ row: number; error: string }> = [];
    for (let i = 0; i < items.length; i += 1) {
      try {
        created.push(await HrmsAssetService.createAsset(scope, (items[i] ?? {}) as Json));
      } catch (err) {
        errors.push({ row: i + 1, error: err instanceof Error ? err.message : 'Failed' });
      }
    }
    return { imported: created.length, failed: errors.length, errors };
  }

  static async listAssignments(scope: AssetScope, query: Json) {
    const page = resolvePage({ page: query['page'], limit: query['limit'] });
    let req = supabase
      .from('hrms_asset_assignments')
      .select(
        '*, asset:hrms_assets(id, asset_tag, name, category, serial_number), employee:users!hrms_asset_assignments_employee_id_fkey(id, name, email, department), issuer:users!hrms_asset_assignments_assigned_by_fkey(name)',
        { count: 'exact' },
      )
      .order('assigned_at', { ascending: false })
      .range(page.from, page.to);
    if (scope.organizationId) req = req.eq('organization_id', scope.organizationId);
    if (query['status'] && query['status'] !== 'all') req = req.eq('status', String(query['status']));
    if (query['employeeId']) req = req.eq('employee_id', String(query['employeeId']));
    if (query['ackStatus'] && query['ackStatus'] !== 'all') req = req.eq('ack_status', String(query['ackStatus']));
    const { data, error, count } = await req;
    if (error) throw new ServiceError(error.message, 500);
    return paginate(data ?? [], count ?? 0, page);
  }

  static async assignAsset(scope: AssetScope, assetId: string, body: Json) {
    const orgId = requireOrg(scope);
    const employeeId = str(body['employee_id'], 64);
    if (!employeeId) throw new ServiceError('Choose an employee', 400);

    const { data: asset } = await supabase
      .from('hrms_assets')
      .select('*')
      .eq('id', assetId)
      .eq('organization_id', orgId)
      .maybeSingle();
    if (!asset) throw new ServiceError('Asset not found', 404);
    const currentStatus = String((asset as { status: string }).status);
    if (!['available', 'reserved'].includes(currentStatus)) {
      throw new ServiceError(`Cannot assign an asset with status "${currentStatus}"`, 409);
    }

    const ackRequired = body['ack_required'] !== false;
    const now = new Date().toISOString();
    const { data: assignment, error: aErr } = await supabase
      .from('hrms_asset_assignments')
      .insert({
        organization_id: orgId,
        asset_id: assetId,
        employee_id: employeeId,
        assigned_by: scope.actorId,
        assigned_at: now,
        expected_return_date: str(body['expected_return_date'], 20),
        issued_condition: pick(body['issued_condition'] ?? (asset as { condition: string }).condition, VALID_CONDITIONS, 'good'),
        accessories_issued: Array.isArray(body['accessories_issued']) ? body['accessories_issued'] : [],
        ack_required: ackRequired,
        ack_status: ackRequired ? 'pending' : 'acknowledged',
        ack_at: ackRequired ? null : now,
        status: 'active',
      })
      .select('*')
      .single();
    if (aErr) throw new ServiceError(aErr.message, 500);

    await supabase
      .from('hrms_assets')
      .update({
        assigned_to_user_id: employeeId,
        assigned_at: now,
        status: ackRequired ? 'pending_acknowledgement' : 'assigned',
        updated_at: now,
      })
      .eq('id', assetId)
      .eq('organization_id', orgId);

    await HrmsAssetService.logHistory({
      orgId,
      assetId,
      employeeId,
      title: 'Asset assigned',
      notes: str(body['notes'], 400),
      actorId: scope.actorId,
    });
    return assignment;
  }

  static async returnAsset(scope: AssetScope, assetId: string, body: Json) {
    const orgId = requireOrg(scope);
    const { data: active } = await supabase
      .from('hrms_asset_assignments')
      .select('*')
      .eq('organization_id', orgId)
      .eq('asset_id', assetId)
      .eq('status', 'active')
      .order('assigned_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!active) throw new ServiceError('No active assignment found for this asset', 404);

    const now = new Date().toISOString();
    const isLost = body['is_lost'] === true;
    const returnCondition = pick(body['return_condition'], VALID_CONDITIONS, isLost ? 'damaged' : 'good');
    const damageAmount = Math.max(0, round2(num(body['damage_amount'], 0)));
    const recoveryStatus = damageAmount > 0 ? pick(body['recovery_status'], VALID_RECOVERY, 'pending') : 'none';

    const { data: updated, error } = await supabase
      .from('hrms_asset_assignments')
      .update({
        returned_at: now,
        received_by: scope.actorId,
        return_condition: returnCondition,
        accessories_returned: Array.isArray(body['accessories_returned']) ? body['accessories_returned'] : [],
        return_notes: str(body['return_notes'], 500),
        damage_amount: damageAmount,
        recovery_status: recoveryStatus,
        status: isLost ? 'lost' : 'returned',
        updated_at: now,
      })
      .eq('id', (active as { id: string }).id)
      .select('*')
      .single();
    if (error) throw new ServiceError(error.message, 500);

    const nextAssetStatus = isLost
      ? 'lost'
      : returnCondition === 'damaged'
        ? 'in_maintenance'
        : 'available';

    await supabase
      .from('hrms_assets')
      .update({
        assigned_to_user_id: null,
        assigned_at: null,
        condition: returnCondition,
        status: nextAssetStatus,
        updated_at: now,
      })
      .eq('id', assetId)
      .eq('organization_id', orgId);

    await HrmsAssetService.logHistory({
      orgId,
      assetId,
      employeeId: (active as { employee_id: string }).employee_id,
      title: isLost ? 'Asset reported lost' : 'Asset returned',
      notes: str(body['return_notes'], 400),
      details: { return_condition: returnCondition, damage_amount: damageAmount, recovery_status: recoveryStatus },
      actorId: scope.actorId,
    });
    return updated;
  }

  static async updateRecovery(scope: AssetScope, assignmentId: string, body: Json) {
    const orgId = requireOrg(scope);
    const patch: Json = {
      recovery_status: pick(body['recovery_status'], VALID_RECOVERY, 'pending'),
      updated_at: new Date().toISOString(),
    };
    if ('damage_amount' in body) patch['damage_amount'] = Math.max(0, round2(num(body['damage_amount'], 0)));
    if ('return_notes' in body) patch['return_notes'] = str(body['return_notes'], 500);

    const { data, error } = await supabase
      .from('hrms_asset_assignments')
      .update(patch)
      .eq('id', assignmentId)
      .eq('organization_id', orgId)
      .select('*')
      .single();
    if (error) throw new ServiceError(error.message, 500);
    return data;
  }

  static async listActivities(scope: AssetScope, recordType: string, query: Json) {
    const page = resolvePage({ page: query['page'], limit: query['limit'] });
    let req = supabase
      .from('hrms_asset_activities')
      .select(
        '*, asset:hrms_assets(id, asset_tag, name, category), employee:users!hrms_asset_activities_employee_id_fkey(id, name, email, department), creator:users!hrms_asset_activities_created_by_fkey(name), handler:users!hrms_asset_activities_handled_by_fkey(name)',
        { count: 'exact' },
      )
      .eq('record_type', recordType)
      .order('created_at', { ascending: false })
      .range(page.from, page.to);
    if (scope.organizationId) req = req.eq('organization_id', scope.organizationId);
    if (query['status'] && query['status'] !== 'all') req = req.eq('status', String(query['status']));
    if (query['assetId']) req = req.eq('asset_id', String(query['assetId']));
    const { data, error, count } = await req;
    if (error) throw new ServiceError(error.message, 500);
    return paginate(data ?? [], count ?? 0, page);
  }

  static async decideRequest(scope: AssetScope, id: string, decision: 'approve' | 'reject' | 'fulfill', body: Json) {
    const orgId = requireOrg(scope);
    const { data: existing } = await supabase
      .from('hrms_asset_activities')
      .select('*')
      .eq('id', id)
      .eq('organization_id', orgId)
      .eq('record_type', 'request')
      .maybeSingle();
    if (!existing) throw new ServiceError('Request not found', 404);

    if (decision === 'fulfill') {
      const assetId = str(body['asset_id'], 64);
      if (!assetId) throw new ServiceError('Select an asset to fulfill this request', 400);
      await HrmsAssetService.assignAsset(scope, assetId, {
        employee_id: (existing as { employee_id: string }).employee_id,
        notes: `Fulfilled request: ${(existing as { title: string }).title}`,
      });
    }

    const nextStatus = decision === 'approve' ? 'approved' : decision === 'reject' ? 'rejected' : 'fulfilled';
    const { data, error } = await supabase
      .from('hrms_asset_activities')
      .update({
        status: nextStatus,
        handled_by: scope.actorId,
        handled_at: new Date().toISOString(),
        notes: str(body['notes'], 500) ?? (existing as { notes: string | null }).notes,
        details: {
          ...((existing as { details?: Json }).details ?? {}),
          ...(body['asset_id'] ? { fulfilled_asset_id: body['asset_id'] } : {}),
        },
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select('*')
      .single();
    if (error) throw new ServiceError(error.message, 500);
    return data;
  }

  static async createMaintenance(scope: AssetScope, assetId: string, body: Json) {
    const orgId = requireOrg(scope);
    const title = str(body['title'], 200);
    if (!title) throw new ServiceError('Issue summary is required', 400);

    const status = pick(body['status'], ['open', 'in_progress', 'completed', 'cancelled'] as const, 'open');
    const { data, error } = await supabase
      .from('hrms_asset_activities')
      .insert({
        organization_id: orgId,
        record_type: 'maintenance',
        asset_id: assetId,
        title,
        status,
        priority: pick(body['priority'], ['low', 'medium', 'high', 'urgent'] as const, 'medium'),
        amount: Math.max(0, round2(num(body['amount'], 0))),
        occurred_on: str(body['occurred_on'], 30) ?? new Date().toISOString(),
        due_on: str(body['due_on'], 20),
        notes: str(body['notes'], 1000),
        details: {
          kind: str(body['kind'], 40) ?? 'repair',
          vendor_name: str(body['vendor_name'], 160),
          under_warranty: body['under_warranty'] === true,
        },
        created_by: scope.actorId,
      })
      .select('*')
      .single();
    if (error) throw new ServiceError(error.message, 500);

    if (status === 'open' || status === 'in_progress') {
      await supabase
        .from('hrms_assets')
        .update({ status: 'in_maintenance', updated_at: new Date().toISOString() })
        .eq('id', assetId)
        .eq('organization_id', orgId);
    }
    return data;
  }

  static async updateMaintenance(scope: AssetScope, id: string, body: Json) {
    const orgId = requireOrg(scope);
    const { data: existing } = await supabase
      .from('hrms_asset_activities')
      .select('*')
      .eq('id', id)
      .eq('organization_id', orgId)
      .eq('record_type', 'maintenance')
      .maybeSingle();
    if (!existing) throw new ServiceError('Maintenance log not found', 404);

    const status = pick(body['status'], ['open', 'in_progress', 'completed', 'cancelled'] as const, 'completed');
    const { data, error } = await supabase
      .from('hrms_asset_activities')
      .update({
        status,
        amount: 'amount' in body ? Math.max(0, round2(num(body['amount'], 0))) : (existing as { amount: number }).amount,
        notes: 'notes' in body ? str(body['notes'], 1000) : (existing as { notes: string | null }).notes,
        handled_by: scope.actorId,
        handled_at: status === 'completed' || status === 'cancelled' ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select('*')
      .single();
    if (error) throw new ServiceError(error.message, 500);

    const assetId = (existing as { asset_id?: string | null }).asset_id;
    if (assetId && (status === 'completed' || status === 'cancelled')) {
      const { data: asset } = await supabase
        .from('hrms_assets')
        .select('assigned_to_user_id')
        .eq('id', assetId)
        .maybeSingle();
      const restored = (asset as { assigned_to_user_id?: string | null } | null)?.assigned_to_user_id
        ? 'assigned'
        : 'available';
      await supabase
        .from('hrms_assets')
        .update({ status: restored, updated_at: new Date().toISOString() })
        .eq('id', assetId)
        .eq('organization_id', orgId);
    }
    return data;
  }

  static async createAudit(scope: AssetScope, body: Json) {
    const orgId = requireOrg(scope);
    const title = str(body['title'], 200) ?? `Audit ${new Date().toISOString().slice(0, 10)}`;
    let assetsQ = supabase
      .from('hrms_assets')
      .select('id, asset_tag, name, category, location, status')
      .eq('organization_id', orgId)
      .eq('is_active', true);
    if (body['category'] && body['category'] !== 'all') assetsQ = assetsQ.eq('category', String(body['category']));
    if (body['location'] && body['location'] !== 'all') assetsQ = assetsQ.eq('location', String(body['location']));

    const { data: assets, error: aErr } = await assetsQ;
    if (aErr) throw new ServiceError(aErr.message, 500);

    const items = ((assets ?? []) as Array<Record<string, unknown>>).map((a) => ({
      asset_id: a['id'],
      asset_tag: a['asset_tag'],
      name: a['name'],
      category: a['category'],
      location: a['location'],
      result: 'pending',
      note: '',
      checked_at: null,
    }));

    const { data, error } = await supabase
      .from('hrms_asset_activities')
      .insert({
        organization_id: orgId,
        record_type: 'audit',
        title,
        status: 'open',
        notes: str(body['notes'], 500),
        details: { category: body['category'] ?? 'all', location: body['location'] ?? 'all', items },
        created_by: scope.actorId,
      })
      .select('*')
      .single();
    if (error) throw new ServiceError(error.message, 500);
    return data;
  }

  static async updateAudit(scope: AssetScope, auditId: string, body: Json) {
    const orgId = requireOrg(scope);
    const { data: existing } = await supabase
      .from('hrms_asset_activities')
      .select('*')
      .eq('id', auditId)
      .eq('organization_id', orgId)
      .eq('record_type', 'audit')
      .maybeSingle();
    if (!existing) throw new ServiceError('Audit not found', 404);

    const details = ((existing as { details?: Json }).details ?? {}) as Json;
    const items = Array.isArray(details['items']) ? (details['items'] as Array<Json>) : [];
    const updates = Array.isArray(body['items']) ? (body['items'] as Array<Json>) : [];
    if (updates.length > 0) {
      const byId = new Map(updates.map((u) => [String(u['asset_id']), u]));
      for (const item of items) {
        const upd = byId.get(String(item['asset_id']));
        if (upd) {
          item['result'] = String(upd['result'] ?? item['result']);
          item['note'] = str(upd['note'], 300) ?? '';
          item['checked_at'] = new Date().toISOString();
          item['checked_by'] = scope.actorId;
        }
      }
    }

    const close = body['status'] === 'completed';
    const { data, error } = await supabase
      .from('hrms_asset_activities')
      .update({
        status: close ? 'completed' : 'open',
        handled_by: close ? scope.actorId : (existing as { handled_by?: string | null }).handled_by ?? null,
        handled_at: close ? new Date().toISOString() : null,
        details: { ...details, items },
        updated_at: new Date().toISOString(),
      })
      .eq('id', auditId)
      .select('*')
      .single();
    if (error) throw new ServiceError(error.message, 500);
    return data;
  }

  static async getReport(scope: AssetScope, type: string) {
    let assetsQ = supabase
      .from('hrms_assets')
      .select('*, assignee:users!hrms_assets_assigned_to_user_id_fkey(id, name, email, department)')
      .eq('is_active', true)
      .order('category', { ascending: true });
    if (scope.organizationId) assetsQ = assetsQ.eq('organization_id', scope.organizationId);
    const { data: assetsRaw, error } = await assetsQ;
    if (error) throw new ServiceError(error.message, 500);

    const assets: Array<Record<string, unknown>> = ((assetsRaw ?? []) as Array<Record<string, unknown>>).map(
      (row): Record<string, unknown> => ({
        ...row,
        ...computeBookValue(row),
      }),
    );

    if (type === 'warranty-expiring') {
      const today = new Date().toISOString().slice(0, 10);
      const in60 = new Date(Date.now() + 60 * 86_400_000).toISOString().slice(0, 10);
      return assets.filter((a) => {
        const w = typeof a['warranty_expiry_date'] === 'string' ? a['warranty_expiry_date'] : '';
        return w && w >= today && w <= in60;
      });
    }
    if (type === 'recovery') {
      let q = supabase
        .from('hrms_asset_assignments')
        .select('*, asset:hrms_assets(asset_tag, name, category), employee:users!hrms_asset_assignments_employee_id_fkey(name, department)')
        .gt('damage_amount', 0)
        .order('returned_at', { ascending: false });
      if (scope.organizationId) q = q.eq('organization_id', scope.organizationId);
      const { data } = await q;
      return data ?? [];
    }
    if (type === 'by-category') {
      const grouped = new Map<string, { category: string; count: number; available: number; assigned: number; total_cost: number; book_value: number }>();
      for (const a of assets) {
        const cat = String(a['category'] ?? 'Other');
        const entry = grouped.get(cat) ?? { category: cat, count: 0, available: 0, assigned: 0, total_cost: 0, book_value: 0 };
        entry.count += 1;
        if (a['status'] === 'available') entry.available += 1;
        if (a['status'] === 'assigned' || a['status'] === 'pending_acknowledgement') entry.assigned += 1;
        entry.total_cost = round2(entry.total_cost + num(a['purchase_cost'], 0));
        entry.book_value = round2(entry.book_value + num(a['book_value'], 0));
        grouped.set(cat, entry);
      }
      return [...grouped.values()];
    }
    return assets;
  }

  /** Used by offboarding clearance checks. */
  static async getUnreturnedForEmployee(orgId: string, employeeId: string) {
    const { data } = await supabase
      .from('hrms_asset_assignments')
      .select('id, asset_id, assigned_at, ack_status, asset:hrms_assets(asset_tag, name, category, serial_number)')
      .eq('organization_id', orgId)
      .eq('employee_id', employeeId)
      .eq('status', 'active');
    return data ?? [];
  }

  // -------------------------------------------------------------------------
  // Employee Self-Service (/api/ess/assets)
  // -------------------------------------------------------------------------
  static async getMyAssets(scope: AssetScope) {
    const orgId = requireOrg(scope);
    const { data, error } = await supabase
      .from('hrms_asset_assignments')
      .select('*, asset:hrms_assets(id, asset_tag, name, category, brand, model, serial_number, status, condition, warranty_expiry_date)')
      .eq('organization_id', orgId)
      .eq('employee_id', scope.actorId)
      .order('assigned_at', { ascending: false });
    if (error) throw new ServiceError(error.message, 500);
    const config = await HrmsAssetService.getConfig(orgId);
    return {
      assignments: data ?? [],
      aup_text: typeof config['aup_text'] === 'string' ? config['aup_text'] : '',
    };
  }

  static async acknowledgeAssignment(scope: AssetScope, assignmentId: string, body: Json) {
    const orgId = requireOrg(scope);
    const { data: existing } = await supabase
      .from('hrms_asset_assignments')
      .select('*')
      .eq('id', assignmentId)
      .eq('organization_id', orgId)
      .eq('employee_id', scope.actorId)
      .maybeSingle();
    if (!existing) throw new ServiceError('Assignment not found', 404);

    const disputed = body['disputed'] === true;
    const now = new Date().toISOString();
    const { data, error } = await supabase
      .from('hrms_asset_assignments')
      .update({
        ack_status: disputed ? 'disputed' : 'acknowledged',
        ack_at: now,
        ack_note: str(body['note'], 500),
        updated_at: now,
      })
      .eq('id', assignmentId)
      .select('*')
      .single();
    if (error) throw new ServiceError(error.message, 500);

    if (!disputed) {
      await supabase
        .from('hrms_assets')
        .update({ status: 'assigned', updated_at: now })
        .eq('id', (existing as { asset_id: string }).asset_id)
        .eq('organization_id', orgId);
    }

    await HrmsAssetService.logHistory({
      orgId,
      assetId: (existing as { asset_id: string }).asset_id,
      employeeId: scope.actorId,
      title: disputed ? 'Asset acknowledgement disputed' : 'Asset acknowledged by employee',
      notes: str(body['note'], 400),
      actorId: scope.actorId,
    });
    return data;
  }

  static async getMyRequests(scope: AssetScope) {
    const orgId = requireOrg(scope);
    const { data, error } = await supabase
      .from('hrms_asset_activities')
      .select('*, asset:hrms_assets(id, asset_tag, name)')
      .eq('organization_id', orgId)
      .eq('record_type', 'request')
      .eq('employee_id', scope.actorId)
      .order('created_at', { ascending: false });
    if (error) throw new ServiceError(error.message, 500);
    return data ?? [];
  }

  static async createMyRequest(scope: AssetScope, body: Json) {
    const orgId = requireOrg(scope);
    const title = str(body['title'], 200);
    if (!title) throw new ServiceError('Describe the asset or issue', 400);

    const { data, error } = await supabase
      .from('hrms_asset_activities')
      .insert({
        organization_id: orgId,
        record_type: 'request',
        asset_id: str(body['asset_id'], 64),
        employee_id: scope.actorId,
        title,
        status: 'pending_asset_team',
        priority: pick(body['priority'], ['low', 'medium', 'high', 'urgent'] as const, 'medium'),
        notes: str(body['notes'], 1000),
        details: {
          request_type: str(body['request_type'], 40) ?? 'new',
          category: str(body['category'], 80),
        },
        created_by: scope.actorId,
      })
      .select('*')
      .single();
    if (error) throw new ServiceError(error.message, 500);
    return data;
  }
}

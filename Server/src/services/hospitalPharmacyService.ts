/**
 * Hospital Management (HMS) -- Pharmacy / Inventory service.
 *
 * Two rules drive everything in here:
 *
 *  1. STOCK IS A LEDGER. `hms_stock_movements` is append-only with a SIGNED
 *     quantity; `hms_inventory_batches.quantity_on_hand` is only a running
 *     cache of that ledger. The two must never diverge, so every single stock
 *     change goes through `applyStockChange()` -- the one private helper that
 *     writes the movement row AND updates the batch (and rolls the batch back
 *     if the movement insert fails).
 *
 *  2. DISPENSING IS FEFO. Batches are consumed first-expiry-first-out, served
 *     by `idx_hms_inventory_batches_fefo (organization_id, item_id, expiry_date)
 *     WHERE quantity_on_hand > 0`. Availability is verified across every
 *     requested item BEFORE a single row is written, so a short dispense
 *     changes nothing at all.
 *
 * Every query is tenant-scoped on organization_id and list endpoints are
 * paginated. Stock levels for a page of items come from the trigger-maintained
 * rollup on `hms_inventory_items` (migration 098) in the SAME query as the
 * items -- never a second pass over batches, and never one query per item.
 * Those rollup columns are derived data owned by the trigger: this service
 * reads them and never writes them.
 */

import { round2, roundRate, sanitizeSearch, resolvePage, paginate, ServiceError } from '../utils/serviceHelpers.js';
import { supabase } from '../config/database.js';
import { HospitalBillingService } from './hospitalBillingService.js';
import type {
  HmsInventoryBatch,
  HmsInventoryCategory,
  HmsInventoryItem,
  HmsInventoryItemWithStock,
  HmsMovementType,
  HmsPaginatedResult,
  HmsStockMovement,
  HmsStockStatus,
} from '../types/hospital.js';

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

/** Carries the HTTP status the controller should surface. */
export class PharmacyServiceError extends ServiceError {
  constructor(message: string, statusCode = 400, details?: unknown) {
    super(message, statusCode, details);
    this.name = 'PharmacyServiceError';
  }
}

// ---------------------------------------------------------------------------
// Tenant scope
// ---------------------------------------------------------------------------

export interface HospitalScope {
  /** `null` only for an administrator who passed no explicit organizationId. */
  organizationId: string | null;
  actorId: string;
}

/**
 * `administrator` may target one organization explicitly (and sees every
 * tenant when it passes none). Everybody else is pinned to their own org.
 */
export function resolveHospitalScope(
  userRole: string | undefined,
  userId: string,
  userOrganizationId: string | undefined,
  requestedOrganizationId?: unknown
): HospitalScope {
  if (userRole === 'administrator') {
    const requested =
      typeof requestedOrganizationId === 'string' && requestedOrganizationId.trim().length > 0
        ? requestedOrganizationId.trim()
        : null;
    return { organizationId: requested, actorId: userId };
  }
  return { organizationId: userOrganizationId || userId, actorId: userId };
}

/** True when the database has not had migration 103 run on it. */
export function isCounterMissing(error: { code?: string }): boolean {
  return ['PGRST202', 'PGRST204', 'PGRST205', '42703', '42883', '42P01'].includes(error.code ?? '');
}

export function counterMissingError(): PharmacyServiceError {
  return new PharmacyServiceError(
    'This needs a database update first: run 103_hospital_pharmacy_counter.sql in Supabase.',
    503
  );
}

export function requireOrganizationId(scope: HospitalScope): string {
  if (!scope.organizationId) {
    throw new PharmacyServiceError('organizationId is required for this operation', 400);
  }
  return scope.organizationId;
}

// ---------------------------------------------------------------------------
// Small shared helpers
// ---------------------------------------------------------------------------

/** PostgREST caps a single response; aggregates page through in these chunks. */
const FETCH_CHUNK = 1000;

const ITEM_CATEGORIES: readonly HmsInventoryCategory[] = [
  'medicine',
  'equipment',
  'supplies',
  'consumables',
  'other',
];

/** Pickers and stock reports need every row, and the database returns up to this many at once. */
const MAX_STOCK_ROWS = 1000;

const DRUG_SCHEDULES: readonly string[] = ['none', 'H', 'H1', 'X'];

const MOVEMENT_TYPES: readonly HmsMovementType[] = [
  'purchase',
  'dispense',
  'return',
  'adjustment',
  'expiry_writeoff',
  'transfer',
];

const ITEM_SORT_COLUMNS: readonly string[] = [
  'name',
  'category',
  'reorder_level',
  // Rollup columns from migration 098, both index-served.
  'total_quantity',
  'nearest_expiry',
  'created_at',
  'updated_at',
];

export interface PageInput {
  page?: number | string | undefined;
  limit?: number | string | undefined;
}

interface ResolvedPage {
  page: number;
  limit: number;
  from: number;
  to: number;
}

/** numeric(12,2) arithmetic: keep two decimals so float noise cannot drift. */
function toNumber(value: unknown, fallback = 0): number {
  if (value === null || value === undefined || value === '') return fallback;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Strip characters that would otherwise act as wildcards / PostgREST syntax. */
function deriveBatchStatus(quantityOnHand: number, expiryDate: string | null): HmsStockStatus {
  if (quantityOnHand <= 0) return 'out_of_stock';
  if (expiryDate && expiryDate < todayIso()) return 'expired';
  return 'in_stock';
}

// ---------------------------------------------------------------------------
// Inputs / outputs
// ---------------------------------------------------------------------------

export interface InventoryItemWriteInput {
  name?: string;
  sku?: string | null;
  category?: string;
  composition?: string | null;
  manufacturer?: string | null;
  unit?: string;
  units_per_strip?: number | null;
  strips_per_box?: number | null;
  reorder_level?: number;
  hsn_code?: string | null;
  gst_rate?: number;
  barcode?: string | null;
  rack_location?: string | null;
  schedule_type?: string;
  is_prescription_required?: boolean;
  is_active?: boolean;
}

export interface ListItemsFilters extends PageInput {
  search?: unknown;
  category?: unknown;
  isActive?: unknown;
  prescriptionRequired?: unknown;
  stockStatus?: unknown;
  sortBy?: unknown;
  sortOrder?: unknown;
}

export interface ReceiveStockInput {
  item_id?: string;
  batch_number?: string;
  expiry_date?: string | null;
  quantity?: number;
  cost_price?: number;
  mrp?: number;
  supplier?: string | null;
  received_on?: string | null;
  notes?: string | null;
  confirm_below_cost?: boolean;
}

export interface DispenseLineInput {
  item_id?: string;
  quantity?: number;
}

export interface DispenseInput {
  patient_id?: string | null;
  prescription_id?: string | null;
  items?: DispenseLineInput[];
  notes?: string | null;
}

export interface StockAdjustInput {
  batch_id?: string;
  /** Signed: positive adds, negative removes. Must not be zero. */
  quantity?: number;
  notes?: string;
  unit_price?: number;
  /** Records the change as an expiry write-off instead of an adjustment. */
  is_expired?: boolean;
}

export interface ListMovementsFilters extends PageInput {
  itemId?: unknown;
  batchId?: unknown;
  movementType?: unknown;
  from?: unknown;
  to?: unknown;
}

export interface HmsDispenseAllocation {
  item_id: string;
  item_name: string;
  batch_id: string;
  batch_number: string;
  expiry_date: string | null;
  /** Positive number of units taken out of this batch. */
  quantity: number;
  unit_price: number;
  line_value: number;
  movement_id: string;
}

export interface HmsDispenseResult {
  patient_id: string | null;
  prescription_id: string | null;
  allocations: HmsDispenseAllocation[];
  total_quantity: number;
  total_value: number;
  prescription_items_marked: number;
  is_partially_dispensed?: boolean;
  invoice_id?: string | null;
  invoice_no?: string | null;
}

export interface HmsItemWithBatches extends HmsInventoryItemWithStock {
  batches: HmsInventoryBatch[];
}

export interface HmsExpiringBatch extends HmsInventoryBatch {
  item_name: string | null;
  item_sku: string | null;
  item_unit: string | null;
  days_to_expiry: number | null;
}

/**
 * An item row as it comes back from Postgres. `total_quantity`, `batch_count`
 * and `nearest_expiry` are the rollup columns added by migration 098 and kept
 * current by trg_hms_batch_stock_rollup. They are DERIVED: this service reads
 * them and never writes them. They are optional here only so the code degrades
 * to zeroes rather than NaN if read against a database without 098 applied.
 */
interface InventoryItemRow extends HmsInventoryItem {
  total_quantity?: number | string | null;
  batch_count?: number | string | null;
  nearest_expiry?: string | null;
}

interface StockChangeInput {
  organizationId: string;
  batchId: string;
  /** Signed, non-zero. */
  delta: number;
  movementType: HmsMovementType;
  performedBy: string | null;
  unitPrice?: number;
  referenceType?: string | null;
  referenceId?: string | null;
  patientId?: string | null;
  notes?: string | null;
}

interface StockChangeResult {
  batch: HmsInventoryBatch;
  movement: HmsStockMovement;
  previousQuantity: number;
  newQuantity: number;
}

interface FefoBatch {
  id: string;
  item_id: string;
  batch_number: string;
  expiry_date: string | null;
  quantity_on_hand: number;
  mrp: number;
}

/**
 * Turns a stored item row into the `HmsInventoryItemWithStock` contract. The
 * three stock figures come straight off the row (migration 098's rollup);
 * only `stock_status` is derived, because it depends on today's date and on
 * reorder_level, which is a per-item policy rather than a stock fact.
 */
function withStockStatus(row: InventoryItemRow): HmsInventoryItemWithStock {
  const totalQuantity = round2(toNumber(row.total_quantity));
  const batchCount = Math.max(0, Math.floor(toNumber(row.batch_count)));
  const nearestExpiry = row.nearest_expiry ?? null;
  const reorderLevel = toNumber(row.reorder_level);

  let stockStatus: HmsStockStatus;
  if (totalQuantity <= 0) {
    stockStatus = 'out_of_stock';
  } else if (nearestExpiry && nearestExpiry < todayIso()) {
    stockStatus = 'expired';
  } else if (reorderLevel > 0 && totalQuantity <= reorderLevel) {
    stockStatus = 'low_stock';
  } else {
    stockStatus = 'in_stock';
  }

  return {
    ...(row as HmsInventoryItem),
    total_quantity: totalQuantity,
    batch_count: batchCount,
    nearest_expiry: nearestExpiry,
    stock_status: stockStatus,
  };
}

// ---------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------

const MEDICINE_PAGE_SIZE = 1000;

export type HmsPrescribableMedicine = Pick<
  HmsInventoryItem,
  'id' | 'name' | 'unit' | 'reorder_level'
> & { total_quantity: number };

/** Turns a refused item write into something the person can act on. */
function itemWriteError(error: { code?: string; message: string }): unknown {
  if (error.code === '23505') {
    return new PharmacyServiceError(
      error.message.includes('barcode')
        ? 'Another medicine already uses that barcode'
        : 'An inventory item with that name or SKU already exists',
      409
    );
  }
  return isCounterMissing(error) ? counterMissingError() : error;
}

export class HospitalPharmacyService {
  // -------------------------------------------------------------------------
  // THE stock mutator. Nothing in this module touches quantity_on_hand or
  // hms_stock_movements except through here.
  // -------------------------------------------------------------------------
  private static async applyStockChange(input: StockChangeInput): Promise<StockChangeResult> {
    const quantity = round2(toNumber(input.delta));
    if (quantity === 0) {
      // Mirrors CHECK (quantity <> 0) on hms_stock_movements.
      throw new PharmacyServiceError('Stock movement quantity must not be zero', 400);
    }

    const { data: batchRow, error: readError } = await supabase
      .from('hms_inventory_batches')
      .select('id, organization_id, item_id, batch_number, expiry_date, quantity_on_hand')
      .eq('id', input.batchId)
      .eq('organization_id', input.organizationId)
      .maybeSingle();

    if (readError) throw readError;
    if (!batchRow) throw new PharmacyServiceError('Inventory batch not found', 404);

    const batchNumber = String(batchRow.batch_number);
    const expiryDate = (batchRow.expiry_date as string | null) ?? null;
    const previousQuantity = round2(toNumber(batchRow.quantity_on_hand));
    const newQuantity = round2(previousQuantity + quantity);

    // Verify availability up front: the DB CHECK would reject a negative, but
    // a clean 409 beats a constraint violation bubbling up as a 500.
    if (newQuantity < 0) {
      throw new PharmacyServiceError(
        `Insufficient stock in batch ${batchNumber}: ${previousQuantity} on hand, ${Math.abs(quantity)} requested`,
        409
      );
    }

    // Optimistic concurrency: this update only lands if nobody moved the batch
    // between the read above and this write.
    const { data: updatedBatch, error: updateError } = await supabase
      .from('hms_inventory_batches')
      .update({
        quantity_on_hand: newQuantity,
        status: deriveBatchStatus(newQuantity, expiryDate),
        updated_at: new Date().toISOString(),
      })
      .eq('id', input.batchId)
      .eq('organization_id', input.organizationId)
      .eq('quantity_on_hand', previousQuantity)
      .select('*')
      .maybeSingle();

    if (updateError) {
      if (updateError.code === '23514') {
        throw new PharmacyServiceError(
          `Stock change rejected: batch ${batchNumber} would go negative`,
          409
        );
      }
      throw updateError;
    }
    if (!updatedBatch) {
      throw new PharmacyServiceError(
        `Batch ${batchNumber} was modified concurrently; please retry`,
        409
      );
    }

    // Re-check the row the DB actually returned before trusting the change.
    const confirmedQuantity = round2(toNumber(updatedBatch.quantity_on_hand));
    if (confirmedQuantity < 0) {
      await HospitalPharmacyService.restoreBatchQuantity(
        input.organizationId,
        input.batchId,
        confirmedQuantity,
        previousQuantity,
        expiryDate
      );
      throw new PharmacyServiceError(
        `Stock change rejected: batch ${batchNumber} would go negative`,
        409
      );
    }

    const { data: movement, error: movementError } = await supabase
      .from('hms_stock_movements')
      .insert({
        organization_id: input.organizationId,
        item_id: batchRow.item_id,
        batch_id: input.batchId,
        movement_type: input.movementType,
        quantity,
        unit_price: roundRate(input.unitPrice),
        reference_type: input.referenceType ?? null,
        reference_id: input.referenceId ?? null,
        patient_id: input.patientId ?? null,
        notes: input.notes ?? null,
        performed_by: input.performedBy,
      })
      .select('*')
      .single();

    if (movementError) {
      // The ledger is the source of truth: a batch update with no movement row
      // behind it is corruption, so undo the cache write.
      await HospitalPharmacyService.restoreBatchQuantity(
        input.organizationId,
        input.batchId,
        confirmedQuantity,
        previousQuantity,
        expiryDate
      );
      throw movementError;
    }

    return {
      batch: updatedBatch as unknown as HmsInventoryBatch,
      movement: movement as unknown as HmsStockMovement,
      previousQuantity,
      newQuantity: confirmedQuantity,
    };
  }

  /** Compensating write used when the ledger insert fails. */
  private static async restoreBatchQuantity(
    organizationId: string,
    batchId: string,
    currentQuantity: number,
    targetQuantity: number,
    expiryDate: string | null
  ): Promise<void> {
    try {
      await supabase
        .from('hms_inventory_batches')
        .update({
          quantity_on_hand: targetQuantity,
          status: deriveBatchStatus(targetQuantity, expiryDate),
          updated_at: new Date().toISOString(),
        })
        .eq('id', batchId)
        .eq('organization_id', organizationId)
        .eq('quantity_on_hand', currentQuantity);
    } catch (error) {
      console.error('[HospitalPharmacyService] failed to roll back batch quantity', {
        batchId,
        targetQuantity,
        error,
      });
    }
  }

  private static buildItemPayload(
    input: InventoryItemWriteInput,
    requireName: boolean
  ): Record<string, unknown> {
    const payload: Record<string, unknown> = {};

    if (input.name !== undefined) {
      const name = String(input.name).trim();
      if (!name) throw new PharmacyServiceError('name is required', 400);
      payload['name'] = name;
    } else if (requireName) {
      throw new PharmacyServiceError('name is required', 400);
    }

    if (input.category !== undefined) {
      const category = String(input.category);
      if (!ITEM_CATEGORIES.includes(category as HmsInventoryCategory)) {
        throw new PharmacyServiceError(
          `category must be one of: ${ITEM_CATEGORIES.join(', ')}`,
          400
        );
      }
      payload['category'] = category;
    }

    if (input.sku !== undefined) {
      payload['sku'] = input.sku === null ? null : String(input.sku).trim() || null;
    }
    if (input.composition !== undefined) payload['composition'] = input.composition ?? null;
    if (input.manufacturer !== undefined) payload['manufacturer'] = input.manufacturer ?? null;
    if (input.unit !== undefined) payload['unit'] = String(input.unit).trim() || 'unit';
    if (input.hsn_code !== undefined) payload['hsn_code'] = input.hsn_code ?? null;
    if (input.barcode !== undefined) payload['barcode'] = String(input.barcode ?? '').trim() || null;
    if (input.rack_location !== undefined) {
      payload['rack_location'] = String(input.rack_location ?? '').trim() || null;
    }
    if (input.schedule_type !== undefined) {
      if (!DRUG_SCHEDULES.includes(input.schedule_type)) {
        throw new PharmacyServiceError(`schedule_type must be one of: ${DRUG_SCHEDULES.join(', ')}`, 400);
      }
      payload['schedule_type'] = input.schedule_type;
    }
    if (input.is_prescription_required !== undefined) {
      payload['is_prescription_required'] = Boolean(input.is_prescription_required);
    }
    if (input.is_active !== undefined) payload['is_active'] = Boolean(input.is_active);

    if (input.units_per_strip !== undefined) {
      const value =
        input.units_per_strip === null ? null : Math.floor(toNumber(input.units_per_strip));
      if (value !== null && value <= 0) {
        throw new PharmacyServiceError('units_per_strip must be greater than 0', 400);
      }
      payload['units_per_strip'] = value;
    }
    if (input.strips_per_box !== undefined) {
      const value =
        input.strips_per_box === null ? null : Math.floor(toNumber(input.strips_per_box));
      if (value !== null && value <= 0) {
        throw new PharmacyServiceError('strips_per_box must be greater than 0', 400);
      }
      payload['strips_per_box'] = value;
    }
    if (input.reorder_level !== undefined) {
      const value = round2(toNumber(input.reorder_level));
      if (value < 0) throw new PharmacyServiceError('reorder_level cannot be negative', 400);
      payload['reorder_level'] = value;
    }
    if (input.gst_rate !== undefined) {
      const value = round2(toNumber(input.gst_rate));
      if (value < 0 || value > 100) {
        throw new PharmacyServiceError('gst_rate must be between 0 and 100', 400);
      }
      payload['gst_rate'] = value;
    }

    return payload;
  }

  // -------------------------------------------------------------------------
  // Item master
  // -------------------------------------------------------------------------

  /**
   * What a prescriber picks from: names and stock only. Separate from
   * listItems so writing a prescription needs no pharmacy access.
   */
  static async listMedicines(scope: HospitalScope): Promise<HmsPrescribableMedicine[]> {
    const medicines: HmsPrescribableMedicine[] = [];

    for (;;) {
      let query = supabase
        .from('hms_inventory_items')
        .select('id, name, unit, total_quantity, reorder_level')
        .eq('is_active', true);

      if (scope.organizationId) query = query.eq('organization_id', scope.organizationId);

      // The API returns at most 1,000 rows, and a pharmacy can stock more.
      const { data, error } = await query
        .order('name')
        .order('id')
        .range(medicines.length, medicines.length + MEDICINE_PAGE_SIZE - 1);
      if (error) throw error;

      medicines.push(...((data ?? []) as HmsPrescribableMedicine[]));
      if ((data?.length ?? 0) < MEDICINE_PAGE_SIZE) return medicines;
    }
  }

  /**
   * Paginated item list carrying current total stock, batch count and nearest
   * expiry. ONE query, whatever the page size: migration 098 keeps the rollup
   * on the item row, so there is no second pass over batches and no N+1.
   */
  static async listItems(
    scope: HospitalScope,
    filters: ListItemsFilters
  ): Promise<HmsPaginatedResult<HmsInventoryItemWithStock>> {
    const page = resolvePage(filters, MAX_STOCK_ROWS);

    const sortByRaw = typeof filters.sortBy === 'string' ? filters.sortBy : 'name';
    const sortBy = ITEM_SORT_COLUMNS.includes(sortByRaw) ? sortByRaw : 'name';
    const ascending = String(filters.sortOrder ?? 'asc').toLowerCase() !== 'desc';

    let query = supabase.from('hms_inventory_items').select('*', { count: 'exact' });

    if (scope.organizationId) query = query.eq('organization_id', scope.organizationId);

    if (filters.category !== undefined && filters.category !== null && filters.category !== '') {
      query = query.eq('category', String(filters.category));
    }
    if (filters.isActive !== undefined && filters.isActive !== null && filters.isActive !== '') {
      query = query.eq('is_active', String(filters.isActive) === 'true');
    }
    if (
      filters.prescriptionRequired !== undefined &&
      filters.prescriptionRequired !== null &&
      filters.prescriptionRequired !== ''
    ) {
      query = query.eq('is_prescription_required', String(filters.prescriptionRequired) === 'true');
    }

    // Filtering by stock status has to reproduce exactly the precedence
    // withStockStatus() applies when it derives the value for display
    // (out_of_stock > expired > low_stock > in_stock), or the filter would
    // disagree with the badge beside it. Every branch is expressible against
    // migration 098's columns, so this stays one database query.
    if (
      filters.stockStatus !== undefined &&
      filters.stockStatus !== null &&
      filters.stockStatus !== '' &&
      String(filters.stockStatus) !== 'all'
    ) {
      const today = todayIso();
      const notExpired = `nearest_expiry.is.null,nearest_expiry.gte.${today}`;

      switch (String(filters.stockStatus)) {
        case 'out_of_stock':
          query = query.lte('total_quantity', 0);
          break;
        case 'expired':
          query = query.gt('total_quantity', 0).lt('nearest_expiry', today);
          break;
        case 'low_stock':
          query = query.gt('total_quantity', 0).or(notExpired).eq('is_low_stock', true);
          break;
        case 'in_stock':
          query = query.gt('total_quantity', 0).or(notExpired).eq('is_low_stock', false);
          break;
        default:
          // Unknown value: ignore rather than silently returning nothing.
          break;
      }
    }

    const search = sanitizeSearch(filters.search);
    // Served by idx_hms_inventory_items_name_trgm (gin trigram).
    if (search) query = query.ilike('name', `%${search}%`);

    // idx_hms_inventory_items_org_name, _reorder (total_quantity) and
    // _nearest_expiry all lead with organization_id, so these sorts are
    // index-served; created_at / updated_at fall back to a sort.
    query = query.order(sortBy, { ascending }).range(page.from, page.to);

    const { data, error, count } = await query;
    if (error) throw error;

    const items = (data ?? []) as unknown as InventoryItemRow[];
    return paginate(items.map(withStockStatus), count ?? 0, page);
  }

  /** One item plus every batch, in a single embedded select. */
  static async getItemById(scope: HospitalScope, itemId: string): Promise<HmsItemWithBatches> {
    let query = supabase
      .from('hms_inventory_items')
      .select('*, batches:hms_inventory_batches(*)')
      .eq('id', itemId);

    if (scope.organizationId) query = query.eq('organization_id', scope.organizationId);

    const { data, error } = await query.maybeSingle();
    if (error) throw error;
    if (!data) throw new PharmacyServiceError('Inventory item not found', 404);

    const row = data as unknown as InventoryItemRow & { batches?: HmsInventoryBatch[] };
    const batches = (row.batches ?? []).slice().sort((a, b) => {
      // FEFO order, NULL expiry last.
      if (a.expiry_date === b.expiry_date) return a.batch_number.localeCompare(b.batch_number);
      if (!a.expiry_date) return 1;
      if (!b.expiry_date) return -1;
      return a.expiry_date < b.expiry_date ? -1 : 1;
    });

    const { batches: _embedded, ...item } = row;
    void _embedded;

    return { ...withStockStatus(item as InventoryItemRow), batches };
  }

  static async createItem(
    scope: HospitalScope,
    input: InventoryItemWriteInput
  ): Promise<HmsInventoryItem> {
    const organizationId = requireOrganizationId(scope);
    const payload = HospitalPharmacyService.buildItemPayload(input, true);

    const { data, error } = await supabase
      .from('hms_inventory_items')
      .insert({ ...payload, organization_id: organizationId })
      .select('*')
      .single();

    if (error) {
      throw itemWriteError(error);
    }
    return data as unknown as HmsInventoryItem;
  }

  static async updateItem(
    scope: HospitalScope,
    itemId: string,
    input: InventoryItemWriteInput
  ): Promise<HmsInventoryItem> {
    const payload = HospitalPharmacyService.buildItemPayload(input, false);
    if (Object.keys(payload).length === 0) {
      throw new PharmacyServiceError('No updatable fields supplied', 400);
    }

    let query = supabase
      .from('hms_inventory_items')
      .update({ ...payload, updated_at: new Date().toISOString() })
      .eq('id', itemId);

    if (scope.organizationId) query = query.eq('organization_id', scope.organizationId);

    const { data, error } = await query.select('*').maybeSingle();
    if (error) {
      throw itemWriteError(error);
    }
    if (!data) throw new PharmacyServiceError('Inventory item not found', 404);
    return data as unknown as HmsInventoryItem;
  }

  /** Soft delete -- stock history must survive. */
  static async deactivateItem(scope: HospitalScope, itemId: string): Promise<HmsInventoryItem> {
    let query = supabase
      .from('hms_inventory_items')
      .update({ is_active: false, updated_at: new Date().toISOString() })
      .eq('id', itemId);

    if (scope.organizationId) query = query.eq('organization_id', scope.organizationId);

    const { data, error } = await query.select('*').maybeSingle();
    if (error) throw error;
    if (!data) throw new PharmacyServiceError('Inventory item not found', 404);
    return data as unknown as HmsInventoryItem;
  }

  /**
   * Items at or below their reorder level, worst shortfall first.
   *
   * Both the filter and the ordering are stored generated columns
   * (`is_low_stock`, `stock_deficit`) added by migration 098, precisely so the
   * database can do this work: one query, filtered, sorted and paged by
   * Postgres, served by idx_hms_inventory_items_low_stock. Nothing is loaded
   * that the caller did not ask for, and the ordering is correct across page
   * boundaries rather than only within a page.
   *
   * Requires migration 098. Without it this query errors on the unknown
   * column rather than silently returning the wrong rows.
   */
  static async getLowStockItems(
    scope: HospitalScope,
    filters: PageInput
  ): Promise<HmsPaginatedResult<HmsInventoryItemWithStock>> {
    const page = resolvePage(filters, MAX_STOCK_ROWS);

    let query = supabase
      .from('hms_inventory_items')
      .select('*', { count: 'exact' })
      .eq('is_active', true)
      .eq('is_low_stock', true)
      .order('stock_deficit', { ascending: false })
      .order('name', { ascending: true })
      .range(page.from, page.from + page.limit - 1);

    if (scope.organizationId) query = query.eq('organization_id', scope.organizationId);

    const { data, error, count } = await query;
    if (error) throw error;

    const rows = ((data ?? []) as unknown as InventoryItemRow[]).map(withStockStatus);
    return paginate(rows, count ?? rows.length, page);
  }

  // -------------------------------------------------------------------------
  // Batches
  // -------------------------------------------------------------------------

  /**
   * Batches with stock left that expire on or before `today + days`. Already
   * expired batches still holding stock are included -- they are exactly what
   * needs writing off. Served by idx_hms_inventory_batches_expiry.
   */
  static async getExpiringBatches(
    scope: HospitalScope,
    days: unknown,
    filters: PageInput
  ): Promise<HmsPaginatedResult<HmsExpiringBatch>> {
    const page = resolvePage(filters, MAX_STOCK_ROWS);
    const parsedDays = Number(days);
    const windowDays = Number.isFinite(parsedDays) && parsedDays >= 0 ? Math.floor(parsedDays) : 90;

    const cutoff = new Date();
    cutoff.setUTCDate(cutoff.getUTCDate() + windowDays);
    const cutoffIso = cutoff.toISOString().slice(0, 10);

    let query = supabase
      .from('hms_inventory_batches')
      .select('*, item:hms_inventory_items(id, name, sku, unit)', { count: 'exact' })
      .gt('quantity_on_hand', 0)
      .not('expiry_date', 'is', null)
      .lte('expiry_date', cutoffIso)
      .order('expiry_date', { ascending: true, nullsFirst: false })
      .range(page.from, page.to);

    if (scope.organizationId) query = query.eq('organization_id', scope.organizationId);

    const { data, error, count } = await query;
    if (error) throw error;

    const todayMs = Date.parse(`${todayIso()}T00:00:00.000Z`);

    const rows = ((data ?? []) as unknown as Array<
      HmsInventoryBatch & {
        item?: { id: string; name: string; sku: string | null; unit: string } | null;
      }
    >).map((row) => {
      const { item, ...batch } = row;
      const expiryMs = batch.expiry_date ? Date.parse(`${batch.expiry_date}T00:00:00.000Z`) : NaN;
      const expiring: HmsExpiringBatch = {
        ...batch,
        item_name: item?.name ?? null,
        item_sku: item?.sku ?? null,
        item_unit: item?.unit ?? null,
        days_to_expiry: Number.isFinite(expiryMs)
          ? Math.round((expiryMs - todayMs) / 86400000)
          : null,
      };
      return expiring;
    });

    return paginate(rows, count ?? 0, page);
  }

  /**
   * Receive stock. A new batch is created at zero and then filled through the
   * ledger helper, so the `purchase` movement and the quantity always arrive
   * together.
   */
  static async receiveStock(
    scope: HospitalScope,
    input: ReceiveStockInput
  ): Promise<{ batch: HmsInventoryBatch; movement: HmsStockMovement }> {
    const organizationId = requireOrganizationId(scope);

    const itemId = typeof input.item_id === 'string' ? input.item_id.trim() : '';
    if (!itemId) throw new PharmacyServiceError('item_id is required', 400);

    const batchNumber = typeof input.batch_number === 'string' ? input.batch_number.trim() : '';
    if (!batchNumber) throw new PharmacyServiceError('batch_number is required', 400);

    const quantity = round2(toNumber(input.quantity));
    if (quantity <= 0) throw new PharmacyServiceError('quantity must be greater than 0', 400);

    const costPrice = roundRate(input.cost_price);
    const mrp = roundRate(input.mrp);
    if (costPrice < 0 || mrp < 0) {
      throw new PharmacyServiceError('cost_price and mrp cannot be negative', 400);
    }
    if (costPrice > 0 && mrp > 0 && mrp < costPrice && !input.confirm_below_cost) {
      throw new PharmacyServiceError(
        `MRP (₹${mrp}) is lower than cost price (₹${costPrice}). Please double-check pricing or confirm selling below cost.`,
        400
      );
    }

    const { data: item, error: itemError } = await supabase
      .from('hms_inventory_items')
      .select('id, name, is_active')
      .eq('id', itemId)
      .eq('organization_id', organizationId)
      .maybeSingle();
    if (itemError) throw itemError;
    if (!item) throw new PharmacyServiceError('Inventory item not found', 404);

    const expiryDate =
      typeof input.expiry_date === 'string' && input.expiry_date.trim().length > 0
        ? input.expiry_date.trim()
        : null;

    const { data: existingBatch, error: existingError } = await supabase
      .from('hms_inventory_batches')
      .select('id')
      .eq('organization_id', organizationId)
      .eq('item_id', itemId)
      .eq('batch_number', batchNumber)
      .maybeSingle();
    if (existingError) throw existingError;

    let batchId: string;

    if (existingBatch) {
      batchId = String(existingBatch.id);
      // Refresh the commercial fields a re-receipt can legitimately change.
      const refresh: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (expiryDate !== null) refresh['expiry_date'] = expiryDate;
      if (input.cost_price !== undefined) refresh['cost_price'] = costPrice;
      if (input.mrp !== undefined) refresh['mrp'] = mrp;
      if (input.supplier !== undefined) refresh['supplier'] = input.supplier ?? null;

      const { error: refreshError } = await supabase
        .from('hms_inventory_batches')
        .update(refresh)
        .eq('id', batchId)
        .eq('organization_id', organizationId);
      if (refreshError) throw refreshError;
    } else {
      const { data: created, error: createError } = await supabase
        .from('hms_inventory_batches')
        .insert({
          organization_id: organizationId,
          item_id: itemId,
          batch_number: batchNumber,
          expiry_date: expiryDate,
          quantity_on_hand: 0,
          cost_price: costPrice,
          mrp,
          supplier: input.supplier ?? null,
          received_on: input.received_on ?? todayIso(),
          status: 'out_of_stock',
        })
        .select('id')
        .single();

      if (createError) {
        if (createError.code === '23505') {
          throw new PharmacyServiceError('That batch number already exists for this item', 409);
        }
        throw createError;
      }
      batchId = String(created.id);
    }

    const result = await HospitalPharmacyService.applyStockChange({
      organizationId,
      batchId,
      delta: quantity,
      movementType: 'purchase',
      unitPrice: costPrice,
      referenceType: 'purchase',
      notes: input.notes ?? null,
      performedBy: scope.actorId,
    });

    return { batch: result.batch, movement: result.movement };
  }

  // -------------------------------------------------------------------------
  // Dispensing (FEFO)
  // -------------------------------------------------------------------------

  static async dispense(scope: HospitalScope, input: DispenseInput): Promise<HmsDispenseResult> {
    const organizationId = requireOrganizationId(scope);

    const lines = Array.isArray(input.items) ? input.items : [];
    if (lines.length === 0) {
      throw new PharmacyServiceError('items must contain at least one line', 400);
    }

    // Collapse duplicate item lines so FEFO sees one demand per item.
    const demand = new Map<string, number>();
    for (const line of lines) {
      const itemId = typeof line.item_id === 'string' ? line.item_id.trim() : '';
      const quantity = round2(toNumber(line.quantity));
      if (!itemId) throw new PharmacyServiceError('Every dispense line needs an item_id', 400);
      if (quantity <= 0) {
        throw new PharmacyServiceError('Every dispense line needs a quantity greater than 0', 400);
      }
      demand.set(itemId, round2((demand.get(itemId) ?? 0) + quantity));
    }
    const itemIds = Array.from(demand.keys());

    const patientId =
      typeof input.patient_id === 'string' && input.patient_id.trim().length > 0
        ? input.patient_id.trim()
        : null;
    const prescriptionId =
      typeof input.prescription_id === 'string' && input.prescription_id.trim().length > 0
        ? input.prescription_id.trim()
        : null;

    // ---- Validate everything BEFORE touching stock. -----------------------
    const { data: itemRows, error: itemError } = await supabase
      .from('hms_inventory_items')
      .select('id, name, is_active, gst_rate')
      .eq('organization_id', organizationId)
      .in('id', itemIds);
    if (itemError) throw itemError;

    const itemsById = new Map<string, { id: string; name: string; is_active: boolean; gst_rate: number }>();
    for (const row of (itemRows ?? []) as unknown as Array<Record<string, unknown>>) {
      itemsById.set(String(row['id']), {
        id: String(row['id']),
        name: String(row['name']),
        is_active: Boolean(row['is_active']),
        gst_rate: toNumber(row['gst_rate']),
      });
    }

    const missing = itemIds.filter((id) => !itemsById.has(id));
    if (missing.length > 0) {
      throw new PharmacyServiceError('One or more inventory items were not found', 404, {
        missing_item_ids: missing,
      });
    }
    const inactive = itemIds.filter((id) => itemsById.get(id)?.is_active === false);
    if (inactive.length > 0) {
      throw new PharmacyServiceError('One or more inventory items are inactive', 409, {
        inactive_item_ids: inactive,
      });
    }

    if (patientId) {
      const { data: patient, error: patientError } = await supabase
        .from('hms_patients')
        .select('id')
        .eq('id', patientId)
        .eq('organization_id', organizationId)
        .maybeSingle();
      if (patientError) throw patientError;
      if (!patient) throw new PharmacyServiceError('Patient not found', 404);
    }

    if (prescriptionId) {
      const { data: prescription, error: prescriptionError } = await supabase
        .from('hms_prescriptions')
        .select('id, status')
        .eq('id', prescriptionId)
        .eq('organization_id', organizationId)
        .maybeSingle();
      if (prescriptionError) throw prescriptionError;
      if (!prescription) throw new PharmacyServiceError('Prescription not found', 404);
      if (prescription.status === 'completed') {
        throw new PharmacyServiceError('This prescription has already been fully dispensed.', 409);
      }
      if (prescription.status === 'cancelled') {
        throw new PharmacyServiceError('Cannot dispense a cancelled prescription.', 409);
      }
    }

    // ---- ONE FEFO query across every requested item. ----------------------
    // Matches idx_hms_inventory_batches_fefo (organization_id, item_id,
    // expiry_date) WHERE quantity_on_hand > 0.
    const { data: batchRows, error: batchError } = await supabase
      .from('hms_inventory_batches')
      .select('id, item_id, batch_number, expiry_date, quantity_on_hand, mrp')
      .eq('organization_id', organizationId)
      .in('item_id', itemIds)
      .gt('quantity_on_hand', 0)
      // Expired stock sorts first by expiry, and must never be handed out.
      .or(`expiry_date.is.null,expiry_date.gte.${todayIso()}`)
      .order('expiry_date', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: true });
    if (batchError) throw batchError;

    const batchesByItem = new Map<string, FefoBatch[]>();
    for (const raw of (batchRows ?? []) as unknown as Array<Record<string, unknown>>) {
      const itemId = String(raw['item_id']);
      const bucket = batchesByItem.get(itemId) ?? [];
      bucket.push({
        id: String(raw['id']),
        item_id: itemId,
        batch_number: String(raw['batch_number']),
        expiry_date: (raw['expiry_date'] as string | null) ?? null,
        quantity_on_hand: round2(toNumber(raw['quantity_on_hand'])),
        mrp: roundRate(raw['mrp']),
      });
      batchesByItem.set(itemId, bucket);
    }

    // ---- Short-stock check: all-or-nothing, before any write. -------------
    const shortages: Array<{
      item_id: string;
      item_name: string;
      requested: number;
      available: number;
    }> = [];

    for (const [itemId, requested] of demand) {
      const available = round2(
        (batchesByItem.get(itemId) ?? []).reduce((sum, batch) => sum + batch.quantity_on_hand, 0)
      );
      if (available < requested) {
        shortages.push({
          item_id: itemId,
          item_name: itemsById.get(itemId)?.name ?? '',
          requested,
          available,
        });
      }
    }
    if (shortages.length > 0) {
      throw new PharmacyServiceError('Insufficient stock to dispense', 409, { shortages });
    }

    // ---- Plan the FEFO allocation, then execute it. -----------------------
    const plan: Array<{
      itemId: string;
      batchId: string;
      batchNumber: string;
      expiry: string | null;
      quantity: number;
      mrp: number;
    }> = [];

    for (const [itemId, requested] of demand) {
      let outstanding = requested;
      for (const batch of batchesByItem.get(itemId) ?? []) {
        if (outstanding <= 0) break;
        const take = round2(Math.min(outstanding, batch.quantity_on_hand));
        if (take <= 0) continue;
        plan.push({
          itemId,
          batchId: batch.id,
          batchNumber: batch.batch_number,
          expiry: batch.expiry_date,
          quantity: take,
          mrp: batch.mrp,
        });
        outstanding = round2(outstanding - take);
      }
    }

    const allocations: HmsDispenseAllocation[] = [];
    const applied: Array<{ batchId: string; quantity: number; batchNumber: string }> = [];

    try {
      for (const step of plan) {
        const result = await HospitalPharmacyService.applyStockChange({
          organizationId,
          batchId: step.batchId,
          delta: -step.quantity,
          movementType: 'dispense',
          unitPrice: step.mrp,
          referenceType: prescriptionId ? 'prescription' : 'dispense',
          referenceId: prescriptionId,
          patientId,
          notes: input.notes ?? null,
          performedBy: scope.actorId,
        });

        applied.push({
          batchId: step.batchId,
          quantity: step.quantity,
          batchNumber: step.batchNumber,
        });
        allocations.push({
          item_id: step.itemId,
          item_name: itemsById.get(step.itemId)?.name ?? '',
          batch_id: step.batchId,
          batch_number: step.batchNumber,
          expiry_date: step.expiry,
          quantity: step.quantity,
          unit_price: step.mrp,
          line_value: round2(step.quantity * step.mrp),
          movement_id: result.movement.id,
        });
      }
    } catch (error) {
      // Another dispense beat us to a batch mid-flight. Put back what we took,
      // through the same ledger helper so the audit trail stays honest.
      await HospitalPharmacyService.reverseAllocations(
        organizationId,
        applied,
        scope.actorId,
        prescriptionId
      );
      throw error;
    }

    const progress = prescriptionId
      ? await HospitalPharmacyService.refreshPrescriptionProgress(organizationId, prescriptionId)
      : { marked: 0, isPartial: false };

    const totalValue = round2(allocations.reduce((sum, row) => sum + row.line_value, 0));
    let invoiceId: string | null = null;
    let invoiceNo: string | null = null;

    // Auto-create unpaid pharmacy draft invoice for dispensed medicines (best effort)
    if (patientId && totalValue > 0 && allocations.length > 0) {
      try {
        const invoice = await HospitalBillingService.createInvoice(
          { organizationId, actorId: scope.actorId },
          {
            patient_id: patientId,
            prescription_id: prescriptionId,
            encounter_type: 'pharmacy',
            notes: prescriptionId ? 'Auto-generated pharmacy invoice on dispense' : 'Counter pharmacy dispense invoice',
            items: allocations.map((a) => ({
              item_type: 'medicine',
              source_id: a.item_id,
              description: `${a.item_name} (Batch ${a.batch_number})`,
              quantity: a.quantity,
              unit_price: a.unit_price,
              gst_rate: itemsById.get(a.item_id)?.gst_rate ?? 0,
              tax_inclusive: true,
            })),
          }
        );
        invoiceId = invoice.id;
        invoiceNo = invoice.invoice_no;
      } catch (invErr) {
        console.warn('[HospitalPharmacyService] Auto-invoice creation on dispense skipped:', invErr);
      }
    }

    return {
      patient_id: patientId,
      prescription_id: prescriptionId,
      allocations,
      total_quantity: round2(allocations.reduce((sum, row) => sum + row.quantity, 0)),
      total_value: totalValue,
      prescription_items_marked: progress.marked,
      is_partially_dispensed: progress.isPartial,
      invoice_id: invoiceId,
      invoice_no: invoiceNo,
    };
  }

  /**
   * Marks what is fully handed out on a prescription, and completes it when
   * everything is. Counts the whole ledger, returns included, so 5 of 20
   * tablets never closes a line. `reopen` also clears lines a cancelled bill
   * brought back.
   */
  static async refreshPrescriptionProgress(
    organizationId: string,
    prescriptionId: string,
    reopen = false
  ): Promise<{ marked: number; isPartial: boolean }> {
    const [rxItems, movements] = await Promise.all([
      supabase
        .from('hms_prescription_items')
        .select('id, inventory_item_id, drug_name, quantity, is_dispensed')
        .eq('prescription_id', prescriptionId)
        .eq('organization_id', organizationId),
      supabase
        .from('hms_stock_movements')
        .select('item_id, quantity, item:hms_inventory_items(name)')
        .eq('organization_id', organizationId)
        .eq('reference_id', prescriptionId)
        .in('movement_type', ['dispense', 'return']),
    ]);
    if (rxItems.error) throw rxItems.error;
    if (movements.error) throw movements.error;

    // Keyed by item id and by name: a line typed by hand has only a name.
    const handedOut = new Map<string, number>();
    const add = (key: string, quantity: number) =>
      handedOut.set(key, round2((handedOut.get(key) ?? 0) + quantity));
    for (const row of movements.data as unknown as Array<{
      item_id: string;
      quantity: number;
      item: { name: string } | null;
    }>) {
      add(row.item_id, -toNumber(row.quantity));
      if (row.item) add(row.item.name.trim().toLowerCase(), -toNumber(row.quantity));
    }

    const lines = (rxItems.data ?? []).map((row) => {
      const given =
        handedOut.get(row.inventory_item_id ?? String(row.drug_name ?? '').trim().toLowerCase()) ?? 0;
      return {
        id: String(row.id),
        given,
        wasDone: Boolean(row.is_dispensed),
        isDone: given > 0 && given >= toNumber(row.quantity),
      };
    });
    const setDispensed = async (ids: string[], isDispensed: boolean) => {
      if (ids.length === 0) return;
      const { error } = await supabase
        .from('hms_prescription_items')
        .update({ is_dispensed: isDispensed })
        .in('id', ids)
        .eq('organization_id', organizationId);
      if (error) throw error;
    };

    const finished = lines.filter((line) => line.isDone && !line.wasDone);
    const reopened = reopen ? lines.filter((line) => line.wasDone && !line.isDone) : [];
    await Promise.all([
      setDispensed(finished.map((line) => line.id), true),
      setDispensed(reopened.map((line) => line.id), false),
    ]);

    const isComplete =
      lines.length > 0 && reopened.length === 0 && lines.every((line) => line.isDone || line.wasDone);
    if (isComplete || reopened.length > 0) {
      const { error } = await supabase
        .from('hms_prescriptions')
        .update({ status: isComplete ? 'completed' : 'active', updated_at: new Date().toISOString() })
        .eq('id', prescriptionId)
        .eq('organization_id', organizationId);
      if (error) throw error;
    }

    return {
      marked: finished.length,
      isPartial: !isComplete && lines.some((line) => line.given > 0 || line.wasDone),
    };
  }

  /** Compensating `return` movements for a dispense that failed part way. */
  private static async reverseAllocations(
    organizationId: string,
    applied: Array<{ batchId: string; quantity: number; batchNumber: string }>,
    actorId: string,
    prescriptionId: string | null
  ): Promise<void> {
    for (const entry of applied.slice().reverse()) {
      try {
        await HospitalPharmacyService.applyStockChange({
          organizationId,
          batchId: entry.batchId,
          delta: entry.quantity,
          movementType: 'return',
          referenceType: 'dispense_rollback',
          referenceId: prescriptionId,
          notes: `Automatic reversal of a dispense that could not be completed (batch ${entry.batchNumber})`,
          performedBy: actorId,
        });
      } catch (error) {
        console.error('[HospitalPharmacyService] failed to reverse a dispense allocation', {
          batchId: entry.batchId,
          quantity: entry.quantity,
          error,
        });
      }
    }
  }

  // -------------------------------------------------------------------------
  // Manual adjustment
  // -------------------------------------------------------------------------

  static async adjustStock(
    scope: HospitalScope,
    input: StockAdjustInput
  ): Promise<{ batch: HmsInventoryBatch; movement: HmsStockMovement }> {
    const organizationId = requireOrganizationId(scope);

    const batchId = typeof input.batch_id === 'string' ? input.batch_id.trim() : '';
    if (!batchId) throw new PharmacyServiceError('batch_id is required', 400);

    const quantity = round2(toNumber(input.quantity));
    if (quantity === 0) {
      throw new PharmacyServiceError(
        'quantity must be a non-zero signed number (positive adds, negative removes)',
        400
      );
    }

    const notes = typeof input.notes === 'string' ? input.notes.trim() : '';
    if (!notes) {
      throw new PharmacyServiceError('notes is required: every adjustment needs a reason', 400);
    }

    const result = await HospitalPharmacyService.applyStockChange({
      organizationId,
      batchId,
      delta: quantity,
      movementType: input.is_expired && quantity < 0 ? 'expiry_writeoff' : 'adjustment',
      unitPrice: round2(toNumber(input.unit_price)),
      referenceType: 'adjustment',
      notes,
      performedBy: scope.actorId,
    });

    return { batch: result.batch, movement: result.movement };
  }

  // -------------------------------------------------------------------------
  // Ledger
  // -------------------------------------------------------------------------

  static async listMovements(
    scope: HospitalScope,
    filters: ListMovementsFilters
  ): Promise<HmsPaginatedResult<HmsStockMovement>> {
    const page = resolvePage(filters);

    let query = supabase
      .from('hms_stock_movements')
      .select(
        '*, item:hms_inventory_items(id, name, sku, unit), batch:hms_inventory_batches(id, batch_number, expiry_date), performer:users!hms_stock_movements_performed_by_fkey(id, name), patient:hms_patients(id, full_name, uhid)',
        { count: 'exact' }
      )
      // idx_hms_stock_movements_org_created / _item lead with this ordering.
      .order('created_at', { ascending: false })
      .range(page.from, page.to);

    if (scope.organizationId) query = query.eq('organization_id', scope.organizationId);

    if (typeof filters.itemId === 'string' && filters.itemId.trim()) {
      query = query.eq('item_id', filters.itemId.trim());
    }
    if (typeof filters.batchId === 'string' && filters.batchId.trim()) {
      query = query.eq('batch_id', filters.batchId.trim());
    }
    if (typeof filters.movementType === 'string' && filters.movementType.trim()) {
      const movementType = filters.movementType.trim();
      if (!MOVEMENT_TYPES.includes(movementType as HmsMovementType)) {
        throw new PharmacyServiceError(
          `movement_type must be one of: ${MOVEMENT_TYPES.join(', ')}`,
          400
        );
      }
      query = query.eq('movement_type', movementType);
    }
    if (typeof filters.from === 'string' && filters.from.trim()) {
      query = query.gte('created_at', filters.from.trim());
    }
    if (typeof filters.to === 'string' && filters.to.trim()) {
      query = query.lte('created_at', filters.to.trim());
    }

    const { data, error, count } = await query;
    if (error) throw error;

    type RawMovement = Record<string, unknown> & {
      item?: { name?: string | null } | null;
      batch?: { batch_number?: string | null; expiry_date?: string | null } | null;
      performer?: { name?: string | null } | null;
      patient?: { full_name?: string | null; uhid?: string | null } | null;
      reference_type?: string | null;
      reference_id?: string | null;
    };
    const rawRows = (data ?? []) as unknown as RawMovement[];

    // Resolve prescription reference IDs to human-readable RX numbers in one batch
    const rxIds = Array.from(
      new Set(
        rawRows
          .filter((r) => r.reference_type === 'prescription' && typeof r.reference_id === 'string' && r.reference_id)
          .map((r) => String(r.reference_id))
      )
    );
    const rxNoMap = new Map<string, string>();
    if (rxIds.length > 0) {
      const { data: rxRows } = await supabase
        .from('hms_prescriptions')
        .select('id, prescription_no')
        .in('id', rxIds);
      for (const rx of rxRows ?? []) {
        rxNoMap.set(String(rx.id), String(rx.prescription_no));
      }
    }

    const flattened = rawRows.map((row) => ({
      ...row,
      item_name: row.item?.name ?? (row.item_name as string | null) ?? null,
      batch_number: row.batch?.batch_number ?? null,
      expiry_date: row.batch?.expiry_date ?? null,
      performed_by_name: row.performer?.name ?? null,
      patient_name: row.patient?.full_name ?? null,
      reference_label:
        row.reference_type === 'prescription' && row.reference_id
          ? rxNoMap.get(row.reference_id) ?? row.reference_id
          : row.reference_type || null,
    }));

    return paginate(flattened as unknown as HmsStockMovement[], count ?? 0, page);
  }
}

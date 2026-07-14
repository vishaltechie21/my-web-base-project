import { supabase } from '../config/database.js';
import { clearAuthorizationCaches } from '../authorization/authContextLoader.js';
import {
  DEFAULT_SUBSCRIPTION_ADDON_MODULES,
  DEFAULT_SUBSCRIPTION_PLAN_TEMPLATES,
} from '../subscriptions/defaultSubscriptionCatalog.js';
import type {
  CreateAddonModuleInput,
  CreatePlanTemplateInput,
  CreateSubscriptionInput,
  CreateSubscriptionRequestInput,
  ModuleCategory,
  OrgSubscription,
  OrgSubscriptionHistory,
  OrgSubscriptionRequest,
  ProcessSubscriptionRequestInput,
  RenewSubscriptionInput,
  SubscriptionAddonModule,
  SubscriptionHistoryAction,
  SubscriptionListFilters,
  SubscriptionOrganizationSummary,
  SubscriptionPlanTemplate,
  SubscriptionRequestStatus,
  SubscriptionStatus,
  SubscriptionType,
  UpdateAddonModuleInput,
  UpdatePlanTemplateInput,
  UpdateSubscriptionInput,
} from '../types/subscription.js';

type SupabaseRecord = Record<string, unknown>;

const DAY_MS = 24 * 60 * 60 * 1000;
const SUBSCRIPTION_CACHE_TTL_MS = 60 * 1000;
const DEFAULT_PAGE_SIZE = 25;
const MAX_PAGE_SIZE = 100;

interface SubscriptionCatalogSyncResult {
  insertedPlans: number;
  insertedAddons: number;
  updatedAddonMetadata: number;
}

export class SubscriptionServiceError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'SubscriptionServiceError';
    this.statusCode = statusCode;
  }
}

function isRecord(value: unknown): value is SupabaseRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asRecord(value: unknown, context: string): SupabaseRecord {
  if (!isRecord(value)) {
    throw new SubscriptionServiceError(`Invalid ${context} record received from database`, 500);
  }
  return value;
}

function optionalString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function requiredString(record: SupabaseRecord, key: string): string {
  const value = record[key];
  if (typeof value !== 'string' || value.length === 0) {
    throw new SubscriptionServiceError(`Invalid database value for ${key}`, 500);
  }
  return value;
}

function nullableString(record: SupabaseRecord, key: string): string | null {
  const value = record[key];
  if (value === null || value === undefined) {
    return null;
  }
  return typeof value === 'string' ? value : String(value);
}

function requiredNumber(record: SupabaseRecord, key: string): number {
  const value = record[key];
  const parsed = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : Number.NaN;
  if (!Number.isFinite(parsed)) {
    throw new SubscriptionServiceError(`Invalid database value for ${key}`, 500);
  }
  return parsed;
}

function requiredInteger(record: SupabaseRecord, key: string): number {
  const value = requiredNumber(record, key);
  if (!Number.isInteger(value)) {
    throw new SubscriptionServiceError(`Invalid database integer for ${key}`, 500);
  }
  return value;
}

function requiredBoolean(record: SupabaseRecord, key: string): boolean {
  const value = record[key];
  if (typeof value !== 'boolean') {
    throw new SubscriptionServiceError(`Invalid database value for ${key}`, 500);
  }
  return value;
}

function stringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

function nullableStringArray(record: SupabaseRecord, key: string): string[] | null {
  const value = record[key];
  if (value === null || value === undefined) {
    return null;
  }
  return stringArray(value);
}

function uniqueStrings(values: readonly string[] | undefined): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const value of values ?? []) {
    const normalized = value.trim();
    if (normalized.length > 0 && !seen.has(normalized)) {
      seen.add(normalized);
      result.push(normalized);
    }
  }

  return result;
}

function findDuplicate(values: readonly string[]): string | null {
  const seen = new Set<string>();

  for (const value of values) {
    if (seen.has(value)) {
      return value;
    }
    seen.add(value);
  }

  return null;
}

function assertNonEmptyString(value: string | undefined, label: string): string {
  const trimmed = value?.trim() ?? '';
  if (trimmed.length === 0) {
    throw new SubscriptionServiceError(`${label} is required`);
  }
  return trimmed;
}

function assertNonNegativeNumber(value: number | undefined, label: string): number {
  const normalized = Number(value);
  if (!Number.isFinite(normalized) || normalized < 0) {
    throw new SubscriptionServiceError(`${label} must be a non-negative number`);
  }
  return normalized;
}

function assertNonNegativeInteger(value: number | undefined, label: string): number {
  const normalized = Number(value);
  if (!Number.isInteger(normalized) || normalized < 0) {
    throw new SubscriptionServiceError(`${label} must be a non-negative integer`);
  }
  return normalized;
}

function assertPositiveInteger(value: number | undefined, label: string): number {
  const normalized = Number(value);
  if (!Number.isInteger(normalized) || normalized <= 0) {
    throw new SubscriptionServiceError(`${label} must be a positive integer`);
  }
  return normalized;
}

function normalizeSlug(value: string): string {
  const slug = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  if (slug.length === 0) {
    throw new SubscriptionServiceError('Plan slug is required');
  }

  return slug;
}

function parseIsoDate(value: string | undefined, label: string): Date {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) {
    throw new SubscriptionServiceError(`${label} must be a valid date`);
  }
  return date;
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

function isSubscriptionStatus(value: string): value is SubscriptionStatus {
  return ['active', 'expired', 'grace', 'frozen', 'cancelled'].includes(value);
}

function isSubscriptionType(value: string): value is SubscriptionType {
  return value === 'trial' || value === 'subscription';
}

function isModuleCategory(value: string): value is ModuleCategory {
  return value === 'crm' || value === 'hrms' || value === 'integration';
}

function isRequestStatus(value: string): value is SubscriptionRequestStatus {
  return value === 'pending' || value === 'approved' || value === 'rejected';
}

function isHistoryAction(value: string): value is SubscriptionHistoryAction {
  return [
    'created',
    'renewed',
    'upgraded',
    'downgraded',
    'addon_added',
    'addon_removed',
    'expired',
    'grace_started',
    'frozen',
    'reactivated',
    'cancelled',
  ].includes(value);
}

function toPlanTemplate(row: SupabaseRecord): SubscriptionPlanTemplate {
  return {
    id: requiredString(row, 'id'),
    name: requiredString(row, 'name'),
    slug: requiredString(row, 'key'),
    description: nullableString(row, 'description'),
    base_price: requiredNumber(row, 'price'),
    included_modules: uniqueStrings(stringArray(row.included_modules)),
    max_users: requiredInteger(row, 'max_users'),
    display_order: requiredInteger(row, 'display_order'),
    is_active: requiredBoolean(row, 'is_active'),
    created_at: requiredString(row, 'created_at'),
    updated_at: requiredString(row, 'updated_at'),
  };
}

function toAddonModule(row: SupabaseRecord): SubscriptionAddonModule {
  const category = requiredString(row, 'category');
  if (!isModuleCategory(category)) {
    throw new SubscriptionServiceError(`Unknown module category ${category}`, 500);
  }

  return {
    id: requiredString(row, 'id'),
    module_key: requiredString(row, 'key'),
    display_name: requiredString(row, 'name'),
    description: nullableString(row, 'description'),
    price: requiredNumber(row, 'price'),
    icon: nullableString(row, 'icon'),
    category,
    is_active: requiredBoolean(row, 'is_active'),
    created_at: requiredString(row, 'created_at'),
    updated_at: requiredString(row, 'updated_at'),
  };
}

function toOrganizationSummary(row: SupabaseRecord): SubscriptionOrganizationSummary {
  return {
    id: requiredString(row, 'id'),
    name: requiredString(row, 'name'),
    email: requiredString(row, 'email'),
    profile_image: nullableString(row, 'profile_image'),
    status: nullableString(row, 'status'),
  };
}

function toOrgSubscription(row: SupabaseRecord): OrgSubscription {
  const status = requiredString(row, 'status');
  const subscriptionType = requiredString(row, 'subscription_type');

  if (!isSubscriptionStatus(status)) {
    throw new SubscriptionServiceError(`Unknown subscription status ${status}`, 500);
  }
  if (!isSubscriptionType(subscriptionType)) {
    throw new SubscriptionServiceError(`Unknown subscription type ${subscriptionType}`, 500);
  }

  return {
    id: requiredString(row, 'id'),
    organization_id: requiredString(row, 'organization_id'),
    plan_template_id: requiredString(row, 'plan_template_id'),
    subscription_type: subscriptionType,
    status,
    included_modules: uniqueStrings(stringArray(row.included_modules)),
    addon_modules: uniqueStrings(stringArray(row.addon_modules)),
    effective_modules: uniqueStrings(stringArray(row.effective_modules)),
    start_date: requiredString(row, 'start_date'),
    end_date: requiredString(row, 'end_date'),
    grace_period_days: requiredInteger(row, 'grace_period_days'),
    grace_end_date: nullableString(row, 'grace_end_date'),
    total_price: requiredNumber(row, 'total_price'),
    max_users: typeof row['max_users'] === 'number' ? row['max_users'] : 0,
    notes: nullableString(row, 'notes'),
    created_by: nullableString(row, 'created_by'),
    last_modified_by: nullableString(row, 'last_modified_by'),
    frozen_at: nullableString(row, 'frozen_at'),
    created_at: requiredString(row, 'created_at'),
    updated_at: requiredString(row, 'updated_at'),
  };
}

function toHistory(row: SupabaseRecord): OrgSubscriptionHistory {
  const transactionType = requiredString(row, 'transaction_type');
  
  let action: SubscriptionHistoryAction = 'renewed';
  if (transactionType === 'create') action = 'created';
  else if (transactionType === 'renew') action = 'renewed';
  else if (transactionType === 'upgrade') action = 'upgraded';
  else if (transactionType === 'downgrade') action = 'downgraded';
  else if (transactionType === 'addon_add') action = 'addon_added';
  else if (transactionType === 'addon_remove') action = 'addon_removed';
  else if (transactionType === 'expire') action = 'expired';
  else if (transactionType === 'grace_start') action = 'grace_started';
  else if (transactionType === 'freeze') action = 'frozen';
  else if (transactionType === 'reactivate') action = 'reactivated';
  else if (transactionType === 'cancel') action = 'cancelled';

  const oldState = (row.old_state || {}) as SupabaseRecord;
  const newState = (row.new_state || {}) as SupabaseRecord;

  return {
    id: requiredString(row, 'id'),
    org_subscription_id: null,
    organization_id: requiredString(row, 'organization_id'),
    action,
    old_plan_template_id: nullableString(oldState, 'plan_template_id'),
    new_plan_template_id: nullableString(newState, 'plan_template_id'),
    old_modules: nullableStringArray(oldState, 'addon_modules'),
    new_modules: nullableStringArray(newState, 'addon_modules'),
    old_end_date: nullableString(oldState, 'end_date'),
    new_end_date: nullableString(newState, 'end_date'),
    performed_by: nullableString(row, 'performed_by'),
    notes: nullableString(row, 'message') || nullableString(row, 'admin_response'),
    created_at: requiredString(row, 'created_at'),
  };
}

function toRequest(row: SupabaseRecord): OrgSubscriptionRequest {
  const status = requiredString(row, 'status');
  if (!isRequestStatus(status)) {
    throw new SubscriptionServiceError(`Unknown request status ${status}`, 500);
  }

  const transactionType = requiredString(row, 'transaction_type');
  let requestType: OrgSubscriptionRequest['request_type'] = 'custom';
  if (transactionType === 'upgrade') requestType = 'upgrade';
  else if (transactionType === 'downgrade') requestType = 'downgrade';
  else if (transactionType === 'addon_add') requestType = 'add_module';
  else if (transactionType === 'addon_remove') requestType = 'remove_module';
  else if (transactionType === 'renew') requestType = 'renew';

  const newState = (row.new_state || {}) as SupabaseRecord;

  return {
    id: requiredString(row, 'id'),
    organization_id: requiredString(row, 'organization_id'),
    request_type: requestType,
    requested_plan_template_id: nullableString(newState, 'plan_template_id'),
    requested_modules: uniqueStrings(stringArray(newState.addon_modules)),
    message: requiredString(row, 'message'),
    status,
    admin_response: nullableString(row, 'admin_response'),
    responded_by: nullableString(row, 'performed_by'),
    responded_at: nullableString(row, 'responded_at'),
    created_at: requiredString(row, 'created_at'),
  };
}

function rowsToRecords(data: unknown): SupabaseRecord[] {
  if (!Array.isArray(data)) {
    return [];
  }
  return data.map((row) => asRecord(row, 'result'));
}

function hasOwn(input: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(input, key);
}

function compareSets(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) {
    return false;
  }
  const bSet = new Set(b);
  return a.every((item) => bSet.has(item));
}

function calculateEffectiveModules(includedModules: readonly string[], addonModules: readonly string[]): string[] {
  return uniqueStrings([...includedModules, ...addonModules]);
}

function modulesForFeatureSync(effectiveModules: readonly string[]): string[] {
  const moduleSet = new Set(effectiveModules);
  if ([...moduleSet].some((moduleKey) => moduleKey.startsWith('hrms'))) {
    moduleSet.add('personal_hrms');
  }
  return [...moduleSet];
}

export class OrgSubscriptionService {
  private static subscriptionCache = new Map<string, { value: OrgSubscription | null; expiresAt: number }>();

  static clearSubscriptionCache(organizationId?: string): void {
    if (organizationId) {
      this.subscriptionCache.delete(organizationId);
      return;
    }
    this.subscriptionCache.clear();
  }
  static async syncDefaultCatalog(): Promise<SubscriptionCatalogSyncResult> {
    const addonKeys = DEFAULT_SUBSCRIPTION_ADDON_MODULES.map((addon) => addon.module_key);
    const duplicateAddonKey = findDuplicate(addonKeys);
    if (duplicateAddonKey) {
      throw new SubscriptionServiceError(`Duplicate default subscription add-on module key: ${duplicateAddonKey}`, 500);
    }

    const planSlugs = DEFAULT_SUBSCRIPTION_PLAN_TEMPLATES.map((plan) => plan.slug);
    const duplicatePlanSlug = findDuplicate(planSlugs);
    if (duplicatePlanSlug) {
      throw new SubscriptionServiceError(`Duplicate default subscription plan slug: ${duplicatePlanSlug}`, 500);
    }

    const knownAddonKeys = new Set(addonKeys);
    const unknownPlanModules = DEFAULT_SUBSCRIPTION_PLAN_TEMPLATES.flatMap((plan) =>
      plan.included_modules
        .filter((moduleKey) => !knownAddonKeys.has(moduleKey))
        .map((moduleKey) => `${plan.slug}:${moduleKey}`)
    );
    if (unknownPlanModules.length > 0) {
      throw new SubscriptionServiceError(
        `Default subscription plans reference unknown module keys: ${unknownPlanModules.join(', ')}`,
        500
      );
    }

    let insertedAddons = 0;
    let updatedAddonMetadata = 0;

    if (addonKeys.length > 0) {
      const { data: existingAddonRows, error: addonReadError } = await supabase
        .from('subscription_catalog')
        .select('key')
        .eq('item_type', 'addon')
        .in('key', addonKeys);

      if (addonReadError) {
        throw new SubscriptionServiceError(addonReadError.message, 500);
      }

      const existingAddonKeys = new Set(rowsToRecords(existingAddonRows).map((row) => requiredString(row, 'key')));
      const missingAddons = DEFAULT_SUBSCRIPTION_ADDON_MODULES.filter((addon) => !existingAddonKeys.has(addon.module_key));
      const existingAddons = DEFAULT_SUBSCRIPTION_ADDON_MODULES.filter((addon) => existingAddonKeys.has(addon.module_key));

      if (missingAddons.length > 0) {
        const { error: addonInsertError } = await supabase.from('subscription_catalog').insert(
          missingAddons.map((addon) => ({
            item_type: 'addon',
            key: addon.module_key,
            name: addon.display_name,
            description: addon.description,
            price: 0,
            icon: addon.icon,
            category: addon.category,
            is_active: true,
          }))
        );

        if (addonInsertError) {
          throw new SubscriptionServiceError(addonInsertError.message, 500);
        }

        insertedAddons = missingAddons.length;
      }

      if (existingAddons.length > 0) {
        const updateResults = await Promise.all(
          existingAddons.map((addon) =>
            supabase
              .from('subscription_catalog')
              .update({
                name: addon.display_name,
                description: addon.description,
                icon: addon.icon,
                category: addon.category,
              })
              .eq('item_type', 'addon')
              .eq('key', addon.module_key)
          )
        );
        const failedUpdate = updateResults.find((result) => result.error);
        if (failedUpdate?.error) {
          throw new SubscriptionServiceError(failedUpdate.error.message, 500);
        }

        updatedAddonMetadata = existingAddons.length;
      }
    }

    let insertedPlans = 0;

    if (planSlugs.length > 0) {
      const { data: existingPlanRows, error: planReadError } = await supabase
        .from('subscription_catalog')
        .select('key')
        .eq('item_type', 'plan')
        .in('key', planSlugs);

      if (planReadError) {
        throw new SubscriptionServiceError(planReadError.message, 500);
      }

      const existingPlanSlugs = new Set(rowsToRecords(existingPlanRows).map((row) => requiredString(row, 'key')));
      const missingPlans = DEFAULT_SUBSCRIPTION_PLAN_TEMPLATES.filter((plan) => !existingPlanSlugs.has(plan.slug));

      if (missingPlans.length > 0) {
        const { error: planInsertError } = await supabase.from('subscription_catalog').insert(
          missingPlans.map((plan) => ({
            item_type: 'plan',
            name: plan.name,
            key: plan.slug,
            description: plan.description,
            price: 0,
            included_modules: [...plan.included_modules],
            max_users: plan.max_users,
            display_order: plan.display_order,
            is_active: true,
          }))
        );

        if (planInsertError) {
          throw new SubscriptionServiceError(planInsertError.message, 500);
        }

        insertedPlans = missingPlans.length;
      }
    }

    return {
      insertedPlans,
      insertedAddons,
      updatedAddonMetadata,
    };
  }

  static async getPlanTemplates(includeInactive = false): Promise<SubscriptionPlanTemplate[]> {
    let query = supabase
      .from('subscription_catalog')
      .select('*')
      .eq('item_type', 'plan')
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (!includeInactive) {
      query = query.eq('is_active', true);
    }

    const { data, error } = await query;
    if (error) {
      throw new SubscriptionServiceError(error.message, 500);
    }

    return rowsToRecords(data).map(toPlanTemplate);
  }

  static async createPlanTemplate(input: CreatePlanTemplateInput): Promise<SubscriptionPlanTemplate> {
    const name = assertNonEmptyString(input.name, 'Plan name');
    const slug = normalizeSlug(input.slug || name);
    const includedModules = uniqueStrings(input.included_modules);
    if (includedModules.length === 0) {
      throw new SubscriptionServiceError('Plan must include at least one module');
    }

    await this.ensureKnownModules(includedModules);

    const payload: Record<string, unknown> = {
      item_type: 'plan',
      name,
      key: slug,
      description: input.description ?? null,
      price: assertNonNegativeNumber(input.base_price, 'Base price'),
      included_modules: includedModules,
      max_users: assertNonNegativeInteger(input.max_users ?? 0, 'Max users'),
      display_order: assertNonNegativeInteger(input.display_order ?? 0, 'Display order'),
      is_active: input.is_active ?? true,
    };

    const { data, error } = await supabase
      .from('subscription_catalog')
      .insert(payload)
      .select()
      .single();

    if (error) {
      throw new SubscriptionServiceError(error.message, 500);
    }

    return toPlanTemplate(asRecord(data, 'plan template'));
  }

  static async updatePlanTemplate(id: string, input: UpdatePlanTemplateInput): Promise<SubscriptionPlanTemplate> {
    const { data: existing, error: readError } = await supabase
      .from('subscription_catalog')
      .select('key')
      .eq('item_type', 'plan')
      .eq('id', id)
      .maybeSingle();

    if (readError) {
      throw new SubscriptionServiceError(readError.message, 500);
    }
    if (!existing) {
      throw new SubscriptionServiceError('Plan template not found', 404);
    }

    const payload: Record<string, unknown> = {};

    if (hasOwn(input, 'name')) {
      payload.name = assertNonEmptyString(input.name, 'Plan name');
    }
    if (hasOwn(input, 'slug') && input.slug !== undefined) {
      const newSlug = normalizeSlug(input.slug);
      if (newSlug !== existing.key) {
        throw new SubscriptionServiceError('Plan slug cannot be modified after creation', 400);
      }
    }
    if (hasOwn(input, 'description')) {
      payload.description = input.description ?? null;
    }
    if (hasOwn(input, 'base_price')) {
      payload.price = assertNonNegativeNumber(input.base_price, 'Base price');
    }
    if (hasOwn(input, 'included_modules')) {
      const includedModules = uniqueStrings(input.included_modules);
      if (includedModules.length === 0) {
        throw new SubscriptionServiceError('Plan must include at least one module');
      }
      await this.ensureKnownModules(includedModules);
      payload.included_modules = includedModules;
    }
    if (hasOwn(input, 'max_users')) {
      payload.max_users = assertNonNegativeInteger(input.max_users ?? 0, 'Max users');
    }
    if (hasOwn(input, 'display_order')) {
      payload.display_order = assertNonNegativeInteger(input.display_order ?? 0, 'Display order');
    }
    if (hasOwn(input, 'is_active')) {
      payload.is_active = Boolean(input.is_active);
    }

    if (Object.keys(payload).length === 0) {
      throw new SubscriptionServiceError('No plan fields were provided');
    }

    const { data, error } = await supabase
      .from('subscription_catalog')
      .update(payload)
      .eq('item_type', 'plan')
      .eq('id', id)
      .select()
      .maybeSingle();

    if (error) {
      throw new SubscriptionServiceError(error.message, 500);
    }
    if (!data) {
      throw new SubscriptionServiceError('Plan template not found', 404);
    }

    return toPlanTemplate(asRecord(data, 'plan template'));
  }

  static async deletePlanTemplate(id: string): Promise<void> {
    const { error } = await supabase
      .from('subscription_catalog')
      .update({ is_active: false })
      .eq('item_type', 'plan')
      .eq('id', id);

    if (error) {
      throw new SubscriptionServiceError(error.message, 500);
    }
  }

  static async getAddonModules(includeInactive = false): Promise<SubscriptionAddonModule[]> {
    let query = supabase
      .from('subscription_catalog')
      .select('*')
      .eq('item_type', 'addon')
      .order('category', { ascending: true })
      .order('name', { ascending: true });

    if (!includeInactive) {
      query = query.eq('is_active', true);
    }

    const { data, error } = await query;
    if (error) {
      throw new SubscriptionServiceError(error.message, 500);
    }

    return rowsToRecords(data).map(toAddonModule);
  }

  static async createAddonModule(input: CreateAddonModuleInput): Promise<SubscriptionAddonModule> {
    const moduleKey = assertNonEmptyString(input.module_key, 'Module key');
    const category = input.category;
    if (!isModuleCategory(category)) {
      throw new SubscriptionServiceError('Module category must be crm, hrms, or integration');
    }

    const payload: Record<string, unknown> = {
      item_type: 'addon',
      key: moduleKey,
      name: assertNonEmptyString(input.display_name, 'Display name'),
      description: input.description ?? null,
      price: assertNonNegativeNumber(input.price, 'Add-on price'),
      icon: input.icon ?? null,
      category,
      is_active: input.is_active ?? true,
    };

    const { data, error } = await supabase
      .from('subscription_catalog')
      .insert(payload)
      .select()
      .single();

    if (error) {
      throw new SubscriptionServiceError(error.message, 500);
    }

    return toAddonModule(asRecord(data, 'add-on module'));
  }

  static async updateAddonModule(id: string, input: UpdateAddonModuleInput): Promise<SubscriptionAddonModule> {
    const { data: existing, error: readError } = await supabase
      .from('subscription_catalog')
      .select('key')
      .eq('item_type', 'addon')
      .eq('id', id)
      .maybeSingle();

    if (readError) {
      throw new SubscriptionServiceError(readError.message, 500);
    }
    if (!existing) {
      throw new SubscriptionServiceError('Add-on module not found', 404);
    }

    const payload: Record<string, unknown> = {};

    if (hasOwn(input, 'module_key')) {
      const newKey = assertNonEmptyString(input.module_key, 'Module key');
      if (newKey !== existing.key) {
        throw new SubscriptionServiceError('Module key cannot be modified after creation', 400);
      }
    }
    if (hasOwn(input, 'display_name')) {
      payload.name = assertNonEmptyString(input.display_name, 'Display name');
    }
    if (hasOwn(input, 'description')) {
      payload.description = input.description ?? null;
    }
    if (hasOwn(input, 'price')) {
      payload.price = assertNonNegativeNumber(input.price, 'Add-on price');
    }
    if (hasOwn(input, 'icon')) {
      payload.icon = input.icon ?? null;
    }
    if (hasOwn(input, 'category')) {
      const category = input.category;
      if (!category || !isModuleCategory(category)) {
        throw new SubscriptionServiceError('Module category must be crm, hrms, or integration');
      }
      payload.category = category;
    }
    if (hasOwn(input, 'is_active')) {
      payload.is_active = Boolean(input.is_active);
    }

    if (Object.keys(payload).length === 0) {
      throw new SubscriptionServiceError('No add-on fields were provided');
    }

    const { data, error } = await supabase
      .from('subscription_catalog')
      .update(payload)
      .eq('item_type', 'addon')
      .eq('id', id)
      .select()
      .maybeSingle();

    if (error) {
      throw new SubscriptionServiceError(error.message, 500);
    }
    if (!data) {
      throw new SubscriptionServiceError('Add-on module not found', 404);
    }

    return toAddonModule(asRecord(data, 'add-on module'));
  }

  static async createSubscription(
    organizationId: string,
    input: CreateSubscriptionInput,
    actorId?: string | null
  ): Promise<OrgSubscription> {
    await this.ensureOrganization(organizationId);

    const existing = await this.getOrgSubscription(organizationId);
    if (existing) {
      throw new SubscriptionServiceError('Organization already has a subscription', 409);
    }

    const plan = await this.getPlanTemplateById(input.plan_template_id, true);
    if (!plan.is_active) {
      throw new SubscriptionServiceError('Selected plan is inactive');
    }

    const durationDays = assertPositiveInteger(input.duration_days, 'Subscription duration');
    const gracePeriodDays = assertNonNegativeInteger(input.grace_period_days ?? 0, 'Grace period');
    const addonSelection = await this.resolveAddonSelection(input.addon_modules ?? [], plan.included_modules);
    const effectiveModules = calculateEffectiveModules(plan.included_modules, addonSelection.addonKeys);
    const startDate = parseIsoDate(input.start_date, 'Start date');
    const endDate = addDays(startDate, durationDays);
    const graceEndDate = gracePeriodDays > 0 ? addDays(endDate, gracePeriodDays).toISOString() : null;

    const { data: addonRows, error: addonError } = await supabase
      .from('subscription_catalog')
      .select('*')
      .eq('item_type', 'addon')
      .in('key', effectiveModules);

    if (addonError) {
      throw new SubscriptionServiceError(addonError.message, 500);
    }
    const effectiveAddons = rowsToRecords(addonRows).map(toAddonModule);
    const totalPrice = effectiveAddons.reduce((sum, addon) => sum + addon.price, plan.base_price);

    const payload: Record<string, unknown> = {
      organization_id: organizationId,
      plan_template_id: plan.id,
      subscription_type: input.subscription_type,
      status: 'active',
      included_modules: plan.included_modules,
      addon_modules: addonSelection.addonKeys,
      effective_modules: effectiveModules,
      start_date: startDate.toISOString(),
      end_date: endDate.toISOString(),
      grace_period_days: gracePeriodDays,
      grace_end_date: graceEndDate,
      total_price: totalPrice,
      max_users: assertNonNegativeInteger(input.max_users ?? plan.max_users, 'Max users'),
      notes: input.notes ?? null,
      created_by: actorId ?? null,
      last_modified_by: actorId ?? null,
    };

    const { data, error } = await supabase
      .from('org_subscriptions')
      .insert(payload)
      .select()
      .single();

    if (error) {
      throw new SubscriptionServiceError(error.message, 500);
    }

    const subscription = toOrgSubscription(asRecord(data, 'organization subscription'));
    await this.syncOrgFeatures(organizationId, subscription.effective_modules);
    await this.logHistory({
      subscription,
      action: 'created',
      newPlanTemplateId: plan.id,
      newModules: subscription.effective_modules,
      newEndDate: subscription.end_date,
      performedBy: actorId ?? null,
      notes: input.notes ?? null,
    });

    this.clearSubscriptionCache(organizationId);
    return (await this.hydrateSubscriptions([subscription]))[0] ?? subscription;
  }

  static async renewSubscription(
    organizationId: string,
    input: RenewSubscriptionInput,
    actorId?: string | null
  ): Promise<OrgSubscription> {
    const current = await this.requireOrgSubscription(organizationId);
    const durationDays = assertPositiveInteger(input.duration_days, 'Renewal duration');
    const gracePeriodDays = assertNonNegativeInteger(
      input.grace_period_days ?? current.grace_period_days,
      'Grace period'
    );
    const currentEnd = new Date(current.end_date);
    const now = new Date();
    const renewalBase = currentEnd.getTime() > now.getTime() ? currentEnd : now;
    const newEndDate = addDays(renewalBase, durationDays);
    const newGraceEndDate = gracePeriodDays > 0 ? addDays(newEndDate, gracePeriodDays).toISOString() : null;

    const { data, error } = await supabase
      .from('org_subscriptions')
      .update({
        status: 'active',
        end_date: newEndDate.toISOString(),
        grace_period_days: gracePeriodDays,
        grace_end_date: newGraceEndDate,
        frozen_at: null,
        notes: input.notes ?? current.notes,
        last_modified_by: actorId ?? null,
      })
      .eq('organization_id', organizationId)
      .select()
      .single();

    if (error) {
      throw new SubscriptionServiceError(error.message, 500);
    }

    await this.restoreOrganizationStatus(organizationId);

    const updated = toOrgSubscription(asRecord(data, 'organization subscription'));
    await this.syncOrgFeatures(organizationId, updated.effective_modules);
    await this.logHistory({
      subscription: updated,
      action: current.status === 'frozen' ? 'reactivated' : 'renewed',
      oldPlanTemplateId: current.plan_template_id,
      newPlanTemplateId: updated.plan_template_id,
      oldModules: current.effective_modules,
      newModules: updated.effective_modules,
      oldEndDate: current.end_date,
      newEndDate: updated.end_date,
      performedBy: actorId ?? null,
      notes: input.notes ?? null,
    });

    this.clearSubscriptionCache(organizationId);
    return (await this.hydrateSubscriptions([updated]))[0] ?? updated;
  }

  static async updateSubscription(
    organizationId: string,
    input: UpdateSubscriptionInput,
    actorId?: string | null
  ): Promise<OrgSubscription> {
    const current = await this.requireOrgSubscription(organizationId);

    const plan = input.plan_template_id
      ? await this.getPlanTemplateById(input.plan_template_id, true)
      : await this.getPlanTemplateById(current.plan_template_id, true);

    if (!plan.is_active) {
      throw new SubscriptionServiceError('Selected plan is inactive');
    }

    const addonModules = input.addon_modules ?? current.addon_modules;
    const addonSelection = await this.resolveAddonSelection(addonModules, plan.included_modules);
    const effectiveModules = calculateEffectiveModules(plan.included_modules, addonSelection.addonKeys);
    const startDate = input.start_date ? parseIsoDate(input.start_date, 'Start date') : new Date(current.start_date);
    const endDate = input.end_date ? parseIsoDate(input.end_date, 'End date') : new Date(current.end_date);
    if (endDate.getTime() <= startDate.getTime()) {
      throw new SubscriptionServiceError('End date must be after start date');
    }

    const gracePeriodDays = assertNonNegativeInteger(
      input.grace_period_days ?? current.grace_period_days,
      'Grace period'
    );
    const graceEndDate = gracePeriodDays > 0 ? addDays(endDate, gracePeriodDays).toISOString() : null;
    const status = input.status ?? current.status;
    if (!isSubscriptionStatus(status)) {
      throw new SubscriptionServiceError('Invalid subscription status');
    }

    const { data: addonRows, error: addonError } = await supabase
      .from('subscription_catalog')
      .select('*')
      .eq('item_type', 'addon')
      .in('key', effectiveModules);

    if (addonError) {
      throw new SubscriptionServiceError(addonError.message, 500);
    }
    const effectiveAddons = rowsToRecords(addonRows).map(toAddonModule);
    const totalPrice = effectiveAddons.reduce((sum, addon) => sum + addon.price, plan.base_price);

    const payload: Record<string, unknown> = {
      plan_template_id: plan.id,
      subscription_type: input.subscription_type ?? current.subscription_type,
      status,
      included_modules: plan.included_modules,
      addon_modules: addonSelection.addonKeys,
      effective_modules: effectiveModules,
      start_date: startDate.toISOString(),
      end_date: endDate.toISOString(),
      grace_period_days: gracePeriodDays,
      grace_end_date: graceEndDate,
      total_price: totalPrice,
      max_users: hasOwn(input, 'max_users')
        ? assertNonNegativeInteger(input.max_users ?? 0, 'Max users')
        : current.max_users,
      notes: hasOwn(input, 'notes') ? input.notes ?? null : current.notes,
      last_modified_by: actorId ?? null,
      frozen_at: status === 'frozen' ? current.frozen_at ?? new Date().toISOString() : null,
    };

    const { data, error } = await supabase
      .from('org_subscriptions')
      .update(payload)
      .eq('organization_id', organizationId)
      .select()
      .single();

    if (error) {
      throw new SubscriptionServiceError(error.message, 500);
    }

    const updated = toOrgSubscription(asRecord(data, 'organization subscription'));

    if (updated.status === 'frozen') {
      await this.suspendOrganization(organizationId);
    } else {
      await this.restoreOrganizationStatus(organizationId);
    }

    await this.syncOrgFeatures(organizationId, updated.effective_modules);
    await this.logHistory({
      subscription: updated,
      action: this.resolveUpdateHistoryAction(current, updated, plan),
      oldPlanTemplateId: current.plan_template_id,
      newPlanTemplateId: updated.plan_template_id,
      oldModules: current.effective_modules,
      newModules: updated.effective_modules,
      oldEndDate: current.end_date,
      newEndDate: updated.end_date,
      performedBy: actorId ?? null,
      notes: input.notes ?? null,
    });

    this.clearSubscriptionCache(organizationId);
    return (await this.hydrateSubscriptions([updated]))[0] ?? updated;
  }

  static async addAddon(
    organizationId: string,
    moduleKeys: string[],
    actorId?: string | null
  ): Promise<OrgSubscription> {
    const current = await this.requireOrgSubscription(organizationId);
    const nextAddonModules = uniqueStrings([...current.addon_modules, ...moduleKeys]);
    return this.updateSubscription(organizationId, { addon_modules: nextAddonModules }, actorId);
  }

  static async removeAddon(
    organizationId: string,
    moduleKeys: string[],
    actorId?: string | null
  ): Promise<OrgSubscription> {
    const removeSet = new Set(uniqueStrings(moduleKeys));
    if (removeSet.size === 0) {
      throw new SubscriptionServiceError('At least one module key is required');
    }

    const current = await this.requireOrgSubscription(organizationId);
    const nextAddonModules = current.addon_modules.filter((moduleKey) => !removeSet.has(moduleKey));
    return this.updateSubscription(organizationId, { addon_modules: nextAddonModules }, actorId);
  }

  static async getOrgSubscription(organizationId: string): Promise<OrgSubscription | null> {
    const { data, error } = await supabase
      .from('org_subscriptions')
      .select('*')
      .eq('organization_id', organizationId)
      .maybeSingle();

    if (error) {
      throw new SubscriptionServiceError(error.message, 500);
    }
    if (!data) {
      return null;
    }

    const subscription = toOrgSubscription(asRecord(data, 'organization subscription'));
    return (await this.hydrateSubscriptions([subscription]))[0] ?? subscription;
  }

  static async getOrgSubscriptionCached(organizationId: string): Promise<OrgSubscription | null> {
    const cached = this.subscriptionCache.get(organizationId);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }

    const value = await this.getOrgSubscription(organizationId);
    this.subscriptionCache.set(organizationId, {
      value,
      expiresAt: Date.now() + SUBSCRIPTION_CACHE_TTL_MS,
    });
    return value;
  }

  static async getAllSubscriptions(
    filters: SubscriptionListFilters = {}
  ): Promise<{ data: OrgSubscription[]; total: number }> {
    const page = Math.max(1, filters.page ?? 1);
    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, filters.page_size ?? DEFAULT_PAGE_SIZE));
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    const search = filters.search?.trim();
    const organizationIds = search ? await this.findOrganizationIds(search) : null;
    if (organizationIds && organizationIds.length === 0) {
      return { data: [], total: 0 };
    }

    let query = supabase
      .from('org_subscriptions')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false });

    if (filters.status && filters.status !== 'all') {
      query = query.eq('status', filters.status);
    }
    if (filters.subscription_type && filters.subscription_type !== 'all') {
      query = query.eq('subscription_type', filters.subscription_type);
    }
    if (organizationIds) {
      query = query.in('organization_id', organizationIds);
    }

    const { data, error, count } = await query.range(from, to);
    if (error) {
      throw new SubscriptionServiceError(error.message, 500);
    }

    const subscriptions = rowsToRecords(data).map(toOrgSubscription);
    return {
      data: await this.hydrateSubscriptions(subscriptions),
      total: count ?? subscriptions.length,
    };
  }

  static async getSubscriptionHistory(organizationId: string): Promise<OrgSubscriptionHistory[]> {
    const { data, error } = await supabase
      .from('subscription_ledger')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('status', 'completed')
      .order('created_at', { ascending: false });

    if (error) {
      throw new SubscriptionServiceError(error.message, 500);
    }

    return rowsToRecords(data).map(toHistory);
  }

  static async syncOrgFeatures(organizationId: string, effectiveModules: string[]): Promise<void> {
    const modules = modulesForFeatureSync(effectiveModules);
    const { error } = await supabase
      .from('users')
      .update({
        features: modules,
        updated_at: new Date().toISOString(),
      })
      .eq('id', organizationId)
      .eq('role', 'organization');

    if (error) {
      throw new SubscriptionServiceError(error.message, 500);
    }

    clearAuthorizationCaches();
    this.clearSubscriptionCache(organizationId);
  }

  static async checkAndProcessExpiry(): Promise<void> {
    const now = new Date().toISOString();
    const { data, error } = await supabase
      .from('org_subscriptions')
      .select('*')
      .eq('status', 'active')
      .lte('end_date', now);

    if (error) {
      throw new SubscriptionServiceError(error.message, 500);
    }

    for (const subscription of rowsToRecords(data).map(toOrgSubscription)) {
      const graceEndDate =
        subscription.grace_end_date ??
        addDays(new Date(subscription.end_date), subscription.grace_period_days).toISOString();
      const nextStatus: SubscriptionStatus = subscription.grace_period_days > 0 ? 'grace' : 'expired';

      const { data: updatedData, error: updateError } = await supabase
        .from('org_subscriptions')
        .update({
          status: nextStatus,
          grace_end_date: graceEndDate,
        })
        .eq('id', subscription.id)
        .select()
        .single();

      if (updateError) {
        throw new SubscriptionServiceError(updateError.message, 500);
      }

      const updated = toOrgSubscription(asRecord(updatedData, 'organization subscription'));
      await this.logHistory({
        subscription: updated,
        action: nextStatus === 'grace' ? 'grace_started' : 'expired',
        oldPlanTemplateId: subscription.plan_template_id,
        newPlanTemplateId: updated.plan_template_id,
        oldModules: subscription.effective_modules,
        newModules: updated.effective_modules,
        oldEndDate: subscription.end_date,
        newEndDate: updated.end_date,
        performedBy: null,
        notes: nextStatus === 'grace' ? 'Subscription entered grace period' : 'Subscription expired without grace period',
      });
      this.clearSubscriptionCache(updated.organization_id);
    }
  }

  static async checkAndProcessGraceExpiry(): Promise<void> {
    const now = new Date().toISOString();
    const { data, error } = await supabase
      .from('org_subscriptions')
      .select('*')
      .in('status', ['grace', 'expired'])
      .not('grace_end_date', 'is', null)
      .lte('grace_end_date', now);

    if (error) {
      throw new SubscriptionServiceError(error.message, 500);
    }

    for (const subscription of rowsToRecords(data).map(toOrgSubscription)) {
      await this.freezeOrganization(subscription.organization_id, null, 'Grace period ended');
    }
  }

  static async freezeOrganization(
    organizationId: string,
    actorId?: string | null,
    notes?: string | null
  ): Promise<void> {
    const current = await this.requireOrgSubscription(organizationId);
    const frozenAt = new Date().toISOString();

    const { data, error } = await supabase
      .from('org_subscriptions')
      .update({
        status: 'frozen',
        frozen_at: frozenAt,
        last_modified_by: actorId ?? null,
      })
      .eq('organization_id', organizationId)
      .select()
      .single();

    if (error) {
      throw new SubscriptionServiceError(error.message, 500);
    }

    const frozen = toOrgSubscription(asRecord(data, 'organization subscription'));
    await this.suspendOrganization(organizationId);
    await this.deactivateOrganizationSessions(organizationId);
    await this.logHistory({
      subscription: frozen,
      action: 'frozen',
      oldPlanTemplateId: current.plan_template_id,
      newPlanTemplateId: frozen.plan_template_id,
      oldModules: current.effective_modules,
      newModules: frozen.effective_modules,
      oldEndDate: current.end_date,
      newEndDate: frozen.end_date,
      performedBy: actorId ?? null,
      notes: notes ?? null,
    });

    this.clearSubscriptionCache(organizationId);
  }

  static async reactivateOrganization(
    organizationId: string,
    actorId?: string | null,
    notes?: string | null
  ): Promise<OrgSubscription> {
    const current = await this.requireOrgSubscription(organizationId);

    const { data, error } = await supabase
      .from('org_subscriptions')
      .update({
        status: 'active',
        frozen_at: null,
        last_modified_by: actorId ?? null,
      })
      .eq('organization_id', organizationId)
      .select()
      .single();

    if (error) {
      throw new SubscriptionServiceError(error.message, 500);
    }

    const updated = toOrgSubscription(asRecord(data, 'organization subscription'));
    await this.restoreOrganizationStatus(organizationId);
    await this.syncOrgFeatures(organizationId, updated.effective_modules);
    await this.logHistory({
      subscription: updated,
      action: 'reactivated',
      oldPlanTemplateId: current.plan_template_id,
      newPlanTemplateId: updated.plan_template_id,
      oldModules: current.effective_modules,
      newModules: updated.effective_modules,
      oldEndDate: current.end_date,
      newEndDate: updated.end_date,
      performedBy: actorId ?? null,
      notes: notes ?? null,
    });

    this.clearSubscriptionCache(organizationId);
    return (await this.hydrateSubscriptions([updated]))[0] ?? updated;
  }

  static async sendExpiryNotifications(): Promise<void> {
    const now = new Date();
    const targets = [3, 7].map((days) => {
      const date = addDays(now, days);
      return {
        days,
        start: new Date(date.getFullYear(), date.getMonth(), date.getDate()).toISOString(),
        end: new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).toISOString(),
      };
    });

    for (const target of targets) {
      const { data, error } = await supabase
        .from('org_subscriptions')
        .select('*')
        .eq('status', 'active')
        .gte('end_date', target.start)
        .lt('end_date', target.end);

      if (error) {
        throw new SubscriptionServiceError(error.message, 500);
      }

      for (const subscription of rowsToRecords(data).map(toOrgSubscription)) {
        await this.createSubscriptionNotification(
          subscription.organization_id,
          `Subscription expires in ${target.days} days`,
          'Renew your subscription to avoid service interruption.',
          'subscription_expiring',
          { subscription_id: subscription.id, days_remaining: target.days }
        );
      }
    }

    const { data: graceRows, error: graceError } = await supabase
      .from('org_subscriptions')
      .select('*')
      .eq('status', 'grace');

    if (graceError) {
      throw new SubscriptionServiceError(graceError.message, 500);
    }

    for (const subscription of rowsToRecords(graceRows).map(toOrgSubscription)) {
      await this.createSubscriptionNotification(
        subscription.organization_id,
        'Subscription grace period active',
        'Renew now to prevent account freeze after the grace period ends.',
        'subscription_grace',
        { subscription_id: subscription.id, grace_end_date: subscription.grace_end_date }
      );
    }
  }

  static async createRequest(
    organizationId: string,
    input: CreateSubscriptionRequestInput
  ): Promise<OrgSubscriptionRequest> {
    await this.ensureOrganization(organizationId);

    const message = assertNonEmptyString(input.message, 'Message');
    const requestedModules = uniqueStrings(input.requested_modules ?? []);

    if (input.requested_plan_template_id) {
      await this.getPlanTemplateById(input.requested_plan_template_id, true);
    }
    if (requestedModules.length > 0) {
      await this.ensureKnownModules(requestedModules);
    }

    let transactionType = 'upgrade';
    if (input.request_type === 'upgrade') transactionType = 'upgrade';
    else if (input.request_type === 'downgrade') transactionType = 'downgrade';
    else if (input.request_type === 'add_module') transactionType = 'addon_add';
    else if (input.request_type === 'remove_module') transactionType = 'addon_remove';
    else if (input.request_type === 'renew') transactionType = 'renew';

    const { data, error } = await supabase
      .from('subscription_ledger')
      .insert({
        organization_id: organizationId,
        transaction_type: transactionType,
        status: 'pending',
        new_state: {
          plan_template_id: input.requested_plan_template_id ?? null,
          addon_modules: requestedModules
        },
        message,
      })
      .select()
      .single();

    if (error) {
      throw new SubscriptionServiceError(error.message, 500);
    }

    return toRequest(asRecord(data, 'subscription request'));
  }

  static async getRequests(filters: {
    status?: SubscriptionRequestStatus | 'all';
    organizationId?: string;
  } = {}): Promise<OrgSubscriptionRequest[]> {
    let query = supabase
      .from('subscription_ledger')
      .select('*')
      .neq('status', 'completed')
      .order('created_at', { ascending: false });

    if (filters.status && filters.status !== 'all') {
      query = query.eq('status', filters.status);
    }
    if (filters.organizationId) {
      query = query.eq('organization_id', filters.organizationId);
    }

    const { data, error } = await query;
    if (error) {
      throw new SubscriptionServiceError(error.message, 500);
    }

    return this.hydrateRequests(rowsToRecords(data).map(toRequest));
  }

  static async processRequest(
    requestId: string,
    input: ProcessSubscriptionRequestInput,
    actorId?: string | null
  ): Promise<OrgSubscriptionRequest> {
    const existing = await this.getRequestById(requestId);
    if (existing.status !== 'pending') {
      throw new SubscriptionServiceError('Only pending requests can be processed');
    }

    if (input.status === 'approved') {
      await this.applyRequestChanges(existing, input.apply_changes ?? null, actorId ?? null);
    }

    const { data, error } = await supabase
      .from('subscription_ledger')
      .update({
        status: input.status,
        admin_response: input.admin_response ?? null,
        performed_by: actorId ?? null,
        responded_at: new Date().toISOString(),
      })
      .eq('id', requestId)
      .select()
      .single();

    if (error) {
      throw new SubscriptionServiceError(error.message, 500);
    }

    return toRequest(asRecord(data, 'subscription request'));
  }

  private static async requireOrgSubscription(organizationId: string): Promise<OrgSubscription> {
    const subscription = await this.getOrgSubscription(organizationId);
    if (!subscription) {
      throw new SubscriptionServiceError('Subscription not found', 404);
    }
    return subscription;
  }

  private static async ensureOrganization(organizationId: string): Promise<void> {
    const { data, error } = await supabase
      .from('users')
      .select('id')
      .eq('id', organizationId)
      .eq('role', 'organization')
      .maybeSingle();

    if (error) {
      throw new SubscriptionServiceError(error.message, 500);
    }
    if (!data) {
      throw new SubscriptionServiceError('Organization not found', 404);
    }
  }

  private static async getPlanTemplateById(id: string, includeInactive = false): Promise<SubscriptionPlanTemplate> {
    let query = supabase
      .from('subscription_catalog')
      .select('*')
      .eq('item_type', 'plan')
      .eq('id', id);

    if (!includeInactive) {
      query = query.eq('is_active', true);
    }

    const { data, error } = await query.maybeSingle();
    if (error) {
      throw new SubscriptionServiceError(error.message, 500);
    }
    if (!data) {
      throw new SubscriptionServiceError('Plan template not found', 404);
    }

    return toPlanTemplate(asRecord(data, 'plan template'));
  }

  private static async ensureKnownModules(moduleKeys: string[]): Promise<void> {
    const keys = uniqueStrings(moduleKeys);
    if (keys.length === 0) {
      return;
    }

    const { data, error } = await supabase
      .from('subscription_catalog')
      .select('key')
      .eq('item_type', 'addon')
      .in('key', keys);

    if (error) {
      throw new SubscriptionServiceError(error.message, 500);
    }

    const found = new Set(rowsToRecords(data).map((row) => requiredString(row, 'key')));
    const missing = keys.filter((key) => !found.has(key));
    if (missing.length > 0) {
      throw new SubscriptionServiceError(`Unknown subscription modules: ${missing.join(', ')}`);
    }
  }

  private static async resolveAddonSelection(
    requestedAddonModules: string[],
    includedModules: string[]
  ): Promise<{ addonKeys: string[]; addons: SubscriptionAddonModule[] }> {
    const addonKeys = uniqueStrings(requestedAddonModules);
    if (addonKeys.length === 0) {
      return { addonKeys: [], addons: [] };
    }

    const includedSet = new Set(includedModules);
    const alreadyIncluded = addonKeys.filter((moduleKey) => includedSet.has(moduleKey));
    if (alreadyIncluded.length > 0) {
      throw new SubscriptionServiceError(`Modules already included in plan: ${alreadyIncluded.join(', ')}`);
    }

    const { data, error } = await supabase
      .from('subscription_catalog')
      .select('*')
      .eq('item_type', 'addon')
      .in('key', addonKeys)
      .eq('is_active', true);

    if (error) {
      throw new SubscriptionServiceError(error.message, 500);
    }

    const addons = rowsToRecords(data).map(toAddonModule);
    const found = new Set(addons.map((addon) => addon.module_key));
    const missing = addonKeys.filter((moduleKey) => !found.has(moduleKey));
    if (missing.length > 0) {
      throw new SubscriptionServiceError(`Inactive or unknown add-on modules: ${missing.join(', ')}`);
    }

    const addonByKey = new Map(addons.map((addon) => [addon.module_key, addon]));
    return {
      addonKeys,
      addons: addonKeys.map((moduleKey) => addonByKey.get(moduleKey)).filter((addon): addon is SubscriptionAddonModule => Boolean(addon)),
    };
  }

  private static calculateTotalPrice(
    plan: SubscriptionPlanTemplate,
    addons: readonly SubscriptionAddonModule[]
  ): number {
    return addons.reduce((total, addon) => total + addon.price, plan.base_price);
  }

  private static resolveUpdateHistoryAction(
    current: OrgSubscription,
    updated: OrgSubscription,
    newPlan: SubscriptionPlanTemplate
  ): SubscriptionHistoryAction {
    if (current.status !== 'frozen' && updated.status === 'frozen') {
      return 'frozen';
    }
    if (current.status === 'frozen' && updated.status === 'active') {
      return 'reactivated';
    }
    if (current.plan_template_id !== updated.plan_template_id) {
      const currentOrder = current.plan_template?.display_order ?? 0;
      return newPlan.display_order >= currentOrder ? 'upgraded' : 'downgraded';
    }
    if (!compareSets(current.addon_modules, updated.addon_modules)) {
      return updated.addon_modules.length >= current.addon_modules.length ? 'addon_added' : 'addon_removed';
    }
    if (current.end_date !== updated.end_date) {
      return 'renewed';
    }
    if (updated.status === 'cancelled') {
      return 'cancelled';
    }
    return 'renewed';
  }

  private static async hydrateSubscriptions(subscriptions: OrgSubscription[]): Promise<OrgSubscription[]> {
    if (subscriptions.length === 0) {
      return [];
    }

    const planIds = uniqueStrings(subscriptions.map((subscription) => subscription.plan_template_id));
    const organizationIds = uniqueStrings(subscriptions.map((subscription) => subscription.organization_id));

    const [plansResult, organizationsResult] = await Promise.all([
      supabase.from('subscription_catalog').select('*').eq('item_type', 'plan').in('id', planIds),
      supabase.from('users').select('id, name, email, profile_image, status').in('id', organizationIds),
    ]);

    if (plansResult.error) {
      throw new SubscriptionServiceError(plansResult.error.message, 500);
    }
    if (organizationsResult.error) {
      throw new SubscriptionServiceError(organizationsResult.error.message, 500);
    }

    const plans = new Map(rowsToRecords(plansResult.data).map((row) => {
      const plan = toPlanTemplate(row);
      return [plan.id, plan] as const;
    }));
    const organizations = new Map(rowsToRecords(organizationsResult.data).map((row) => {
      const organization = toOrganizationSummary(row);
      return [organization.id, organization] as const;
    }));

    return subscriptions.map((subscription) => {
      const hydrated: OrgSubscription = { ...subscription };
      const plan = plans.get(subscription.plan_template_id);
      const organization = organizations.get(subscription.organization_id);
      if (plan) {
        hydrated.plan_template = plan;
      }
      if (organization) {
        hydrated.organization = organization;
      }
      return hydrated;
    });
  }

  private static async hydrateRequests(requests: OrgSubscriptionRequest[]): Promise<OrgSubscriptionRequest[]> {
    if (requests.length === 0) {
      return [];
    }

    const organizationIds = uniqueStrings(requests.map((request) => request.organization_id));
    const planIds = uniqueStrings(
      requests
        .map((request) => request.requested_plan_template_id)
        .filter((planId): planId is string => Boolean(planId))
    );

    const [organizationsResult, plansResult] = await Promise.all([
      supabase.from('users').select('id, name, email, profile_image, status').in('id', organizationIds),
      planIds.length > 0
        ? supabase.from('subscription_catalog').select('*').eq('item_type', 'plan').in('id', planIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (organizationsResult.error) {
      throw new SubscriptionServiceError(organizationsResult.error.message, 500);
    }
    if (plansResult.error) {
      throw new SubscriptionServiceError(plansResult.error.message, 500);
    }

    const organizations = new Map(rowsToRecords(organizationsResult.data).map((row) => {
      const organization = toOrganizationSummary(row);
      return [organization.id, organization] as const;
    }));
    const plans = new Map(rowsToRecords(plansResult.data).map((row) => {
      const plan = toPlanTemplate(row);
      return [plan.id, plan] as const;
    }));

    return requests.map((request) => {
      const hydrated: OrgSubscriptionRequest = { ...request };
      const organization = organizations.get(request.organization_id);
      if (organization) {
        hydrated.organization = organization;
      }
      if (request.requested_plan_template_id) {
        hydrated.requested_plan_template = plans.get(request.requested_plan_template_id) ?? null;
      }
      return hydrated;
    });
  }

  private static async logHistory(input: {
    subscription: OrgSubscription;
    action: SubscriptionHistoryAction;
    oldPlanTemplateId?: string | null;
    newPlanTemplateId?: string | null;
    oldModules?: string[] | null;
    newModules?: string[] | null;
    oldEndDate?: string | null;
    newEndDate?: string | null;
    performedBy?: string | null;
    notes?: string | null;
  }): Promise<void> {
    let transactionType = 'upgrade';
    if (input.action === 'created') transactionType = 'create';
    else if (input.action === 'renewed') transactionType = 'renew';
    else if (input.action === 'upgraded') transactionType = 'upgrade';
    else if (input.action === 'downgraded') transactionType = 'downgrade';
    else if (input.action === 'addon_added') transactionType = 'addon_add';
    else if (input.action === 'addon_removed') transactionType = 'addon_remove';
    else if (input.action === 'expired') transactionType = 'expire';
    else if (input.action === 'grace_started') transactionType = 'grace_start';
    else if (input.action === 'frozen') transactionType = 'freeze';
    else if (input.action === 'reactivated') transactionType = 'reactivate';
    else if (input.action === 'cancelled') transactionType = 'cancel';

    const { error } = await supabase.from('subscription_ledger').insert({
      organization_id: input.subscription.organization_id,
      transaction_type: transactionType,
      status: 'completed',
      old_state: {
        plan_template_id: input.oldPlanTemplateId ?? null,
        addon_modules: input.oldModules ?? null,
        end_date: input.oldEndDate ?? null,
      },
      new_state: {
        plan_template_id: input.newPlanTemplateId ?? null,
        addon_modules: input.newModules ?? null,
        end_date: input.newEndDate ?? null,
      },
      performed_by: input.performedBy ?? null,
      message: input.notes ?? null,
    });

    if (error) {
      throw new SubscriptionServiceError(error.message, 500);
    }
  }

  private static async findOrganizationIds(search: string): Promise<string[]> {
    const term = search.trim();
    if (term.length === 0) {
      return [];
    }
    const pattern = `%${term}%`;
    const [nameResult, emailResult] = await Promise.all([
      supabase
        .from('users')
        .select('id')
        .eq('role', 'organization')
        .ilike('name', pattern)
        .limit(200),
      supabase
        .from('users')
        .select('id')
        .eq('role', 'organization')
        .ilike('email', pattern)
        .limit(200),
    ]);

    if (nameResult.error) {
      throw new SubscriptionServiceError(nameResult.error.message, 500);
    }
    if (emailResult.error) {
      throw new SubscriptionServiceError(emailResult.error.message, 500);
    }

    return uniqueStrings([
      ...rowsToRecords(nameResult.data).map((row) => requiredString(row, 'id')),
      ...rowsToRecords(emailResult.data).map((row) => requiredString(row, 'id')),
    ]);
  }

  private static async suspendOrganization(organizationId: string): Promise<void> {
    const { error } = await supabase
      .from('users')
      .update({
        status: 'suspended',
        updated_at: new Date().toISOString(),
      })
      .eq('id', organizationId)
      .eq('role', 'organization');

    if (error) {
      throw new SubscriptionServiceError(error.message, 500);
    }
  }

  private static async restoreOrganizationStatus(organizationId: string): Promise<void> {
    const { error } = await supabase
      .from('users')
      .update({
        status: 'active',
        updated_at: new Date().toISOString(),
      })
      .eq('id', organizationId)
      .eq('role', 'organization');

    if (error) {
      throw new SubscriptionServiceError(error.message, 500);
    }
  }

  private static async deactivateOrganizationSessions(organizationId: string): Promise<void> {
    const [orgUserResult, childUsersResult] = await Promise.all([
      supabase.from('users').select('id').eq('id', organizationId),
      supabase.from('users').select('id').eq('organization_id', organizationId),
    ]);

    if (orgUserResult.error) {
      throw new SubscriptionServiceError(orgUserResult.error.message, 500);
    }
    if (childUsersResult.error) {
      throw new SubscriptionServiceError(childUsersResult.error.message, 500);
    }

    const userIds = uniqueStrings([
      ...rowsToRecords(orgUserResult.data).map((row) => requiredString(row, 'id')),
      ...rowsToRecords(childUsersResult.data).map((row) => requiredString(row, 'id')),
    ]);

    if (userIds.length === 0) {
      return;
    }

    const { error } = await supabase
      .from('user_sessions')
      .update({
        is_active: false,
        logout_at: new Date().toISOString(),
      })
      .in('user_id', userIds)
      .eq('is_active', true);

    if (error) {
      console.warn('[OrgSubscriptionService] Failed to deactivate organization sessions:', error.message);
    }
  }

  private static async createSubscriptionNotification(
    organizationId: string,
    title: string,
    body: string,
    actionType: string,
    metadata: Record<string, unknown>
  ): Promise<void> {
    const { error } = await supabase.from('notification').insert({
      user_id: organizationId,
      title,
      body,
      type: 'system_alert',
      priority: 'high',
      channels: ['in_app', 'email'],
      organization_id: organizationId,
      action_type: actionType,
      metadata,
    });

    if (error) {
      console.warn('[OrgSubscriptionService] Failed to create subscription notification:', error.message);
    }
  }

  private static async getRequestById(id: string): Promise<OrgSubscriptionRequest> {
    const { data, error } = await supabase
      .from('subscription_ledger')
      .select('*')
      .neq('status', 'completed')
      .eq('id', id)
      .maybeSingle();

    if (error) {
      throw new SubscriptionServiceError(error.message, 500);
    }
    if (!data) {
      throw new SubscriptionServiceError('Subscription request not found', 404);
    }

    return toRequest(asRecord(data, 'subscription request'));
  }

  private static async applyRequestChanges(
    request: OrgSubscriptionRequest,
    applyChanges: UpdateSubscriptionInput | null,
    actorId: string | null
  ): Promise<void> {
    if (applyChanges) {
      await this.updateSubscription(request.organization_id, applyChanges, actorId);
      return;
    }

    if (
      (request.request_type === 'upgrade' || request.request_type === 'downgrade') &&
      request.requested_plan_template_id
    ) {
      await this.updateSubscription(
        request.organization_id,
        { plan_template_id: request.requested_plan_template_id },
        actorId
      );
      return;
    }

    if (request.request_type === 'add_module' && request.requested_modules.length > 0) {
      await this.addAddon(request.organization_id, request.requested_modules, actorId);
      return;
    }

    if (request.request_type === 'remove_module' && request.requested_modules.length > 0) {
      await this.removeAddon(request.organization_id, request.requested_modules, actorId);
    }
  }
}



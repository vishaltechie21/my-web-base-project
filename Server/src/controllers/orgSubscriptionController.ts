import type { Request, Response } from 'express';
import type { CustomRequest } from '../middleware/auth.js';
import {
  OrgSubscriptionService,
  SubscriptionServiceError,
} from '../services/orgSubscriptionService.js';
import type {
  CreateAddonModuleInput,
  CreatePlanTemplateInput,
  CreateSubscriptionInput,
  CreateSubscriptionRequestInput,
  ModuleCategory,
  ProcessSubscriptionRequestInput,
  RenewSubscriptionInput,
  SubscriptionListFilters,
  SubscriptionRequestStatus,
  SubscriptionStatus,
  SubscriptionType,
  UpdateAddonModuleInput,
  UpdatePlanTemplateInput,
  UpdateSubscriptionInput,
} from '../types/subscription.js';

type RequestBody = Record<string, unknown>;

function asBody(value: unknown): RequestBody {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as RequestBody
    : {};
}

function stringValue(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function nullableStringValue(value: unknown): string | null | undefined {
  if (value === null) {
    return null;
  }
  return stringValue(value);
}

function numberValue(value: unknown): number | undefined {
  if (typeof value === 'number') {
    return value;
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

function booleanValue(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined;
}

function stringArrayValue(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }
  return value.filter((item): item is string => typeof item === 'string');
}

function hasOwn(input: RequestBody, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(input, key);
}

function sendError(res: Response, error: unknown): void {
  if (error instanceof SubscriptionServiceError) {
    res.status(error.statusCode).json({ success: false, error: error.message });
    return;
  }

  console.error('[OrgSubscriptionController] Unexpected error:', error);
  res.status(500).json({
    success: false,
    error: error instanceof Error ? error.message : 'Internal server error',
  });
}

function actorId(req: Request): string | null {
  return (req as CustomRequest).userId ?? null;
}

function ownOrganizationId(req: Request): string | null {
  const customReq = req as CustomRequest;
  if (customReq.userRole === 'organization') {
    return customReq.userId ?? null;
  }
  return customReq.organizationId ?? null;
}

function requireParam(req: Request, key: string): string {
  const value = req.params[key];
  if (!value) {
    throw new SubscriptionServiceError(`${key} is required`, 400);
  }
  return value;
}

function parsePlanCreate(body: RequestBody): CreatePlanTemplateInput {
  return {
    name: stringValue(body.name) ?? '',
    slug: stringValue(body.slug) ?? stringValue(body.name) ?? '',
    description: nullableStringValue(body.description) ?? null,
    base_price: numberValue(body.base_price) ?? 0,
    included_modules: stringArrayValue(body.included_modules) ?? [],
    max_users: numberValue(body.max_users) ?? 0,
    display_order: numberValue(body.display_order) ?? 0,
    is_active: booleanValue(body.is_active) ?? true,
  };
}

function parsePlanUpdate(body: RequestBody): UpdatePlanTemplateInput {
  const input: UpdatePlanTemplateInput = {};
  if (hasOwn(body, 'name')) input.name = stringValue(body.name) ?? '';
  if (hasOwn(body, 'slug')) input.slug = stringValue(body.slug) ?? '';
  if (hasOwn(body, 'description')) input.description = nullableStringValue(body.description) ?? null;
  if (hasOwn(body, 'base_price')) input.base_price = numberValue(body.base_price) ?? Number.NaN;
  if (hasOwn(body, 'included_modules')) input.included_modules = stringArrayValue(body.included_modules) ?? [];
  if (hasOwn(body, 'max_users')) input.max_users = numberValue(body.max_users) ?? Number.NaN;
  if (hasOwn(body, 'display_order')) input.display_order = numberValue(body.display_order) ?? Number.NaN;
  if (hasOwn(body, 'is_active')) input.is_active = booleanValue(body.is_active) ?? false;
  return input;
}

function parseAddonCreate(body: RequestBody): CreateAddonModuleInput {
  return {
    module_key: stringValue(body.module_key) ?? '',
    display_name: stringValue(body.display_name) ?? '',
    description: nullableStringValue(body.description) ?? null,
    price: numberValue(body.price) ?? 0,
    icon: nullableStringValue(body.icon) ?? null,
    category: (stringValue(body.category) ?? 'crm') as ModuleCategory,
    is_active: booleanValue(body.is_active) ?? true,
  };
}

function parseAddonUpdate(body: RequestBody): UpdateAddonModuleInput {
  const input: UpdateAddonModuleInput = {};
  if (hasOwn(body, 'module_key')) input.module_key = stringValue(body.module_key) ?? '';
  if (hasOwn(body, 'display_name')) input.display_name = stringValue(body.display_name) ?? '';
  if (hasOwn(body, 'description')) input.description = nullableStringValue(body.description) ?? null;
  if (hasOwn(body, 'price')) input.price = numberValue(body.price) ?? Number.NaN;
  if (hasOwn(body, 'icon')) input.icon = nullableStringValue(body.icon) ?? null;
  if (hasOwn(body, 'category')) {
    const category = stringValue(body.category);
    if (category !== undefined) input.category = category as ModuleCategory;
  }
  if (hasOwn(body, 'is_active')) input.is_active = booleanValue(body.is_active) ?? false;
  return input;
}

function parseCreateSubscription(body: RequestBody): CreateSubscriptionInput {
  const input: CreateSubscriptionInput = {
    plan_template_id: stringValue(body.plan_template_id) ?? '',
    subscription_type: (stringValue(body.subscription_type) ?? 'subscription') as SubscriptionType,
    duration_days: numberValue(body.duration_days) ?? 30,
  };
  const gracePeriodDays = numberValue(body.grace_period_days);
  const addonModules = stringArrayValue(body.addon_modules);
  const startDate = stringValue(body.start_date);
  const notes = nullableStringValue(body.notes);
  const maxUsers = numberValue(body.max_users);
  if (gracePeriodDays !== undefined) input.grace_period_days = gracePeriodDays;
  if (addonModules !== undefined) input.addon_modules = addonModules;
  if (startDate !== undefined) input.start_date = startDate;
  if (notes !== undefined) input.notes = notes;
  if (maxUsers !== undefined) input.max_users = maxUsers;
  return input;
}

function parseUpdateSubscription(body: RequestBody): UpdateSubscriptionInput {
  const input: UpdateSubscriptionInput = {};
  if (hasOwn(body, 'plan_template_id')) {
    const value = stringValue(body.plan_template_id);
    if (value !== undefined) input.plan_template_id = value;
  }
  if (hasOwn(body, 'subscription_type')) {
    const value = stringValue(body.subscription_type);
    if (value !== undefined) input.subscription_type = value as SubscriptionType;
  }
  if (hasOwn(body, 'status')) {
    const value = stringValue(body.status);
    if (value !== undefined) input.status = value as SubscriptionStatus;
  }
  if (hasOwn(body, 'addon_modules')) input.addon_modules = stringArrayValue(body.addon_modules) ?? [];
  if (hasOwn(body, 'start_date')) {
    const value = stringValue(body.start_date);
    if (value !== undefined) input.start_date = value;
  }
  if (hasOwn(body, 'end_date')) {
    const value = stringValue(body.end_date);
    if (value !== undefined) input.end_date = value;
  }
  if (hasOwn(body, 'grace_period_days')) {
    const value = numberValue(body.grace_period_days);
    if (value !== undefined) input.grace_period_days = value;
  }
  if (hasOwn(body, 'notes')) {
    const value = nullableStringValue(body.notes);
    if (value !== undefined) input.notes = value;
  }
  if (hasOwn(body, 'max_users')) {
    const value = numberValue(body.max_users);
    if (value !== undefined) input.max_users = value;
  }
  return input;
}

function parseRenewSubscription(body: RequestBody): RenewSubscriptionInput {
  const input: RenewSubscriptionInput = {
    duration_days: numberValue(body.duration_days) ?? 30,
  };
  const gracePeriodDays = numberValue(body.grace_period_days);
  const notes = nullableStringValue(body.notes);
  if (gracePeriodDays !== undefined) input.grace_period_days = gracePeriodDays;
  if (notes !== undefined) input.notes = notes;
  return input;
}

function parseRequestCreate(body: RequestBody): CreateSubscriptionRequestInput {
  const input: CreateSubscriptionRequestInput = {
    request_type: stringValue(body.request_type) as CreateSubscriptionRequestInput['request_type'],
    message: stringValue(body.message) ?? '',
  };
  const requestedPlanTemplateId = nullableStringValue(body.requested_plan_template_id);
  const requestedModules = stringArrayValue(body.requested_modules);
  if (requestedPlanTemplateId !== undefined) input.requested_plan_template_id = requestedPlanTemplateId;
  if (requestedModules !== undefined) input.requested_modules = requestedModules;
  return input;
}

function parseRequestProcess(body: RequestBody): ProcessSubscriptionRequestInput {
  const input: ProcessSubscriptionRequestInput = {
    status: stringValue(body.status) as 'approved' | 'rejected',
    apply_changes: hasOwn(body, 'apply_changes') ? parseUpdateSubscription(asBody(body.apply_changes)) : null,
  };
  const adminResponse = nullableStringValue(body.admin_response);
  if (adminResponse !== undefined) input.admin_response = adminResponse;
  return input;
}

export class OrgSubscriptionController {
  static async getPlanTemplates(req: Request, res: Response): Promise<void> {
    try {
      const includeInactive = req.query.includeInactive === 'true';
      const data = await OrgSubscriptionService.getPlanTemplates(includeInactive);
      res.json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }

  static async createPlanTemplate(req: Request, res: Response): Promise<void> {
    try {
      const data = await OrgSubscriptionService.createPlanTemplate(parsePlanCreate(asBody(req.body)));
      res.status(201).json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }

  static async updatePlanTemplate(req: Request, res: Response): Promise<void> {
    try {
      const data = await OrgSubscriptionService.updatePlanTemplate(
        requireParam(req, 'id'),
        parsePlanUpdate(asBody(req.body))
      );
      res.json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }

  static async deletePlanTemplate(req: Request, res: Response): Promise<void> {
    try {
      await OrgSubscriptionService.deletePlanTemplate(requireParam(req, 'id'));
      res.json({ success: true });
    } catch (error) {
      sendError(res, error);
    }
  }

  static async getAddonModules(req: Request, res: Response): Promise<void> {
    try {
      const includeInactive = req.query.includeInactive === 'true';
      const data = await OrgSubscriptionService.getAddonModules(includeInactive);
      res.json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }

  static async createAddonModule(req: Request, res: Response): Promise<void> {
    try {
      const data = await OrgSubscriptionService.createAddonModule(parseAddonCreate(asBody(req.body)));
      res.status(201).json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }

  static async updateAddonModule(req: Request, res: Response): Promise<void> {
    try {
      const data = await OrgSubscriptionService.updateAddonModule(
        requireParam(req, 'id'),
        parseAddonUpdate(asBody(req.body))
      );
      res.json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }

  static async getAllSubscriptions(req: Request, res: Response): Promise<void> {
    try {
      const filters: SubscriptionListFilters = {};
      const status = stringValue(req.query.status) as SubscriptionStatus | 'all' | undefined;
      const subscriptionType = stringValue(req.query.subscription_type) as SubscriptionType | 'all' | undefined;
      const search = stringValue(req.query.search);
      const page = numberValue(req.query.page);
      const pageSize = numberValue(req.query.page_size);
      if (status !== undefined) filters.status = status;
      if (subscriptionType !== undefined) filters.subscription_type = subscriptionType;
      if (search !== undefined) filters.search = search;
      if (page !== undefined) filters.page = page;
      if (pageSize !== undefined) filters.page_size = pageSize;
      const result = await OrgSubscriptionService.getAllSubscriptions(filters);
      res.json({ success: true, data: result.data, total: result.total });
    } catch (error) {
      sendError(res, error);
    }
  }

  static async getOrgSubscriptionDetails(req: Request, res: Response): Promise<void> {
    try {
      const orgId = requireParam(req, 'orgId');
      const [subscription, history, requests] = await Promise.all([
        OrgSubscriptionService.getOrgSubscription(orgId),
        OrgSubscriptionService.getSubscriptionHistory(orgId),
        OrgSubscriptionService.getRequests({ organizationId: orgId }),
      ]);
      res.json({ success: true, data: { subscription, history, requests } });
    } catch (error) {
      sendError(res, error);
    }
  }

  static async createSubscription(req: Request, res: Response): Promise<void> {
    try {
      const data = await OrgSubscriptionService.createSubscription(
        requireParam(req, 'orgId'),
        parseCreateSubscription(asBody(req.body)),
        actorId(req)
      );
      res.status(201).json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }

  static async updateSubscription(req: Request, res: Response): Promise<void> {
    try {
      const body = asBody(req.body);
      const mode = stringValue(body.mode);
      const data = mode === 'renew'
        ? await OrgSubscriptionService.renewSubscription(requireParam(req, 'orgId'), parseRenewSubscription(body), actorId(req))
        : await OrgSubscriptionService.updateSubscription(requireParam(req, 'orgId'), parseUpdateSubscription(body), actorId(req));
      res.json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }

  static async addAddon(req: Request, res: Response): Promise<void> {
    try {
      const data = await OrgSubscriptionService.addAddon(
        requireParam(req, 'orgId'),
        stringArrayValue(asBody(req.body).module_keys) ?? [],
        actorId(req)
      );
      res.json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }

  static async removeAddon(req: Request, res: Response): Promise<void> {
    try {
      const data = await OrgSubscriptionService.removeAddon(
        requireParam(req, 'orgId'),
        stringArrayValue(asBody(req.body).module_keys) ?? [],
        actorId(req)
      );
      res.json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }

  static async freezeOrganization(req: Request, res: Response): Promise<void> {
    try {
      await OrgSubscriptionService.freezeOrganization(
        requireParam(req, 'orgId'),
        actorId(req),
        nullableStringValue(asBody(req.body).notes) ?? null
      );
      res.json({ success: true });
    } catch (error) {
      sendError(res, error);
    }
  }

  static async reactivateOrganization(req: Request, res: Response): Promise<void> {
    try {
      const data = await OrgSubscriptionService.reactivateOrganization(
        requireParam(req, 'orgId'),
        actorId(req),
        nullableStringValue(asBody(req.body).notes) ?? null
      );
      res.json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }

  static async getRequests(req: Request, res: Response): Promise<void> {
    try {
      const status = stringValue(req.query.status) as SubscriptionRequestStatus | 'all' | undefined;
      const data = await OrgSubscriptionService.getRequests(status === undefined ? {} : { status });
      res.json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }

  static async processRequest(req: Request, res: Response): Promise<void> {
    try {
      const data = await OrgSubscriptionService.processRequest(
        requireParam(req, 'id'),
        parseRequestProcess(asBody(req.body)),
        actorId(req)
      );
      res.json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }

  static async getMySubscription(req: Request, res: Response): Promise<void> {
    try {
      const orgId = ownOrganizationId(req);
      if (!orgId) {
        throw new SubscriptionServiceError('Organization context is required', 400);
      }
      const [subscription, history] = await Promise.all([
        OrgSubscriptionService.getOrgSubscription(orgId),
        OrgSubscriptionService.getSubscriptionHistory(orgId),
      ]);
      res.json({ success: true, data: { subscription, history } });
    } catch (error) {
      sendError(res, error);
    }
  }

  static async getMyRequests(req: Request, res: Response): Promise<void> {
    try {
      const orgId = ownOrganizationId(req);
      if (!orgId) {
        throw new SubscriptionServiceError('Organization context is required', 400);
      }
      const data = await OrgSubscriptionService.getRequests({ organizationId: orgId });
      res.json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }

  static async createMyRequest(req: Request, res: Response): Promise<void> {
    try {
      const orgId = ownOrganizationId(req);
      if (!orgId) {
        throw new SubscriptionServiceError('Organization context is required', 400);
      }
      const data = await OrgSubscriptionService.createRequest(orgId, parseRequestCreate(asBody(req.body)));
      res.status(201).json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }
}


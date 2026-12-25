/**
 * Hospital Management (HMS) — patient endpoints.
 *
 * Mounted at /api/hospital/patients. Route-level permission checks live in
 * Server/src/routes/hospitalPatients.ts (`authz.hospital.patients*`); this
 * controller owns tenant resolution, request parsing and status mapping.
 */
import type { Request, Response } from 'express';
import type { CustomRequest } from '../middleware/auth.js';
import { AuthorizationService } from '../authorization/AuthorizationService.js';
import {
  HospitalPatientService,
  type HospitalPatientListFilters,
} from '../services/hospitalPatientService.js';

// ---------------------------------------------------------------------------
// Request helpers
// ---------------------------------------------------------------------------

interface HospitalScope {
  userId: string;
  userRole: string;
  /** `null` means "administrator, every organization". */
  organizationId: string | null;
}

/**
 * Tenant resolution.
 *
 * Administrators may narrow to one tenant with `?organizationId=`, and see
 * everything when they do not. Every other role is pinned to its own tenant —
 * an organization id in the request body is never trusted.
 */
function resolveScope(req: Request): HospitalScope | null {
  const typed = req as CustomRequest;
  const userId = typed.userId;
  const userRole = typed.userRole;

  if (!userId || !userRole) return null;

  if (userRole === 'administrator') {
    return { userId, userRole, organizationId: readQueryString(req, 'organizationId') };
  }

  return { userId, userRole, organizationId: typed.organizationId || userId };
}

/** Administrators may name the tenant to write into; nobody else can. */
function resolveWriteOrganizationId(req: Request, scope: HospitalScope): string | null {
  if (scope.organizationId) return scope.organizationId;
  if (scope.userRole !== 'administrator') return null;

  const body = (req.body ?? {}) as Record<string, unknown>;
  for (const key of ['organization_id', 'organizationId']) {
    const value = body[key];
    if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  }
  return null;
}

function readQueryString(req: Request, key: string): string | null {
  const raw = req.query[key];
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function readQueryNumber(req: Request, key: string): number | undefined {
  const raw = readQueryString(req, key);
  if (raw === null) return undefined;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : undefined;
}

/** Soft-deleted patients stay hidden unless `isActive=false` or `isActive=all`. */
function readActiveFilter(req: Request): boolean | 'all' {
  const raw = readQueryString(req, 'isActive') ?? readQueryString(req, 'is_active');
  if (raw === null) return true;

  const value = raw.toLowerCase();
  if (value === 'all') return 'all';
  if (value === 'false' || value === '0') return false;
  return true;
}

/** Read a route param, answering 400 and returning null when it is missing. */
function requireParam(req: Request, res: Response, name: string): string | null {
  const value = req.params[name];
  if (typeof value !== 'string' || value.trim().length === 0) {
    res.status(400).json({ success: false, error: `${name} is required` });
    return null;
  }
  return value.trim();
}

function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (
    error &&
    typeof error === 'object' &&
    typeof (error as { message?: unknown }).message === 'string'
  ) {
    return (error as { message: string }).message;
  }
  return 'Internal server error';
}

/** Service errors carry the HTTP status they want; anything else is a 500. */
function fail(res: Response, error: unknown): void {
  let status = 500;
  if (error && typeof error === 'object' && 'status' in error) {
    const candidate = (error as { status?: unknown }).status;
    if (typeof candidate === 'number' && candidate >= 400 && candidate <= 599) {
      status = candidate;
    }
  }
  res.status(status).json({ success: false, error: messageOf(error) });
}

// ---------------------------------------------------------------------------
// Controller
// ---------------------------------------------------------------------------

export class HospitalPatientController {
  /**
   * GET /api/hospital/patients
   * Filters: search (name / mobile / UHID), isActive, from, to. Always paginated.
   */
  static async listPatients(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req);
      if (!scope) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const filters: HospitalPatientListFilters = {
        page: readQueryNumber(req, 'page'),
        limit: readQueryNumber(req, 'limit'),
        search: readQueryString(req, 'search') ?? undefined,
        from: readQueryString(req, 'from') ?? undefined,
        to: readQueryString(req, 'to') ?? undefined,
        sortBy: readQueryString(req, 'sortBy') ?? undefined,
        sortOrder: readQueryString(req, 'sortOrder') === 'asc' ? 'asc' : 'desc',
        isActive: readActiveFilter(req),
      };

      const result = await HospitalPatientService.listPatients(scope.organizationId, filters);

      res.json({
        success: true,
        data: result.data,
        total: result.total,
        page: result.page,
        limit: result.limit,
        totalPages: result.totalPages,
      });
    } catch (error) {
      fail(res, error);
    }
  }

  /** GET /api/hospital/patients/:id — patient, emergency contacts and computed_age. */
  static async getPatientById(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req);
      if (!scope) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const id = requireParam(req, res, 'id');
      if (!id) return;

      const patient = await HospitalPatientService.getPatientById(scope.organizationId, id);
      if (!patient) {
        res.status(404).json({ success: false, error: 'Patient not found' });
        return;
      }

      res.json({ success: true, data: patient });
    } catch (error) {
      fail(res, error);
    }
  }

  /** POST /api/hospital/patients — registers a patient and allocates its UHID. */
  static async createPatient(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req);
      if (!scope) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const organizationId = resolveWriteOrganizationId(req, scope);
      if (!organizationId) {
        res.status(400).json({
          success: false,
          error: 'organizationId is required when registering a patient as an administrator',
        });
        return;
      }

      const patient = await HospitalPatientService.createPatient(
        organizationId,
        scope.userId,
        (req.body ?? {}) as Record<string, unknown>
      );

      res.status(201).json({ success: true, data: patient });
    } catch (error) {
      fail(res, error);
    }
  }

  /** PUT /api/hospital/patients/:id */
  static async updatePatient(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req);
      if (!scope) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const id = requireParam(req, res, 'id');
      if (!id) return;

      const patient = await HospitalPatientService.updatePatient(
        scope.organizationId,
        id,
        (req.body ?? {}) as Record<string, unknown>
      );

      res.json({ success: true, data: patient });
    } catch (error) {
      fail(res, error);
    }
  }

  /**
   * DELETE /api/hospital/patients/:id
   * Soft delete only — sets `is_active = false`. Patient rows are never removed.
   */
  static async deactivatePatient(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req);
      if (!scope) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const id = requireParam(req, res, 'id');
      if (!id) return;

      const patient = await HospitalPatientService.deactivatePatient(scope.organizationId, id);

      res.json({ success: true, data: patient, message: 'Patient deactivated' });
    } catch (error) {
      fail(res, error);
    }
  }

  /**
   * GET /api/hospital/patients/:id/history
   * Appointments, prescriptions, lab orders and invoices for one patient.
   */
  static async getMedicalHistory(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req);
      if (!scope) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const id = requireParam(req, res, 'id');
      if (!id) return;

      // Opening a patient does not entitle everyone to all of it: the lab does
      // not see invoices, and billing does not see prescriptions.
      const ctx = (req as CustomRequest).authContext;
      const may = async (action: string) =>
        ctx ? AuthorizationService.can(ctx, 'hospital', action) : false;
      const [appointments, prescriptions, labOrders, invoices] = await Promise.all([
        may('appointments.view'),
        may('prescriptions.view'),
        may('lab.view'),
        may('billing.view'),
      ]);

      const history = await HospitalPatientService.getMedicalHistory(
        scope.organizationId,
        id,
        readQueryNumber(req, 'limit'),
        { appointments, prescriptions, labOrders, invoices }
      );

      res.json({ success: true, data: history });
    } catch (error) {
      fail(res, error);
    }
  }

  /** POST /api/hospital/patients/:id/contacts — add an emergency contact. */
  static async addContact(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req);
      if (!scope) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const id = requireParam(req, res, 'id');
      if (!id) return;

      const contact = await HospitalPatientService.addContact(
        scope.organizationId,
        id,
        (req.body ?? {}) as Record<string, unknown>
      );

      res.status(201).json({ success: true, data: contact });
    } catch (error) {
      fail(res, error);
    }
  }

  /** PUT /api/hospital/patients/contacts/:contactId */
  static async updateContact(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req);
      if (!scope) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const contactId = requireParam(req, res, 'contactId');
      if (!contactId) return;

      const contact = await HospitalPatientService.updateContact(
        scope.organizationId,
        contactId,
        (req.body ?? {}) as Record<string, unknown>
      );

      res.json({ success: true, data: contact });
    } catch (error) {
      fail(res, error);
    }
  }

  /** DELETE /api/hospital/patients/contacts/:contactId */
  static async deleteContact(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req);
      if (!scope) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const contactId = requireParam(req, res, 'contactId');
      if (!contactId) return;

      const deletedId = await HospitalPatientService.deleteContact(
        scope.organizationId,
        contactId
      );

      res.json({ success: true, data: { id: deletedId }, message: 'Contact deleted' });
    } catch (error) {
      fail(res, error);
    }
  }
}

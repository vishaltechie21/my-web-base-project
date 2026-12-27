/**
 * Hospital Management (HMS) — appointment endpoints.
 *
 * Mounted at /api/hospital/appointments. Route-level permission checks live in
 * Server/src/routes/hospitalAppointments.ts (`authz.hospital.appointments*`);
 * this controller owns tenant resolution, request parsing and status mapping.
 */
import type { Request, Response } from 'express';
import type { CustomRequest } from '../middleware/auth.js';
import {
  HospitalAppointmentService,
  type HospitalAppointmentListFilters,
  type HospitalRescheduleInput,
  type HospitalTodayFilters,
} from '../services/hospitalAppointmentService.js';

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

function readQueryBoolean(req: Request, key: string): boolean {
  const raw = readQueryString(req, key);
  if (raw === null) return false;
  const value = raw.toLowerCase();
  return value === 'true' || value === '1';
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

function readBodyString(req: Request, ...keys: string[]): string | null {
  const body = (req.body ?? {}) as Record<string, unknown>;
  for (const key of keys) {
    const value = body[key];
    if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  }
  return null;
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

export class HospitalAppointmentController {
  /**
   * GET /api/hospital/appointments
   * Filters: status (single or comma separated), doctorId, departmentId,
   * patientId, from, to. Always paginated.
   */
  static async listAppointments(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req);
      if (!scope) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const filters: HospitalAppointmentListFilters = {
        page: readQueryNumber(req, 'page'),
        limit: readQueryNumber(req, 'limit'),
        status: readQueryString(req, 'status') ?? undefined,
        doctorId: readQueryString(req, 'doctorId') ?? undefined,
        departmentId: readQueryString(req, 'departmentId') ?? undefined,
        patientId: readQueryString(req, 'patientId') ?? undefined,
        from: readQueryString(req, 'from') ?? undefined,
        to: readQueryString(req, 'to') ?? undefined,
        sortBy: readQueryString(req, 'sortBy') ?? undefined,
        sortOrder: readQueryString(req, 'sortOrder') === 'asc' ? 'asc' : 'desc',
      };

      const result = await HospitalAppointmentService.listAppointments(
        scope.organizationId,
        filters
      );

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

  /**
   * GET /api/hospital/appointments/today
   * Today's queue ordered by scheduled_at. `?date=YYYY-MM-DD` overrides the day
   * and `?includeClosed=true` adds completed / cancelled / no-show rows.
   */
  static async listTodayQueue(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req);
      if (!scope) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const filters: HospitalTodayFilters = {
        date: readQueryString(req, 'date') ?? undefined,
        doctorId: readQueryString(req, 'doctorId') ?? undefined,
        departmentId: readQueryString(req, 'departmentId') ?? undefined,
        includeClosed: readQueryBoolean(req, 'includeClosed'),
        page: readQueryNumber(req, 'page'),
        limit: readQueryNumber(req, 'limit'),
      };

      const result = await HospitalAppointmentService.listTodayQueue(
        scope.organizationId,
        filters
      );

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

  /** GET /api/hospital/appointments/:id — with patient, doctor and department names. */
  static async getAppointmentById(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req);
      if (!scope) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const id = requireParam(req, res, 'id');
      if (!id) return;

      const appointment = await HospitalAppointmentService.getAppointmentById(
        scope.organizationId,
        id
      );

      if (!appointment) {
        res.status(404).json({ success: false, error: 'Appointment not found' });
        return;
      }

      res.json({ success: true, data: appointment });
    } catch (error) {
      fail(res, error);
    }
  }

  /**
   * POST /api/hospital/appointments
   * Booking a taken doctor/time pair answers 409 — the database's partial unique
   * index decides, not a racy pre-check.
   */
  static async createAppointment(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req);
      if (!scope) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const appointment = await HospitalAppointmentService.createAppointment(
        scope.organizationId,
        scope.userId,
        (req.body ?? {}) as Record<string, unknown>
      );

      res.status(201).json({ success: true, data: appointment });
    } catch (error) {
      fail(res, error);
    }
  }

  /**
   * PUT /api/hospital/appointments/:id
   * Status is not writable here — use /status, /cancel or /reschedule so the
   * transition rules always apply.
   */
  static async updateAppointment(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req);
      if (!scope) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const id = requireParam(req, res, 'id');
      if (!id) return;

      const appointment = await HospitalAppointmentService.updateAppointment(
        scope.organizationId,
        id,
        (req.body ?? {}) as Record<string, unknown>
      );

      res.json({ success: true, data: appointment });
    } catch (error) {
      fail(res, error);
    }
  }

  /**
   * POST /api/hospital/appointments/:id/status
   * Body: `{ "action": "confirm" | "check_in" | "start" | "complete" | "no_show" }`.
   * Sets the matching timestamp column; invalid transitions answer 422.
   */
  static async changeStatus(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req);
      if (!scope) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const id = requireParam(req, res, 'id');
      if (!id) return;

      const action = readBodyString(req, 'action');
      if (!action) {
        res.status(400).json({
          success: false,
          error: 'action is required (confirm, check_in, start, complete, no_show)',
        });
        return;
      }

      const appointment = await HospitalAppointmentService.changeStatus(
        scope.organizationId,
        id,
        action,
        scope.userId
      );

      res.json({ success: true, data: appointment });
    } catch (error) {
      fail(res, error);
    }
  }

  /**
   * POST /api/hospital/appointments/:id/reschedule
   * Creates a replacement row linked through `reschedule_of` and cancels this one.
   */
  static async rescheduleAppointment(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req);
      if (!scope) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const id = requireParam(req, res, 'id');
      if (!id) return;

      const result = await HospitalAppointmentService.rescheduleAppointment(
        scope.organizationId,
        id,
        scope.userId,
        (req.body ?? {}) as HospitalRescheduleInput
      );

      res.status(201).json({
        success: true,
        data: result.appointment,
        cancelled_appointment_id: result.cancelled_appointment_id,
      });
    } catch (error) {
      fail(res, error);
    }
  }

  /** POST /api/hospital/appointments/:id/cancel — body: `{ "reason": "..." }`. */
  static async cancelAppointment(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req);
      if (!scope) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const id = requireParam(req, res, 'id');
      if (!id) return;

      const reason = readBodyString(req, 'reason', 'cancellation_reason');

      const appointment = await HospitalAppointmentService.cancelAppointment(
        scope.organizationId,
        id,
        reason
      );

      res.json({ success: true, data: appointment });
    } catch (error) {
      fail(res, error);
    }
  }
}

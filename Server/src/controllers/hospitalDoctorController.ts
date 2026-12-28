import { Request, Response } from 'express';
import type { NextFunction } from 'express';
import type { CustomRequest } from '../middleware/auth.js';
import { AuthorizationService } from '../authorization/AuthorizationService.js';
import { loadAuthContext } from '../authorization/authContextLoader.js';
import {
  HospitalDoctorService,
  HospitalDoctorServiceError,
} from '../services/hospitalDoctorService.js';
import { HospitalPublicBookingService } from '../services/hospitalPublicBookingService.js';
import { isServiceError } from '../utils/serviceHelpers.js';

/**
 * HTTP layer for /api/hospital/doctors.
 *
 * Tenant scoping: an `administrator` may name an organization explicitly and
 * sees every organization when it does not. Everyone else is pinned to their
 * own organization.
 */

interface RequestScope {
  userId: string;
  /** `null` means "no tenant filter" -- administrator only. */
  organizationId: string | null;
}

function queryString(value: unknown): string | undefined {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  if (Array.isArray(value)) return queryString(value[0]);
  return undefined;
}

function queryNumber(value: unknown): number | undefined {
  const raw = queryString(value);
  if (raw === undefined) return undefined;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function queryBoolean(value: unknown): boolean | undefined {
  const raw = queryString(value)?.toLowerCase();
  if (raw === 'true' || raw === '1') return true;
  if (raw === 'false' || raw === '0') return false;
  return undefined;
}

function requestBody(req: Request): Record<string, unknown> {
  const body: unknown = req.body;
  return body && typeof body === 'object' && !Array.isArray(body)
    ? (body as Record<string, unknown>)
    : {};
}

function resolveScope(req: Request): RequestScope | null {
  const typed = req as CustomRequest;
  const userId = typed.userId;
  const userRole = typed.userRole;

  if (!userId || !userRole) return null;

  if (userRole === 'administrator') {
    const requested =
      queryString(req.query['organizationId']) ?? queryString(requestBody(req)['organizationId']);
    return { userId, organizationId: requested ?? null };
  }

  return { userId, organizationId: typed.organizationId || userId };
}

function sendError(res: Response, error: unknown): void {
  if (error instanceof HospitalDoctorServiceError) {
    res.status(error.statusCode).json({ success: false, error: error.message });
    return;
  }
  console.error('[HospitalDoctorController] Unexpected error:', error);
  res.status(500).json({
    success: false,
    error: error instanceof Error ? error.message : 'Internal server error',
  });
}

export class HospitalDoctorController {
  /** GET /api/hospital/doctors */
  static async list(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req);
      if (!scope) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const result = await HospitalDoctorService.list(scope.organizationId, {
        page: queryNumber(req.query['page']),
        limit: queryNumber(req.query['limit']),
        search: queryString(req.query['search']),
        departmentId:
          queryString(req.query['departmentId']) ?? queryString(req.query['department_id']),
        specialization: queryString(req.query['specialization']),
        isActive: queryBoolean(req.query['is_active']) ?? queryBoolean(req.query['isActive']),
      });

      res.json({ success: true, data: result });
    } catch (error) {
      sendError(res, error);
    }
  }

  /** GET /api/hospital/doctors/me -- the signed-in doctor's own profile, or null. */
  static async getMine(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req);
      if (!scope) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }
      res.json({ success: true, data: await HospitalDoctorService.findByUser(scope.userId) });
    } catch (error) {
      sendError(res, error);
    }
  }

  /**
   * Guards schedule changes: staff with the schedule permission may edit any
   * doctor, and a doctor may edit their own.
   */
  static async authorizeSchedule(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const typed = req as CustomRequest;
      const { userId, userRole } = typed;
      const ctx =
        userId && userRole
          ? (typed.authContext ?? (await loadAuthContext(userId, userRole, typed.organizationId)))
          : null;
      if (!userId || !ctx) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }
      typed.authContext = ctx;

      if (await AuthorizationService.can(ctx, 'hospital', 'doctors.schedule')) {
        next();
        return;
      }

      const own = await HospitalDoctorService.findByUser(userId);
      const { id, availId } = req.params;
      const isOwn =
        own !== null &&
        own.is_active &&
        (id
          ? id === own.id
          : Boolean(availId && (await HospitalDoctorService.ownsAvailability(own.id, availId))));
      if (!isOwn) {
        res.status(403).json({ success: false, error: 'You can only change your own schedule' });
        return;
      }
      next();
    } catch (error) {
      sendError(res, error);
    }
  }

  /** GET /api/hospital/doctors/:id */
  static async getById(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req);
      if (!scope) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const id = req.params['id'];
      if (!id) {
        res.status(400).json({ success: false, error: 'Doctor id is required' });
        return;
      }

      const doctor = await HospitalDoctorService.getById(scope.organizationId, id);
      res.json({ success: true, data: doctor });
    } catch (error) {
      sendError(res, error);
    }
  }

  /**
   * POST /api/hospital/doctors
   * Attaches a clinical profile to an existing `users` row. Never creates a user.
   */
  static async create(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req);
      if (!scope) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const doctor = await HospitalDoctorService.createForUser(
        scope.organizationId,
        requestBody(req)
      );
      res.status(201).json({ success: true, data: doctor });
    } catch (error) {
      sendError(res, error);
    }
  }

  /** PUT /api/hospital/doctors/:id */
  static async update(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req);
      if (!scope) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const id = req.params['id'];
      if (!id) {
        res.status(400).json({ success: false, error: 'Doctor id is required' });
        return;
      }

      const doctor = await HospitalDoctorService.update(scope.organizationId, id, requestBody(req));
      res.json({ success: true, data: doctor });
    } catch (error) {
      sendError(res, error);
    }
  }

  /** DELETE /api/hospital/doctors/:id -- soft delete (is_active = false) */
  static async deactivate(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req);
      if (!scope) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const id = req.params['id'];
      if (!id) {
        res.status(400).json({ success: false, error: 'Doctor id is required' });
        return;
      }

      const doctor = await HospitalDoctorService.deactivate(scope.organizationId, id);
      res.json({ success: true, data: doctor, message: 'Doctor deactivated' });
    } catch (error) {
      sendError(res, error);
    }
  }

  /** GET /api/hospital/doctors/:id/availability */
  static async listAvailability(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req);
      if (!scope) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const id = req.params['id'];
      if (!id) {
        res.status(400).json({ success: false, error: 'Doctor id is required' });
        return;
      }

      const recordType =
        queryString(req.query['record_type']) ?? queryString(req.query['recordType']);

      const availability = await HospitalDoctorService.listAvailability(
        scope.organizationId,
        id,
        recordType
      );
      res.json({ success: true, data: availability });
    } catch (error) {
      sendError(res, error);
    }
  }

  /**
   * POST /api/hospital/doctors/:id/availability
   * Creates a recurring template, a concrete slot, or a leave block.
   */
  static async createAvailability(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req);
      if (!scope) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const id = req.params['id'];
      if (!id) {
        res.status(400).json({ success: false, error: 'Doctor id is required' });
        return;
      }

      const availability = await HospitalDoctorService.createAvailability(
        scope.organizationId,
        id,
        requestBody(req)
      );
      res.status(201).json({ success: true, data: availability });
    } catch (error) {
      sendError(res, error);
    }
  }

  /** PUT /api/hospital/doctors/availability/:availId */
  static async updateAvailability(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req);
      if (!scope) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const availId = req.params['availId'];
      if (!availId) {
        res.status(400).json({ success: false, error: 'Availability id is required' });
        return;
      }

      const availability = await HospitalDoctorService.updateAvailability(
        scope.organizationId,
        availId,
        requestBody(req)
      );
      res.json({ success: true, data: availability });
    } catch (error) {
      sendError(res, error);
    }
  }

  /** DELETE /api/hospital/doctors/availability/:availId */
  static async deleteAvailability(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req);
      if (!scope) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const availId = req.params['availId'];
      if (!availId) {
        res.status(400).json({ success: false, error: 'Availability id is required' });
        return;
      }

      await HospitalDoctorService.deleteAvailability(scope.organizationId, availId);
      res.json({ success: true, message: 'Availability record deleted' });
    } catch (error) {
      sendError(res, error);
    }
  }

  /** GET /api/hospital/doctors/:id/slots?date=YYYY-MM-DD */
  static async getSlots(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req);
      if (!scope) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const id = req.params['id'];
      if (!id) {
        res.status(400).json({ success: false, error: 'Doctor id is required' });
        return;
      }

      const date = queryString(req.query['date']);
      if (!date) {
        res.status(400).json({ success: false, error: 'date is required in YYYY-MM-DD format' });
        return;
      }

      const slots = await HospitalDoctorService.getSlots(scope.organizationId, id, date);
      res.json({ success: true, data: slots });
    } catch (error) {
      sendError(res, error);
    }
  }

  /** GET /api/public/hospital/doctors/:id (unauthenticated) */
  static async getPublicProfile(req: Request, res: Response): Promise<void> {
    try {
      const id = req.params['id'];
      if (!id) {
        res.status(400).json({ success: false, error: 'Doctor id is required' });
        return;
      }

      const profile = await HospitalDoctorService.getPublicProfile(id);
      res.json({ success: true, data: profile });
    } catch (error) {
      sendError(res, error);
    }
  }

  /** GET /api/public/hospital/doctors/:id/slots?date=YYYY-MM-DD (unauthenticated) */
  static async getPublicSlots(req: Request, res: Response): Promise<void> {
    try {
      const id = req.params['id'];
      if (!id) {
        res.status(400).json({ success: false, error: 'Doctor id is required' });
        return;
      }

      const date = queryString(req.query['date']);
      if (!date) {
        res.status(400).json({ success: false, error: 'date is required in YYYY-MM-DD format' });
        return;
      }

      const slots = await HospitalDoctorService.getPublicSlots(id, date);
      res.json({ success: true, data: slots });
    } catch (error) {
      sendError(res, error);
    }
  }

  /** POST /api/public/hospital/doctors/:id/appointments (unauthenticated) */
  static async bookPublicAppointment(req: Request, res: Response): Promise<void> {
    try {
      const booking = await HospitalPublicBookingService.book(
        req.params['id'] ?? '',
        (req.body ?? {}) as Record<string, unknown>
      );
      res.status(201).json({ success: true, data: booking });
    } catch (error) {
      if (isServiceError(error) && error.status < 500) {
        res.status(error.status).json({ success: false, error: error.message });
        return;
      }
      // The caller is anonymous: log the cause, never send it.
      console.error('[HospitalDoctorController] Public booking failed:', error);
      res.status(500).json({
        success: false,
        error: 'Could not book the appointment. Please try again or call the hospital.',
      });
    }
  }
}

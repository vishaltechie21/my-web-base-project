import { Request, Response } from 'express';
import type { CustomRequest } from '../middleware/auth.js';
import { HospitalIpdError, HospitalIpdService } from '../services/hospitalIpdService.js';
import type {
  HmsAdmissionStatus,
  HmsAdmissionType,
  HmsBedStatus,
  HmsWardType,
} from '../types/hospitalIpd.js';

/**
 * HTTP layer for /api/hospital/ipd.
 *
 * Tenant scoping: an `administrator` may name an organization explicitly and
 * sees every organization when it does not. Everyone else is pinned to their
 * own organization. Matches the other hospital controllers exactly.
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
  if (error instanceof HospitalIpdError) {
    res.status(error.status).json({ success: false, error: error.message });
    return;
  }
  console.error('[HospitalIpdController] Unexpected error:', error);
  res.status(500).json({
    success: false,
    error: error instanceof Error ? error.message : 'Internal server error',
  });
}

/** Narrow a free-text query parameter to one of a known set, or undefined. */
function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T | undefined {
  const raw = queryString(value);
  return raw !== undefined && (allowed as readonly string[]).includes(raw) ? (raw as T) : undefined;
}

const WARD_TYPES: readonly HmsWardType[] = [
  'general',
  'semi_private',
  'private',
  'deluxe',
  'icu',
  'nicu',
  'picu',
  'hdu',
  'isolation',
  'day_care',
  'maternity',
];
const BED_STATUSES: readonly HmsBedStatus[] = ['available', 'reserved', 'maintenance', 'blocked'];
const ADMISSION_STATUSES: readonly HmsAdmissionStatus[] = [
  'admitted',
  'discharged',
  'transferred_out',
  'absconded',
  'expired',
  'cancelled',
];
const ADMISSION_TYPES: readonly HmsAdmissionType[] = [
  'planned',
  'emergency',
  'referral',
  'day_care',
  'maternity',
];

/** Every handler opens the same way; this removes the repetition. */
function withScope(
  req: Request,
  res: Response,
  run: (scope: RequestScope) => Promise<void>
): Promise<void> {
  const scope = resolveScope(req);
  if (!scope) {
    res.status(401).json({ success: false, error: 'Unauthorized' });
    return Promise.resolve();
  }
  return run(scope).catch((error: unknown) => sendError(res, error));
}

function requireParam(req: Request, res: Response, name: string, label: string): string | null {
  const value = req.params[name];
  if (!value) {
    res.status(400).json({ success: false, error: `${label} is required` });
    return null;
  }
  return value;
}

export class HospitalIpdController {
  // --- wards ---------------------------------------------------------------

  /** GET /api/hospital/ipd/wards */
  static list(req: Request, res: Response): Promise<void> {
    return withScope(req, res, async (scope) => {
      const result = await HospitalIpdService.listWards(scope.organizationId, {
        page: queryNumber(req.query['page']),
        limit: queryNumber(req.query['limit']),
        search: queryString(req.query['search']),
        wardType: oneOf(req.query['wardType'] ?? req.query['ward_type'], WARD_TYPES),
        departmentId: queryString(req.query['departmentId'] ?? req.query['department_id']),
        isActive: queryBoolean(req.query['is_active']) ?? queryBoolean(req.query['isActive']),
      });
      res.json({ success: true, data: result });
    });
  }

  /** GET /api/hospital/ipd/wards/:id */
  static getWard(req: Request, res: Response): Promise<void> {
    return withScope(req, res, async (scope) => {
      const id = requireParam(req, res, 'id', 'Ward id');
      if (!id) return;
      const ward = await HospitalIpdService.getWard(scope.organizationId, id);
      res.json({ success: true, data: ward });
    });
  }

  /** POST /api/hospital/ipd/wards */
  static createWard(req: Request, res: Response): Promise<void> {
    return withScope(req, res, async (scope) => {
      const ward = await HospitalIpdService.createWard(
        scope.organizationId,
        requestBody(req) as never
      );
      res.status(201).json({ success: true, data: ward });
    });
  }

  /** PUT /api/hospital/ipd/wards/:id */
  static updateWard(req: Request, res: Response): Promise<void> {
    return withScope(req, res, async (scope) => {
      const id = requireParam(req, res, 'id', 'Ward id');
      if (!id) return;
      const ward = await HospitalIpdService.updateWard(
        scope.organizationId,
        id,
        requestBody(req) as never
      );
      res.json({ success: true, data: ward });
    });
  }

  /** DELETE /api/hospital/ipd/wards/:id — soft delete, 409 while occupied. */
  static deactivateWard(req: Request, res: Response): Promise<void> {
    return withScope(req, res, async (scope) => {
      const id = requireParam(req, res, 'id', 'Ward id');
      if (!id) return;
      const ward = await HospitalIpdService.deactivateWard(scope.organizationId, id);
      res.json({ success: true, data: ward });
    });
  }

  // --- beds ----------------------------------------------------------------

  /** GET /api/hospital/ipd/beds */
  static listBeds(req: Request, res: Response): Promise<void> {
    return withScope(req, res, async (scope) => {
      const result = await HospitalIpdService.listBeds(scope.organizationId, {
        page: queryNumber(req.query['page']),
        limit: queryNumber(req.query['limit']),
        wardId: queryString(req.query['wardId'] ?? req.query['ward_id']),
        status: oneOf(req.query['status'], BED_STATUSES),
        occupied: queryBoolean(req.query['occupied']),
        isActive: queryBoolean(req.query['is_active']) ?? queryBoolean(req.query['isActive']),
      });
      res.json({ success: true, data: result });
    });
  }

  /** POST /api/hospital/ipd/beds */
  static createBed(req: Request, res: Response): Promise<void> {
    return withScope(req, res, async (scope) => {
      const bed = await HospitalIpdService.createBed(
        scope.organizationId,
        requestBody(req) as never
      );
      res.status(201).json({ success: true, data: bed });
    });
  }

  /** PUT /api/hospital/ipd/beds/:id */
  static updateBed(req: Request, res: Response): Promise<void> {
    return withScope(req, res, async (scope) => {
      const id = requireParam(req, res, 'id', 'Bed id');
      if (!id) return;
      const bed = await HospitalIpdService.updateBed(
        scope.organizationId,
        id,
        requestBody(req) as never
      );
      res.json({ success: true, data: bed });
    });
  }

  /** DELETE /api/hospital/ipd/beds/:id — soft delete, 409 while occupied. */
  static deactivateBed(req: Request, res: Response): Promise<void> {
    return withScope(req, res, async (scope) => {
      const id = requireParam(req, res, 'id', 'Bed id');
      if (!id) return;
      const bed = await HospitalIpdService.deactivateBed(scope.organizationId, id);
      res.json({ success: true, data: bed });
    });
  }

  // --- admissions ----------------------------------------------------------

  /** GET /api/hospital/ipd/admissions */
  static listAdmissions(req: Request, res: Response): Promise<void> {
    return withScope(req, res, async (scope) => {
      const result = await HospitalIpdService.listAdmissions(scope.organizationId, {
        page: queryNumber(req.query['page']),
        limit: queryNumber(req.query['limit']),
        search: queryString(req.query['search']),
        patientId: queryString(req.query['patientId'] ?? req.query['patient_id']),
        wardId: queryString(req.query['wardId'] ?? req.query['ward_id']),
        doctorId: queryString(req.query['doctorId'] ?? req.query['doctor_id']),
        status: oneOf(req.query['status'], ADMISSION_STATUSES),
        admissionType: oneOf(
          req.query['admissionType'] ?? req.query['admission_type'],
          ADMISSION_TYPES
        ),
        from: queryString(req.query['from']),
        to: queryString(req.query['to']),
      });
      res.json({ success: true, data: result });
    });
  }

  /** GET /api/hospital/ipd/admissions/:id — includes the move history. */
  static getAdmission(req: Request, res: Response): Promise<void> {
    return withScope(req, res, async (scope) => {
      const id = requireParam(req, res, 'id', 'Admission id');
      if (!id) return;
      const admission = await HospitalIpdService.getAdmission(scope.organizationId, id);
      res.json({ success: true, data: admission });
    });
  }

  /** POST /api/hospital/ipd/admissions — admit a patient. */
  static admit(req: Request, res: Response): Promise<void> {
    return withScope(req, res, async (scope) => {
      const admission = await HospitalIpdService.admit(
        scope.organizationId,
        requestBody(req) as never
      );
      res.status(201).json({ success: true, data: admission });
    });
  }

  /** POST /api/hospital/ipd/admissions/:id/transfer */
  static transfer(req: Request, res: Response): Promise<void> {
    return withScope(req, res, async (scope) => {
      const id = requireParam(req, res, 'id', 'Admission id');
      if (!id) return;
      const admission = await HospitalIpdService.transfer(
        scope.organizationId,
        id,
        requestBody(req) as never
      );
      res.json({ success: true, data: admission });
    });
  }

  /** POST /api/hospital/ipd/admissions/:id/discharge */
  static discharge(req: Request, res: Response): Promise<void> {
    return withScope(req, res, async (scope) => {
      const id = requireParam(req, res, 'id', 'Admission id');
      if (!id) return;
      const admission = await HospitalIpdService.discharge(
        scope.organizationId,
        id,
        requestBody(req) as never
      );
      res.json({ success: true, data: admission });
    });
  }

  /** POST /api/hospital/ipd/admissions/:id/assign-bed */
  static assignBed(req: Request, res: Response): Promise<void> {
    return withScope(req, res, async (scope) => {
      const id = requireParam(req, res, 'id', 'Admission id');
      if (!id) return;
      const bedId = queryString(requestBody(req)['bed_id'] ?? requestBody(req)['bedId']);
      if (!bedId) {
        res.status(400).json({ success: false, error: 'A bed is required' });
        return;
      }
      const admission = await HospitalIpdService.assignBed(scope.organizationId, id, bedId);
      res.json({ success: true, data: admission });
    });
  }

  // --- summary -------------------------------------------------------------

  /** GET /api/hospital/ipd/summary — the dashboard tiles. */
  static summary(req: Request, res: Response): Promise<void> {
    return withScope(req, res, async (scope) => {
      const summary = await HospitalIpdService.summary(scope.organizationId);
      res.json({ success: true, data: summary });
    });
  }
}

import { Request, Response } from 'express';
import type { CustomRequest } from '../middleware/auth.js';
import { AuthorizationService } from '../authorization/AuthorizationService.js';
import { HospitalDoctorService } from '../services/hospitalDoctorService.js';
import { HospitalLabService } from '../services/hospitalLabService.js';
import {
  HospitalPrescriptionService,
  PRESCRIPTION_STATUSES,
  isPrescriptionStatus,
  resolvePrescriptionScope,
} from '../services/hospitalPrescriptionService.js';
import type {
  CreatePrescriptionInput,
  PrescriptionListFilters,
  UpdatePrescriptionInput,
} from '../services/hospitalPrescriptionService.js';
import type { HmsPrescription, HmsPrescriptionWithItems } from '../types/hospital.js';
import { isServiceError } from '../utils/serviceHelpers.js';

/**
 * Prescriptions for the Hospital Management module.
 *
 * Identity always comes from the JWT (`CustomRequest`), never from the body.
 * Tenant scoping is resolved once per request: an `administrator` may name an
 * organization explicitly, everyone else is pinned to their own.
 */

interface RequestIdentity {
  userId: string;
  userRole: string;
  organizationId: string | null;
}

function identify(req: Request, res: Response): RequestIdentity | null {
  const typed = req as CustomRequest;

  if (!typed.userId || !typed.userRole) {
    res.status(401).json({ success: false, error: 'Unauthorized' });
    return null;
  }

  return {
    userId: typed.userId,
    userRole: typed.userRole,
    organizationId: typed.organizationId ?? null,
  };
}

function asString(value: unknown): string | undefined {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  if (Array.isArray(value)) return asString(value[0]);
  return undefined;
}

function asNumber(value: unknown): number | undefined {
  const raw = asString(value);
  if (raw === undefined) return undefined;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : undefined;
}

/**
 * The doctor a prescription must be signed as, when the caller is one.
 *
 * A doctor always signs as themselves, whatever the form sent. The owner may
 * enter one for any doctor, even if they practise too.
 */
async function signingDoctor(identity: RequestIdentity) {
  if (identity.userRole === 'administrator' || identity.userRole === 'organization') return null;
  return HospitalDoctorService.findByUser(identity.userId);
}

function buildFilters(query: Request['query']): PrescriptionListFilters {
  const filters: PrescriptionListFilters = {};

  const page = asNumber(query.page);
  if (page !== undefined) filters.page = page;

  const limit = asNumber(query.limit);
  if (limit !== undefined) filters.limit = limit;

  const patientId = asString(query.patientId);
  if (patientId !== undefined) filters.patientId = patientId;

  const doctorId = asString(query.doctorId);
  if (doctorId !== undefined) filters.doctorId = doctorId;

  const status = asString(query.status);
  if (status !== undefined) filters.status = status;

  const from = asString(query.from) ?? asString(query.startDate);
  if (from !== undefined) filters.from = from;

  const to = asString(query.to) ?? asString(query.endDate);
  if (to !== undefined) filters.to = to;

  const search = asString(query.search);
  if (search !== undefined) filters.search = search;

  return filters;
}

function handleError(res: Response, error: unknown): void {
  if (isServiceError(error)) {
    res.status(error.statusCode).json({ success: false, error: error.message });
    return;
  }

  res.status(500).json({
    success: false,
    error: error instanceof Error ? error.message : 'Internal server error',
  });
}

/**
 * Sends the tests chosen on a finished prescription to the lab, with their
 * bill. If that fails the prescription stays saved, the tests stay on it, and
 * `lab_order_error` says why.
 */
async function orderTests<T extends HmsPrescription>(
  req: Request,
  prescription: T
): Promise<T & Partial<HmsPrescriptionWithItems>> {
  const testIds = prescription.lab_test_ids ?? [];
  if (testIds.length === 0 || !['active', 'completed'].includes(prescription.status)) return prescription;

  const { authContext, userId } = req as CustomRequest;
  if (!authContext || !(await AuthorizationService.can(authContext, 'hospital', 'lab.order'))) return prescription;

  try {
    const organizationId = prescription.organization_id;
    await HospitalLabService.placeOrder(
      { organizationId, actorId: String(userId) },
      {
        patient_id: prescription.patient_id,
        doctor_id: prescription.doctor_id,
        appointment_id: prescription.appointment_id,
        prescription_id: prescription.id,
        test_ids: testIds,
      }
    );
    return {
      ...prescription,
      lab_test_ids: [],
      lab_orders: await HospitalPrescriptionService.listLabOrders(prescription.id, organizationId),
    };
  } catch (error) {
    if (!isServiceError(error)) console.error('[Hospital] ordering tests from a prescription', error);
    return {
      ...prescription,
      lab_order_error: isServiceError(error) ? error.message : 'The lab tests could not be ordered.',
    };
  }
}

export class HospitalPrescriptionController {
  /** GET /api/hospital/prescriptions/terms: words to suggest while typing. */
  static async listUsedTerms(req: Request, res: Response): Promise<void> {
    try {
      const identity = identify(req, res);
      if (!identity) return;

      const organizationId = resolvePrescriptionScope(
        identity.userRole,
        identity.userId,
        identity.organizationId,
        asString(req.query.organizationId)
      );

      const data = await HospitalPrescriptionService.listUsedTerms(organizationId);
      res.json({ success: true, data });
    } catch (error) {
      handleError(res, error);
    }
  }

  /** GET /api/hospital/prescriptions */
  static async listPrescriptions(req: Request, res: Response): Promise<void> {
    try {
      const identity = identify(req, res);
      if (!identity) return;

      const organizationId = resolvePrescriptionScope(
        identity.userRole,
        identity.userId,
        identity.organizationId,
        asString(req.query.organizationId)
      );

      const result = await HospitalPrescriptionService.listPrescriptions(
        buildFilters(req.query),
        organizationId
      );

      res.json({ success: true, data: result });
    } catch (error) {
      handleError(res, error);
    }
  }

  /**
   * GET /api/hospital/prescriptions/follow-ups
   * Must stay registered before GET /:id or Express swallows it as an id.
   */
  static async listFollowUps(req: Request, res: Response): Promise<void> {
    try {
      const identity = identify(req, res);
      if (!identity) return;

      const organizationId = resolvePrescriptionScope(
        identity.userRole,
        identity.userId,
        identity.organizationId,
        asString(req.query.organizationId)
      );

      const result = await HospitalPrescriptionService.listFollowUps(
        buildFilters(req.query),
        organizationId
      );

      res.json({ success: true, data: result });
    } catch (error) {
      handleError(res, error);
    }
  }

  /** GET /api/hospital/prescriptions/:id */
  static async getPrescriptionById(req: Request, res: Response): Promise<void> {
    try {
      const identity = identify(req, res);
      if (!identity) return;

      const id = asString(req.params.id);
      if (!id) {
        res.status(400).json({ success: false, error: 'Prescription id is required' });
        return;
      }

      const organizationId = resolvePrescriptionScope(
        identity.userRole,
        identity.userId,
        identity.organizationId,
        asString(req.query.organizationId)
      );

      const prescription = await HospitalPrescriptionService.getPrescriptionById(
        id,
        organizationId
      );

      if (!prescription) {
        res.status(404).json({ success: false, error: 'Prescription not found' });
        return;
      }

      res.json({ success: true, data: prescription });
    } catch (error) {
      handleError(res, error);
    }
  }

  /** POST /api/hospital/prescriptions -- header + items */
  static async createPrescription(req: Request, res: Response): Promise<void> {
    try {
      const identity = identify(req, res);
      if (!identity) return;

      const body = (req.body || {}) as CreatePrescriptionInput & { organization_id?: string };
      const organizationId = resolvePrescriptionScope(
        identity.userRole,
        identity.userId,
        identity.organizationId,
        asString(body.organization_id) ?? asString(req.query.organizationId)
      );

      if (!organizationId) {
        res.status(400).json({
          success: false,
          error: 'organizationId is required to create a prescription',
        });
        return;
      }

      const ownProfile = await signingDoctor(identity);

      const prescription = await HospitalPrescriptionService.createPrescription(
        ownProfile ? { ...body, doctor_id: ownProfile.id } : body,
        organizationId,
        identity.userId
      );

      res.status(201).json({ success: true, data: prescription && (await orderTests(req, prescription)) });
    } catch (error) {
      handleError(res, error);
    }
  }

  /** PUT /api/hospital/prescriptions/:id -- updates the header, replaces the items */
  static async updatePrescription(req: Request, res: Response): Promise<void> {
    try {
      const identity = identify(req, res);
      if (!identity) return;

      const id = asString(req.params.id);
      if (!id) {
        res.status(400).json({ success: false, error: 'Prescription id is required' });
        return;
      }

      const organizationId = resolvePrescriptionScope(
        identity.userRole,
        identity.userId,
        identity.organizationId,
        asString(req.query.organizationId)
      );

      const changes = { ...((req.body || {}) as UpdatePrescriptionInput) };
      // A doctor may correct a prescription, but not move it to another doctor.
      if (await signingDoctor(identity)) delete changes.doctor_id;

      const prescription = await HospitalPrescriptionService.updatePrescription(
        id,
        changes,
        organizationId
      );

      if (!prescription) {
        res.status(404).json({ success: false, error: 'Prescription not found' });
        return;
      }

      res.json({ success: true, data: await orderTests(req, prescription) });
    } catch (error) {
      handleError(res, error);
    }
  }

  /** POST /api/hospital/prescriptions/:id/status */
  static async updatePrescriptionStatus(req: Request, res: Response): Promise<void> {
    try {
      const identity = identify(req, res);
      if (!identity) return;

      const id = asString(req.params.id);
      if (!id) {
        res.status(400).json({ success: false, error: 'Prescription id is required' });
        return;
      }

      const status = (req.body || {}).status;
      if (!isPrescriptionStatus(status)) {
        res.status(400).json({
          success: false,
          error: `status must be one of: ${PRESCRIPTION_STATUSES.join(', ')}`,
        });
        return;
      }

      const organizationId = resolvePrescriptionScope(
        identity.userRole,
        identity.userId,
        identity.organizationId,
        asString(req.query.organizationId)
      );

      const prescription = await HospitalPrescriptionService.updatePrescriptionStatus(
        id,
        status,
        organizationId
      );

      if (!prescription) {
        res.status(404).json({ success: false, error: 'Prescription not found' });
        return;
      }

      res.json({ success: true, data: await orderTests(req, prescription) });
    } catch (error) {
      handleError(res, error);
    }
  }
}

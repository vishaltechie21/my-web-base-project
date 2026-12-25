/**
 * Hospital Management (HMS) -- Billing controller.
 *
 * Thin HTTP layer: resolve identity and tenant scope, hand the request to
 * HospitalBillingService, map a service error onto its status code. Every
 * amount is computed inside the service; nothing the client sends as a total
 * reaches the database.
 */

import { Request, Response } from 'express';
import type { CustomRequest } from '../middleware/auth.js';
import {
  BillingServiceError,
  HospitalBillingService,
  resolveHospitalScope,
} from '../services/hospitalBillingService.js';
import type {
  CreateInvoiceInput,
  HospitalScope,
  RecordPaymentInput,
  UpdateInvoiceInput,
} from '../services/hospitalBillingService.js';

function asString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

/** Resolves identity + tenant scope, or answers 401 and returns null. */
function resolveScope(req: Request, res: Response): HospitalScope | null {
  const typed = req as CustomRequest;
  const userId = typed.userId;
  const userRole = typed.userRole;

  if (!userId || !userRole) {
    res.status(401).json({ success: false, error: 'Unauthorized' });
    return null;
  }

  return resolveHospitalScope(userRole, userId, typed.organizationId, req.query['organizationId']);
}

function sendError(res: Response, error: unknown): void {
  if (error instanceof BillingServiceError) {
    const body: Record<string, unknown> = { success: false, error: error.message };
    if (error.details) body['details'] = error.details;
    res.status(error.statusCode).json(body);
    return;
  }
  res.status(500).json({
    success: false,
    error: error instanceof Error ? error.message : 'Internal server error',
  });
}

function requireInvoiceId(req: Request, res: Response): string | null {
  const invoiceId = req.params['id'];
  if (!invoiceId) {
    res.status(400).json({ success: false, error: 'Invoice id is required' });
    return null;
  }
  return invoiceId;
}

export class HospitalBillingController {
  // -------------------------------------------------------------------------
  // Invoices
  // -------------------------------------------------------------------------

  /** GET /api/hospital/billing/invoices */
  static async listInvoices(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req, res);
      if (!scope) return;

      const result = await HospitalBillingService.listInvoices(scope, {
        page: asString(req.query['page']),
        limit: asString(req.query['limit']),
        patientId: req.query['patientId'] ?? req.query['patient_id'],
        doctorId: req.query['doctorId'] ?? req.query['doctor_id'],
        paymentStatus: req.query['payment_status'] ?? req.query['paymentStatus'],
        encounterType: req.query['encounter_type'] ?? req.query['encounterType'],
        from: req.query['from'] ?? req.query['startDate'],
        to: req.query['to'] ?? req.query['endDate'],
        search: req.query['search'],
      });

      res.json({ success: true, data: result });
    } catch (error) {
      sendError(res, error);
    }
  }

  /** GET /api/hospital/billing/invoices/outstanding */
  static async listOutstandingInvoices(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req, res);
      if (!scope) return;

      const result = await HospitalBillingService.listOutstandingInvoices(scope, {
        page: asString(req.query['page']),
        limit: asString(req.query['limit']),
        patientId: req.query['patientId'] ?? req.query['patient_id'],
        from: req.query['from'] ?? req.query['startDate'],
        to: req.query['to'] ?? req.query['endDate'],
      });

      res.json({ success: true, data: result });
    } catch (error) {
      sendError(res, error);
    }
  }

  /** GET /api/hospital/billing/invoices/:id */
  static async getInvoiceById(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req, res);
      if (!scope) return;

      const invoiceId = requireInvoiceId(req, res);
      if (!invoiceId) return;

      const data = await HospitalBillingService.getInvoiceById(scope, invoiceId);
      res.json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }

  /** POST /api/hospital/billing/invoices */
  static async createInvoice(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req, res);
      if (!scope) return;

      const data = await HospitalBillingService.createInvoice(
        scope,
        (req.body ?? {}) as CreateInvoiceInput
      );
      res.status(201).json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }

  /** PUT /api/hospital/billing/invoices/:id */
  static async updateInvoice(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req, res);
      if (!scope) return;

      const invoiceId = requireInvoiceId(req, res);
      if (!invoiceId) return;

      const data = await HospitalBillingService.updateInvoice(
        scope,
        invoiceId,
        (req.body ?? {}) as UpdateInvoiceInput
      );
      res.json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }

  /** POST /api/hospital/billing/invoices/:id/cancel */
  static async cancelInvoice(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req, res);
      if (!scope) return;

      const invoiceId = requireInvoiceId(req, res);
      if (!invoiceId) return;

      const body = (req.body ?? {}) as { cancelled_reason?: string; reason?: string };
      const reason = body.cancelled_reason ?? body.reason ?? '';

      const data = await HospitalBillingService.cancelInvoice(scope, invoiceId, reason);
      res.json({ success: true, data, message: 'Invoice cancelled' });
    } catch (error) {
      sendError(res, error);
    }
  }

  // -------------------------------------------------------------------------
  // Payments
  // -------------------------------------------------------------------------

  /** POST /api/hospital/billing/invoices/:id/payments */
  static async recordPayment(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req, res);
      if (!scope) return;

      const invoiceId = requireInvoiceId(req, res);
      if (!invoiceId) return;

      const data = await HospitalBillingService.recordPayment(
        scope,
        invoiceId,
        (req.body ?? {}) as RecordPaymentInput,
        false
      );
      res.status(201).json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }

  /** POST /api/hospital/billing/invoices/:id/refund */
  static async recordRefund(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req, res);
      if (!scope) return;

      const invoiceId = requireInvoiceId(req, res);
      if (!invoiceId) return;

      const data = await HospitalBillingService.recordPayment(
        scope,
        invoiceId,
        (req.body ?? {}) as RecordPaymentInput,
        true
      );
      res.status(201).json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }

  // -------------------------------------------------------------------------
  // Summary
  // -------------------------------------------------------------------------

  /** GET /api/hospital/billing/summary */
  static async getSummary(req: Request, res: Response): Promise<void> {
    try {
      const scope = resolveScope(req, res);
      if (!scope) return;

      const data = await HospitalBillingService.getSummary(scope);
      res.json({ success: true, data });
    } catch (error) {
      sendError(res, error);
    }
  }
}

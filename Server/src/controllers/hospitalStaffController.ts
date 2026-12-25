import type { Request, Response } from 'express';
import type { CustomRequest } from '../middleware/auth.js';
import { HospitalStaffService, type StaffCaller } from '../services/hospitalStaffService.js';
import { isServiceError } from '../utils/serviceHelpers.js';

/** HTTP layer for /api/hospital/staff. */

function readQuery(req: Request, name: string): string | undefined {
  const value = req.query[name];
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function readBody(req: Request): Record<string, unknown> {
  const body: unknown = req.body;
  return body && typeof body === 'object' && !Array.isArray(body)
    ? (body as Record<string, unknown>)
    : {};
}

/** Only an administrator may name the organization; everyone else has one. */
function readCaller(req: Request): StaffCaller | null {
  const { userId, userRole, organizationId } = req as CustomRequest;
  if (!userId || !userRole) return null;

  if (userRole === 'administrator') {
    const named = readQuery(req, 'organizationId') ?? readBody(req)['organizationId'];
    return typeof named === 'string' && named
      ? { userId, role: userRole, organizationId: named }
      : null;
  }

  const own = organizationId || (userRole === 'organization' ? userId : null);
  return own ? { userId, role: userRole, organizationId: own } : null;
}

type Handler = (caller: StaffCaller, req: Request, res: Response) => Promise<void>;

function handle(handler: Handler) {
  return async (req: Request, res: Response): Promise<void> => {
    const caller = readCaller(req);
    if (!caller) {
      res.status(400).json({ success: false, error: 'Choose an organization first' });
      return;
    }
    try {
      await handler(caller, req, res);
    } catch (error) {
      if (isServiceError(error)) {
        res.status(error.status).json({ success: false, error: error.message });
        return;
      }
      console.error('[HospitalStaffController] Unexpected error:', error);
      res.status(500).json({ success: false, error: 'Internal server error' });
    }
  };
}

export const HospitalStaffController = {
  roles: (_req: Request, res: Response): void => {
    res.json({ success: true, data: HospitalStaffService.roles() });
  },

  list: handle(async (caller, req, res) => {
    const result = await HospitalStaffService.list(caller.organizationId, {
      page: Number(readQuery(req, 'page')) || undefined,
      limit: Number(readQuery(req, 'limit')) || undefined,
      search: readQuery(req, 'search'),
      role: readQuery(req, 'role'),
      status: readQuery(req, 'status'),
    });
    res.json({ success: true, ...result });
  }),

  create: handle(async (caller, req, res) => {
    const member = await HospitalStaffService.create(caller, readBody(req));
    res.status(201).json({ success: true, data: member });
  }),

  update: handle(async (caller, req, res) => {
    const member = await HospitalStaffService.update(caller, req.params['id'] ?? '', readBody(req));
    res.json({ success: true, data: member });
  }),

  resetPassword: handle(async (caller, req, res) => {
    const id = req.params['id'] ?? '';
    await HospitalStaffService.resetPassword(caller, id, readBody(req)['password']);
    res.json({ success: true, data: { id } });
  }),
};

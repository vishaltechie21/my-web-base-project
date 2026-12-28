import type { Response } from 'express';
import type { CustomRequest } from '../middleware/auth.js';
import { Form16Service } from '../services/form16Service.js';
import { isServiceError, ServiceError } from '../utils/serviceHelpers.js';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Administrators choose the organization; everyone else works in their own. */
function organizationOf(req: CustomRequest): string {
  const id =
    req.userRole === 'administrator'
      ? String(req.query.organization_id ?? '')
      : (req.userRole === 'organization' ? req.userId : req.organizationId) ?? '';
  if (!UUID.test(id)) throw new ServiceError('Choose an organization first', 400);
  return id;
}

function yearOf(req: CustomRequest): number {
  const year = Number(req.query.year);
  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    throw new ServiceError('Choose a financial year', 400);
  }
  return year;
}

function employeeOf(req: CustomRequest): string {
  const id = String(req.params.employeeId ?? '');
  if (!UUID.test(id)) throw new ServiceError('Employee not found', 404);
  return id;
}

function handle(load: (req: CustomRequest) => Promise<unknown>) {
  return async (req: CustomRequest, res: Response): Promise<void> => {
    try {
      res.json({ success: true, data: await load(req) });
    } catch (error) {
      if (!isServiceError(error)) console.error('[form16]', error);
      res.status(isServiceError(error) ? error.status : 500).json({
        success: false,
        error: isServiceError(error) ? error.message : 'Could not load Form 16',
      });
    }
  };
}

export const Form16Controller = {
  mine: handle((req) => Form16Service.issuedTo(req.userId ?? '')),
  register: handle(async (req) => Form16Service.register(organizationOf(req), yearOf(req))),
  employer: handle(async (req) => Form16Service.getEmployer(organizationOf(req))),
  saveEmployer: handle(async (req) => Form16Service.saveEmployer(organizationOf(req), req.body)),
  detail: handle(async (req) => Form16Service.detail(organizationOf(req), employeeOf(req), yearOf(req))),
  save: handle(async (req) =>
    Form16Service.save(
      organizationOf(req),
      employeeOf(req),
      yearOf(req),
      req.body?.data,
      req.body?.issue === true,
      req.userId ?? ''
    )
  ),
  withdraw: handle(async (req) =>
    Form16Service.withdraw(organizationOf(req), employeeOf(req), yearOf(req), req.userId ?? '')
  ),
};

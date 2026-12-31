import type { Response } from 'express';
import { getRequestAuthContext } from '../authorization/requestAuthContext.js';
import type { CustomRequest } from '../middleware/auth.js';
import { CrmReportService } from '../services/crmReportService.js';
import type { LeadAccessContext } from '../services/leadAccess.js';
import { resolveOrganizationScope } from '../utils/requestScope.js';
import { isServiceError, statusOf } from '../utils/serviceHelpers.js';

type Read = (ctx: LeadAccessContext, query: Record<string, unknown>) => Promise<unknown>;

const send = (read: Read) => async (req: CustomRequest, res: Response): Promise<void> => {
  try {
    const userId = req.userId ?? '';
    const auth = await getRequestAuthContext(req);
    const { organizationId } = resolveOrganizationScope(req.userRole, userId, req.organizationId, req.query['organizationId']);
    const ctx = { userId, userRole: req.userRole ?? '', organizationId, permissions: auth?.permissions ?? [] };
    res.json({ success: true, data: await read(ctx, req.query) });
  } catch (error) {
    if (!isServiceError(error)) console.error('CRM report:', error);
    res.status(statusOf(error)).json({ success: false, error: isServiceError(error) ? error.message : 'The report could not be made' });
  }
};

export const CrmReportController = {
  leads: send((ctx, query) => CrmReportService.leads(ctx, query)),
  deals: send((ctx) => CrmReportService.deals(ctx)),
  sales: send((ctx, query) => CrmReportService.sales(ctx, query)),
  calls: send((ctx, query) => CrmReportService.calls(ctx, query)),
};

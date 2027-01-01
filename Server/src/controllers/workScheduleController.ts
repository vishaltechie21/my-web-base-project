import type { Request, Response } from 'express';
import { assertManagesStaff, companyOf, companyToWrite, findStaff, SCHEDULE_PERMISSIONS } from '../authorization/hrmsCompany.js';
import type { CustomRequest } from '../middleware/auth.js';
import { WorkScheduleService, type ScheduleKind } from '../services/workScheduleService.js';
import { sendError } from '../utils/sendError.js';

type Action = (req: CustomRequest) => Promise<Record<string, unknown>>;

/** Runs one action and answers in the shape the web app expects. */
const answer = (action: Action, status = 200) => async (req: Request, res: Response): Promise<void> => {
  try {
    res.status(status).json({ success: true, ...(await action(req as CustomRequest)) });
  } catch (error) {
    sendError(res, error);
  }
};

/** The endpoints of shifts or of working-day plans. `assignKey` names the one to put a person on. */
export function workScheduleController(kind: ScheduleKind, assignKey: 'shiftId' | 'planId') {
  const service = new WorkScheduleService(kind);
  /** Only for those who look after staff. */
  const change = (action: Action, status?: number) =>
    answer(async (req) => {
      await assertManagesStaff(req, SCHEDULE_PERMISSIONS);
      return action(req);
    }, status);
  const idOf = (req: CustomRequest) => String(req.params.id);

  return {
    list: answer(async (req) => ({ data: await service.list(companyOf(req, req.params.organizationId)) })),
    get: answer(async (req) => ({ data: await service.get(companyOf(req), idOf(req)) })),
    create: change(async (req) => {
      const company = companyToWrite(req, req.body?.organization_id);
      return { data: await service.create(company, String(req.userId), req.body ?? {}) };
    }, 201),
    update: change(async (req) => ({ data: await service.update(companyOf(req), idOf(req), req.body ?? {}) })),
    remove: change(async (req) => {
      await service.remove(companyOf(req), idOf(req));
      return { message: `${kind.label} deleted successfully` };
    }),
    assign: change(async (req) => {
      await service.assign(await findStaff(req, req.body?.employeeId), req.body?.[assignKey]);
      return { message: `${kind.label} assigned successfully` };
    }),
    countPeople: answer(async (req) => ({ count: await service.countPeople(companyOf(req), idOf(req)) })),
  };
}

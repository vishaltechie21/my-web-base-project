import { Response } from 'express';
import { DepartmentService } from '../services/departmentService.js';
import { CustomRequest } from '../middleware/auth.js';
import { resolveOrganizationScope } from '../utils/requestScope.js';

/** The company of this request. Only an administrator may name another one. */
const companyOf = (req: CustomRequest): string | null =>
  resolveOrganizationScope(req.userRole, req.userId || '', req.organizationId, req.query.organizationId || req.body?.organizationId)
    .organizationId;

/** Runs one action and answers in the shape the client expects. */
const answer =
  (failure: string, action: (req: CustomRequest) => Promise<unknown>, okStatus = 200) =>
  async (req: CustomRequest, res: Response): Promise<void> => {
    try {
      res.status(okStatus).json({ success: true, data: await action(req) });
    } catch (error) {
      const { status = 500, message = failure } = error as { status?: number; message?: string };
      res.status(status).json({ success: false, error: message });
    }
  };

export class DepartmentController {
  /** GET /api/departments */
  static listDepartments = answer('Failed to fetch departments', (req) => DepartmentService.list(companyOf(req)));

  /** POST /api/departments */
  static createDepartment = answer('Failed to create department', (req) => DepartmentService.create(companyOf(req), req.body), 201);

  /** PUT /api/departments/:id */
  static updateDepartment = answer('Failed to update department', (req) =>
    DepartmentService.update(companyOf(req), String(req.params.id), req.body)
  );

  /** DELETE /api/departments/:id */
  static deleteDepartment = answer('Failed to delete department', (req) =>
    DepartmentService.remove(companyOf(req), String(req.params.id))
  );

  /** POST /api/departments/:id/members { user_ids } */
  static addMembers = answer('Failed to add members', (req) =>
    DepartmentService.addMembers(companyOf(req), String(req.params.id), req.body?.user_ids)
  );
}

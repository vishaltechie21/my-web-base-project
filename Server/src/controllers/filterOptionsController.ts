import { Response } from 'express'
import { FilterOptionsBackendService } from '../services/filterOptionsBackendService.js'
import { CustomRequest } from '../middleware/auth.js'
import type { LeadAccessContext } from '../services/leadAccess.js'

export class FilterOptionsController {
  static async getAll(req: CustomRequest, res: Response) {
    try {
      const ctx: LeadAccessContext = {
        userId: req.userId || '',
        userRole: req.userRole || '',
        organizationId: req.organizationId
      }
      const data = await FilterOptionsBackendService.getAll(ctx)
      return res.status(200).json({ success: true, data })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return res.status(500).json({ success: false, error: message })
    }
  }
}

import { Response } from 'express'
import { CustomRequest } from '../middleware/auth.js'
import { UnitReleaseRequestService } from '../services/unitReleaseRequestService.js'

export class UnitReleaseRequestController {
  static async createReleaseRequest(req: CustomRequest, res: Response) {
    try {
      const result = await UnitReleaseRequestService.createReleaseRequest({
        plotId: req.body.plotId,
        leadId: req.body.leadId,
        reason: req.body.reason,
        newLeadId: req.body.newLeadId,
        organizationId: req.body.organizationId || req.organizationId || '',
        requestedBy: req.body.requestedBy || req.userId || '',
        holdSnapshot: req.body.holdSnapshot
      })
      return res.status(201).json({ success: true, data: result })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return res.status(400).json({ success: false, error: message })
    }
  }
}

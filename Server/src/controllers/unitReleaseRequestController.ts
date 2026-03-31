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

  static async getRequestsByLead(req: CustomRequest, res: Response) {
    try {
      const { leadId } = req.params

      if (!leadId) {
        return res.status(400).json({ success: false, error: 'Lead ID is required' })
      }

      const result = await UnitReleaseRequestService.getRequestsByLead(leadId)
      return res.status(200).json({ success: true, data: result })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return res.status(500).json({ success: false, error: message })
    }
  }

  static async checkPendingReleaseRequests(req: CustomRequest, res: Response) {
    try {
      const plotIds = req.body.plotIds as string[]

      if (!Array.isArray(plotIds) || plotIds.length === 0) {
        return res.status(200).json({ success: true, data: [] })
      }

      const result = await UnitReleaseRequestService.checkPendingReleaseRequests(plotIds)
      return res.status(200).json({ success: true, data: result })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return res.status(500).json({ success: false, error: message })
    }
  }

  static async getManagerPendingRequests(req: CustomRequest, res: Response) {
    try {
      const { managerId } = req.params

      if (!managerId) {
        return res.status(400).json({ success: false, error: 'Manager ID is required' })
      }

      const result = await UnitReleaseRequestService.getManagerPendingRequests(managerId)
      return res.status(200).json({ success: true, data: result })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return res.status(500).json({ success: false, error: message })
    }
  }

  static async getManagerRecentDecisions(req: CustomRequest, res: Response) {
    try {
      const { managerId } = req.params

      if (!managerId) {
        return res.status(400).json({ success: false, error: 'Manager ID is required' })
      }

      const result = await UnitReleaseRequestService.getManagerRecentDecisions(managerId)
      return res.status(200).json({ success: true, data: result })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return res.status(500).json({ success: false, error: message })
    }
  }
}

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

  static async getAgentReleaseRequests(req: CustomRequest, res: Response) {
    try {
      const { agentId } = req.params

      if (!agentId) {
        return res.status(400).json({ success: false, error: 'Agent ID is required' })
      }

      const result = await UnitReleaseRequestService.getAgentReleaseRequests(agentId)
      return res.status(200).json({ success: true, data: result })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return res.status(500).json({ success: false, error: message })
    }
  }

  static async getPendingRequestsByLead(req: CustomRequest, res: Response) {
    try {
      const { leadId } = req.params

      if (!leadId) {
        return res.status(400).json({ success: false, error: 'Lead ID is required' })
      }

      const result = await UnitReleaseRequestService.getPendingRequestsByLead(leadId)
      return res.status(200).json({ success: true, data: result })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return res.status(500).json({ success: false, error: message })
    }
  }

  static async cancelPendingRequestsForLead(req: CustomRequest, res: Response) {
    try {
      const { leadId } = req.params
      const { reason } = req.body
      const cancelledBy = req.body.cancelledBy || req.userId || ''

      if (!leadId) {
        return res.status(400).json({ success: false, error: 'Lead ID is required' })
      }

      if (!reason) {
        return res.status(400).json({ success: false, error: 'Cancellation reason is required' })
      }

      const profile: { id: string; name: string; role: string; organizationId?: string } = {
        id: req.userId || '',
        name: String((req as any).user?.name || ''),
        role: req.userRole || '',
      }

      if (req.organizationId) {
        profile.organizationId = req.organizationId
      }

      const result = await UnitReleaseRequestService.cancelPendingRequestsForLead(
        leadId, 
        reason, 
        cancelledBy, 
        profile.name, 
        profile.role
      )
      return res.status(200).json({ success: true, data: result })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return res.status(400).json({ success: false, error: message })
    }
  }

  static async decideReleaseRequest(req: CustomRequest, res: Response) {
    try {
      const { requestId, action, decisionNotes, targetLeadId } = req.body

      if (!requestId || !action) {
        return res.status(400).json({ success: false, error: 'Request ID and action are required' })
      }

      if (action !== 'approve' && action !== 'reject') {
        return res.status(400).json({ success: false, error: 'Action must be "approve" or "reject"' })
      }

      const profile: { id: string; name: string; role: string; organizationId?: string } = {
        id: req.userId || '',
        name: String((req as any).user?.name || ''),
        role: String((req as any).user?.role || req.userRole || ''),
      }

      if (req.organizationId) {
        profile.organizationId = req.organizationId
      }

      const result = await UnitReleaseRequestService.decideReleaseRequest(
        requestId,
        action,
        profile,
        decisionNotes,
        targetLeadId
      )

      return res.status(200).json({ success: true, data: result })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return res.status(400).json({ success: false, error: message })
    }
  }

  static async getUnitWithProjectInfo(req: CustomRequest, res: Response) {
    try {
      const { plotId } = req.params

      if (!plotId) {
        return res.status(400).json({ success: false, error: 'Plot ID is required' })
      }

      const result = await UnitReleaseRequestService.getUnitWithProjectInfo(plotId)
      return res.status(200).json({ success: true, data: result })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return res.status(500).json({ success: false, error: message })
    }
  }
}

import { Response } from 'express'
import { CustomRequest } from '../middleware/auth.js'
import { DealInventoryReadService } from '../services/dealInventoryReadService.js'

export class DealInventoryReadController {
  static async plotsByIds(req: CustomRequest, res: Response) {
    try {
      const ids = (req.body?.ids as string[]) || []
      const rows = await DealInventoryReadService.plotsByIds(
        ids,
        req.userId || '',
        req.userRole || '',
        req.organizationId
      )
      return res.status(200).json({ success: true, plots: rows })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      const status = message.includes('Access denied') ? 403 : 500
      return res.status(status).json({ success: false, error: message })
    }
  }

  static async myLeadPlotIds(req: CustomRequest, res: Response) {
    try {
      const ids = await DealInventoryReadService.myAssignedLeadPlotIds(
        req.userId || '',
        req.userRole || '',
        req.organizationId
      )
      return res.status(200).json({ success: true, plotIds: ids })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return res.status(500).json({ success: false, error: message })
    }
  }

  static async linkedToPlot(req: CustomRequest, res: Response) {
    try {
      const plotId = req.query.plotId as string
      const excludeLeadId = req.query.excludeLeadId as string
      if (!plotId || !excludeLeadId) {
        return res.status(400).json({ success: false, error: 'plotId and excludeLeadId are required' })
      }
      const leads = await DealInventoryReadService.leadsLinkedToPlot(
        plotId,
        excludeLeadId,
        req.userId || '',
        req.userRole || '',
        req.organizationId
      )
      return res.status(200).json({ success: true, leads })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      const status = message.includes('Unauthorized') ? 403 : 500
      return res.status(status).json({ success: false, error: message })
    }
  }

  static async projectName(req: CustomRequest, res: Response) {
    try {
      const { projectId } = req.params
      if (!projectId) return res.status(400).json({ success: false, error: 'projectId required' })
      const name = await DealInventoryReadService.projectName(projectId)
      return res.status(200).json({ success: true, name })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return res.status(500).json({ success: false, error: message })
    }
  }

  static async pendingReleaseRequests(req: CustomRequest, res: Response) {
    try {
      const plotIds = (req.body?.plotIds as string[]) || []
      const map = await DealInventoryReadService.pendingReleaseRequestsByPlotIds(
        plotIds,
        req.userId || '',
        req.userRole || '',
        req.organizationId
      )
      const entries = Array.from(map.entries()).map(([plotId, v]) => ({ plotId, ...v }))
      return res.status(200).json({ success: true, pending: entries })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      const status = message.includes('Access denied') ? 403 : 500
      return res.status(status).json({ success: false, error: message })
    }
  }

  static async blockName(req: CustomRequest, res: Response) {
    try {
      const { blockId } = req.params
      if (!blockId) return res.status(400).json({ success: false, error: 'blockId required' })
      const name = await DealInventoryReadService.blockName(blockId)
      return res.status(200).json({ success: true, name })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return res.status(500).json({ success: false, error: message })
    }
  }
}

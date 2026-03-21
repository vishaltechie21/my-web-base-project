import { Response } from 'express'
import { CustomRequest } from '../middleware/auth.js'
import { DealsBoardService, DealsViewType } from '../services/dealsBoardService.js'

export class DealsBoardController {
  static async list(req: CustomRequest, res: Response) {
    try {
      const userId = req.userId
      const userRole = req.userRole
      if (!userId || !userRole) {
        return res.status(401).json({ success: false, error: 'Unauthorized' })
      }

      const viewType = (req.query.viewType as DealsViewType) || 'all'
      const stageFilter = (req.query.stageFilter as string) || 'all'
      const stageFilterValue = req.query.stageFilterValue === 'null' || req.query.stageFilterValue === ''
        ? null
        : (req.query.stageFilterValue as string) || null

      const profile = {
        id: userId,
        role: userRole,
        organization_id: req.organizationId ?? null
      }

      const rows = await DealsBoardService.fetchDealsList(profile, {
        viewType,
        stageFilterValue,
        stageFilter
      })

      return res.status(200).json({ success: true, rows })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return res.status(500).json({ success: false, error: message })
    }
  }

  static async stageCounts(req: CustomRequest, res: Response) {
    try {
      const userId = req.userId
      const userRole = req.userRole
      if (!userId || !userRole) {
        return res.status(401).json({ success: false, error: 'Unauthorized' })
      }

      const profile = {
        id: userId,
        role: userRole,
        organization_id: req.organizationId ?? null
      }

      const counts = await DealsBoardService.fetchStageCounts(profile)
      return res.status(200).json({ success: true, ...counts })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return res.status(500).json({ success: false, error: message })
    }
  }
}

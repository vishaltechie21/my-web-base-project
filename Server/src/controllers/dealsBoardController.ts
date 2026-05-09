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

  static async bulkDelete(req: CustomRequest, res: Response) {
    try {
      const { ids } = req.body
      if (!ids || !Array.isArray(ids)) {
        return res.status(400).json({ success: false, error: 'Deal IDs are required' })
      }

      const userId = req.userId
      const userRole = req.userRole
      if (!userId || !userRole) {
        return res.status(401).json({ success: false, error: 'Unauthorized' })
      }

      // Authorization check (same as frontend)
      if (!(userRole === 'administrator' || userRole === 'organization' || userRole === 'manager' || userRole === 'super_admin')) {
        return res.status(403).json({ success: false, error: 'You do not have permission to delete deals' })
      }

      await DealsBoardService.bulkDeleteDeals(ids)

      return res.status(200).json({ success: true, message: 'Deals deleted successfully' })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return res.status(500).json({ success: false, error: message })
    }
  }
}

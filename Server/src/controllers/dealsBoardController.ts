import { Response } from 'express'
import { CustomRequest } from '../middleware/auth.js'
import { DealsBoardService, DealsViewType } from '../services/dealsBoardService.js'
import { assertControllerAction, handleControllerAuthError } from '../authorization/controllerAuthorization.js'
import { getRequestAuthContext } from '../authorization/requestAuthContext.js'

export class DealsBoardController {
  private static async buildProfile(req: CustomRequest) {
    const authCtx = await getRequestAuthContext(req)
    return {
      id: req.userId || '',
      role: req.userRole || '',
      organization_id: req.organizationId ?? null,
      permissions: authCtx?.permissions ?? null,
    }
  }

  static async list(req: CustomRequest, res: Response) {
    try {
      await assertControllerAction(req, 'deals', 'view');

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

      const profile = await DealsBoardController.buildProfile(req)

      const rows = await DealsBoardService.fetchDealsList(profile, {
        viewType,
        stageFilterValue,
        stageFilter
      })

      return res.status(200).json({ success: true, rows })
    } catch (error: unknown) {
      handleControllerAuthError(res, error)
      return
    }
  }

  static async stageCounts(req: CustomRequest, res: Response) {
    try {
      await assertControllerAction(req, 'deals', 'view')

      const userId = req.userId
      const userRole = req.userRole
      if (!userId || !userRole) {
        return res.status(401).json({ success: false, error: 'Unauthorized' })
      }

      const profile = await DealsBoardController.buildProfile(req)

      const counts = await DealsBoardService.fetchStageCounts(profile)
      return res.status(200).json({ success: true, ...counts })
    } catch (error: unknown) {
      handleControllerAuthError(res, error)
      return
    }
  }

  static async bulkDelete(req: CustomRequest, res: Response) {
    try {
      const { ids } = req.body
      if (!ids || !Array.isArray(ids)) {
        return res.status(400).json({ success: false, error: 'Deal IDs are required' })
      }

      await assertControllerAction(req, 'deals', 'delete')

      await DealsBoardService.bulkDeleteDeals(ids)

      return res.status(200).json({ success: true, message: 'Deals deleted successfully' })
    } catch (error: unknown) {
      handleControllerAuthError(res, error)
      return
    }
  }
}

import { Response } from 'express'
import { OrganizationLeadStatusBackendService } from '../services/organizationLeadStatusBackendService.js'
import { CustomRequest } from '../middleware/auth.js'

export class OrganizationLeadStatusController {
  static async get(req: CustomRequest, res: Response) {
    try {
      const { organizationId } = req.params
      if (!organizationId) {
        return res.status(400).json({ success: false, error: 'organizationId is required' })
      }
      await OrganizationLeadStatusBackendService.assertCanReadOrganizationStatuses(
        organizationId,
        req.userRole || '',
        req.userId || '',
        req.organizationId
      )
      const statuses = await OrganizationLeadStatusBackendService.getOrganizationStatuses(organizationId)
      return res.status(200).json({ success: true, statuses })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      const status = message.includes('Unauthorized') ? 403 : 500
      return res.status(status).json({ success: false, error: message })
    }
  }

  static async put(req: CustomRequest, res: Response) {
    try {
      const { organizationId } = req.params
      const { selectedStatuses } = req.body as { selectedStatuses?: string[] }
      if (!organizationId) {
        return res.status(400).json({ success: false, error: 'organizationId is required' })
      }
      if (!Array.isArray(selectedStatuses)) {
        return res.status(400).json({ success: false, error: 'selectedStatuses array is required' })
      }
      await OrganizationLeadStatusBackendService.assertCanSaveOrganizationStatuses(
        organizationId,
        req.userRole || '',
        req.userId || ''
      )
      await OrganizationLeadStatusBackendService.saveOrganizationStatuses(organizationId, selectedStatuses)
      return res.status(200).json({ success: true })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      const status = message.includes('Unauthorized') ? 403 : 400
      return res.status(status).json({ success: false, error: message })
    }
  }
}

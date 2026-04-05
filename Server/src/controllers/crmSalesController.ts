import { Response } from 'express'
import { CustomRequest } from '../middleware/auth.js'
import { CrmSaleService } from '../services/crmSaleService.js'

export class CrmSalesController {
  static async create(req: CustomRequest, res: Response) {
    try {
      const row = await CrmSaleService.createSale(
        req.body,
        req.userId || '',
        req.userRole || '',
        req.organizationId
      )
      return res.status(201).json({ success: true, sale: row })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return res.status(400).json({ success: false, error: message })
    }
  }

  static async getById(req: CustomRequest, res: Response) {
    try {
      const { id } = req.params
      if (!id) return res.status(400).json({ success: false, error: 'id is required' })
      const row = await CrmSaleService.getSale(
        id,
        req.userId || '',
        req.userRole || '',
        req.organizationId ?? null
      )
      if (!row) return res.status(404).json({ success: false, error: 'Not found' })
      return res.status(200).json({ success: true, sale: row })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      const status = message.includes('Unauthorized') ? 403 : 500
      return res.status(status).json({ success: false, error: message })
    }
  }

  static async getByLead(req: CustomRequest, res: Response) {
    try {
      const { leadId } = req.params
      if (!leadId) return res.status(400).json({ success: false, error: 'leadId is required' })
      const row = await CrmSaleService.getLeadSale(
        leadId,
        req.userId || '',
        req.userRole || '',
        req.organizationId ?? null
      )
      return res.status(200).json({ success: true, sale: row })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      const status = message.includes('Unauthorized') ? 403 : 500
      return res.status(status).json({ success: false, error: message })
    }
  }

  static async update(req: CustomRequest, res: Response) {
    try {
      const { id } = req.params
      if (!id) return res.status(400).json({ success: false, error: 'id is required' })
      const row = await CrmSaleService.updateSale(
        id,
        req.body,
        req.userId || '',
        req.userRole || '',
        req.organizationId ?? null
      )
      return res.status(200).json({ success: true, sale: row })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return res.status(400).json({ success: false, error: message })
    }
  }
}

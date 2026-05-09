import { Response } from 'express'
import { CustomRequest } from '../middleware/auth.js'
import { CrmQuotationService } from '../services/crmQuotationService.js'
import { QuotationExpiryService } from '../services/quotationExpiryService.js'

export class QuotationsController {
  static async create(req: CustomRequest, res: Response) {
    try {
      const row = await CrmQuotationService.createQuotation(
        req.body,
        req.userId || '',
        req.userRole || '',
        req.organizationId ?? null
      )
      return res.status(201).json({ success: true, quotation: row })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return res.status(400).json({ success: false, error: message })
    }
  }

  static async getById(req: CustomRequest, res: Response) {
    try {
      const { id } = req.params
      if (!id) return res.status(400).json({ success: false, error: 'id is required' })
      const row = await CrmQuotationService.getQuotation(
        id,
        req.userId || '',
        req.userRole || '',
        req.organizationId ?? null
      )
      if (!row) return res.status(404).json({ success: false, error: 'Not found' })
      return res.status(200).json({ success: true, quotation: row })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      const status = message.includes('Unauthorized') ? 403 : 500
      return res.status(status).json({ success: false, error: message })
    }
  }

  static async listByLead(req: CustomRequest, res: Response) {
    try {
      const { leadId } = req.params
      if (!leadId) return res.status(400).json({ success: false, error: 'leadId is required' })
      const rows = await CrmQuotationService.getLeadQuotations(
        leadId,
        req.userId || '',
        req.userRole || '',
        req.organizationId ?? null
      )
      return res.status(200).json({ success: true, quotations: rows })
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
      const row = await CrmQuotationService.updateQuotation(
        id,
        req.body,
        req.userId || '',
        req.userRole || '',
        req.organizationId ?? null
      )
      return res.status(200).json({ success: true, quotation: row })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return res.status(400).json({ success: false, error: message })
    }
  }

  static async removeItem(req: CustomRequest, res: Response) {
    try {
      const { quotationId, plotId } = req.params
      if (!quotationId || !plotId) {
        return res.status(400).json({ success: false, error: 'quotationId and plotId are required' })
      }
      const row = await CrmQuotationService.removeQuotationItem(
        quotationId,
        plotId,
        req.userId || '',
        req.userRole || '',
        req.organizationId ?? null
      )
      return res.status(200).json({ success: true, quotation: row })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return res.status(400).json({ success: false, error: message })
    }
  }

  static async removeItemsByPlotIds(req: CustomRequest, res: Response) {
    try {
      const { quotationId } = req.params
      if (!quotationId) return res.status(400).json({ success: false, error: 'quotationId is required' })
      const plotIds = (req.body?.plotIds as string[]) || []
      const row = await CrmQuotationService.removeQuotationItemsByPlotIds(
        quotationId,
        plotIds,
        req.userId || '',
        req.userRole || '',
        req.organizationId ?? null
      )
      return res.status(200).json({ success: true, quotation: row })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return res.status(400).json({ success: false, error: message })
    }
  }

  static async checkExpiry(req: CustomRequest, res: Response) {
    try {
      const { leadId } = req.params
      if (!leadId) return res.status(400).json({ success: false, error: 'leadId is required' })
      const result = await QuotationExpiryService.checkAndProcessExpiredQuotation(leadId)
      return res.status(200).json({ success: true, ...result })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return res.status(500).json({ success: false, error: message })
    }
  }

  static async checkAllExpiry(_req: CustomRequest, res: Response) {
    try {
      const result = await QuotationExpiryService.checkAllExpiredQuotations()
      return res.status(200).json({ success: true, results: result })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return res.status(500).json({ success: false, error: message })
    }
  }
}

import { Response } from 'express'
import { CustomRequest } from '../middleware/auth.js'
import { TimelineWriteService } from '../services/timelineWriteService.js'

export class TimelineWriteController {
  static async updateEvent(req: CustomRequest, res: Response) {
    try {
      const { eventId } = req.params
      if (!eventId) {
        return res.status(400).json({ success: false, error: 'eventId is required' })
      }
      const patch: { metadata?: Record<string, unknown>; description?: string | null; title?: string } = {}
      if (req.body?.metadata !== undefined) patch.metadata = req.body.metadata as Record<string, unknown>
      if (req.body?.description !== undefined) patch.description = req.body.description as string | null
      if (req.body?.title !== undefined) patch.title = req.body.title as string

      await TimelineWriteService.updateEvent(
        eventId,
        patch,
        req.userId || '',
        req.userRole || '',
        req.organizationId ?? null
      )
      return res.status(200).json({ success: true })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      const status = message.includes('Unauthorized') || message.includes('not found') ? 403 : 400
      return res.status(status).json({ success: false, error: message })
    }
  }

  static async expireLeadReopenRequests(req: CustomRequest, res: Response) {
    try {
      const { leadId } = req.params
      if (!leadId) {
        return res.status(400).json({ success: false, error: 'leadId is required' })
      }
      const reason =
        typeof req.body?.expired_reason === 'string'
          ? req.body.expired_reason
          : 'Deal closed as lost'
      await TimelineWriteService.expirePendingReopenRequestsForLead(
        leadId,
        reason,
        req.userId || '',
        req.userRole || '',
        req.organizationId ?? null
      )
      return res.status(200).json({ success: true })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      const status = message.includes('Unauthorized') ? 403 : 400
      return res.status(status).json({ success: false, error: message })
    }
  }

  static async createEvent(req: CustomRequest, res: Response) {
    try {
      const id = await TimelineWriteService.createEvent(
        req.body,
        req.userId || '',
        req.userRole || '',
        req.organizationId ?? null
      )
      return res.status(201).json({ success: true, id })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      const status = message.includes('Unauthorized') || message.includes('not found') ? 403 : 400
      return res.status(status).json({ success: false, error: message })
    }
  }

  static async autoCreateEvent(req: CustomRequest, res: Response) {
    try {
      const {
        leadId,
        eventType,
        eventSubtype,
        title,
        description,
        metadata,
        outcome,
        duration
      } = req.body

      const body = {
        lead_id: leadId,
        event_type: eventType,
        event_subtype: eventSubtype,
        title: title,
        description: description,
        metadata: metadata || {},
        outcome: outcome,
        duration: duration
      }

      const id = await TimelineWriteService.createEvent(
        body,
        req.userId || '',
        req.userRole || '',
        req.organizationId ?? null
      )
      return res.status(201).json({ success: true, id })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      const status = message.includes('Unauthorized') || message.includes('not found') ? 403 : 400
      return res.status(status).json({ success: false, error: message })
    }
  }

  static async addNote(req: CustomRequest, res: Response) {
    try {
      const { eventId } = req.params
      if (!eventId) {
        return res.status(400).json({ success: false, error: 'eventId is required' })
      }
      const id = await TimelineWriteService.addNote(
        eventId,
        req.body,
        req.userId || '',
        req.userRole || '',
        req.organizationId ?? null
      )
      return res.status(201).json({ success: true, id })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      const status = message.includes('Unauthorized') || message.includes('not found') ? 403 : 400
      return res.status(status).json({ success: false, error: message })
    }
  }

  static async deleteEvent(req: CustomRequest, res: Response) {
    try {
      const { eventId } = req.params
      if (!eventId) {
        return res.status(400).json({ success: false, error: 'eventId is required' })
      }
      await TimelineWriteService.deleteEvent(
        eventId,
        req.userId || '',
        req.userRole || '',
        req.organizationId ?? null
      )
      return res.status(200).json({ success: true })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      const status = message.includes('Unauthorized') || message.includes('not found') ? 403 : 500
      return res.status(status).json({ success: false, error: message })
    }
  }

  static async updateNote(req: CustomRequest, res: Response) {
    try {
      const { noteId } = req.params
      if (!noteId) {
        return res.status(400).json({ success: false, error: 'noteId is required' })
      }
      await TimelineWriteService.updateNote(
        noteId,
        req.body,
        req.userId || '',
        req.userRole || '',
        req.organizationId ?? null
      )
      return res.status(200).json({ success: true })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      const status = message.includes('Unauthorized') || message.includes('not found') ? 403 : 500
      return res.status(status).json({ success: false, error: message })
    }
  }

  static async deleteNote(req: CustomRequest, res: Response) {
    try {
      const { noteId } = req.params
      if (!noteId) {
        return res.status(400).json({ success: false, error: 'noteId is required' })
      }
      await TimelineWriteService.deleteNote(
        noteId,
        req.userId || '',
        req.userRole || '',
        req.organizationId ?? null
      )
      return res.status(200).json({ success: true })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      const status = message.includes('Unauthorized') || message.includes('not found') ? 403 : 500
      return res.status(status).json({ success: false, error: message })
    }
  }
}

import { Response } from 'express'
import { CustomRequest } from '../middleware/auth.js'
import { supabase } from '../config/database.js'

export class CallingReadController {
  /** Active Tata Tele / CallerDesk integrations for the caller's organization */
  static async getActivePlatforms(req: CustomRequest, res: Response) {
    try {
      const userRole = req.userRole || ''
      const organizationId =
        req.organizationId ?? (userRole === 'organization' ? req.userId : null)

      if (!organizationId) {
        return res.status(200).json({
          success: true,
          platforms: { tata: false, callerdesk: false }
        })
      }

      const { data, error } = await supabase
        .from('organization_tata_tele_config')
        .select('calling_platform')
        .eq('organization_id', organizationId)
        .eq('is_active', true)

      if (error) throw error

      const platforms = (data || []).map((row) => String(row.calling_platform))
      return res.status(200).json({
        success: true,
        platforms: {
          tata: platforms.includes('tata_tele'),
          callerdesk: platforms.includes('callerdesk')
        }
      })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return res.status(500).json({ success: false, error: message })
    }
  }
}

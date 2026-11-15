import { Response } from 'express'
import { CustomRequest } from '../middleware/auth.js'
import { supabase } from '../config/database.js'

// In-memory fallback cache in case table has not been migrated yet
const inMemoryPortalSettings = new Map<string, Record<string, unknown>>()
const inMemoryAuditLogs: Array<{
  id: string
  organization_id: string
  key: string
  previous_value: unknown
  new_value: unknown
  changed_by: string
  changed_by_name?: string
  created_at: string
}> = []

const DEFAULT_PORTAL_SETTINGS: Record<string, unknown> = {
  general_branding: {
    portal_name: 'Vishray Employee Portal',
    welcome_message: 'Welcome to your employee self-service workspace.',
    primary_color: '#20AE9B',
    secondary_color: '#0d9488',
    logo_url: '',
    support_email: 'support@vishray.app',
  },
  modules_access: {
    attendance: true,
    leaves: true,
    payslips: false, // Hidden placeholder as payroll was removed
    documents: true,
    helpdesk: true,
    directory: true,
    role_matrix: {
      agent: ['attendance', 'leaves', 'documents', 'helpdesk', 'directory'],
      user: ['attendance', 'leaves', 'documents', 'helpdesk', 'directory'],
      other: ['attendance', 'leaves', 'documents', 'helpdesk', 'directory'],
      manager: ['attendance', 'leaves', 'documents', 'helpdesk', 'directory'],
      hr: ['attendance', 'leaves', 'documents', 'helpdesk', 'directory'],
    },
  },
  profile_workflows: {
    direct_edit_fields: ['phone', 'emergency_contact', 'current_address', 'bio'],
    approval_required_fields: ['name', 'bank_account', 'pan_number', 'aadhaar_number', 'designation'],
    approval_chain: ['reporting_manager', 'hr'],
  },
  announcements_policies: {
    allow_department_targeting: true,
    require_policy_acknowledgement: true,
    pinned_announcements_limit: 3,
  },
  helpdesk_notifications: {
    categories: ['IT & Hardware', 'HR & Payroll', 'Administration', 'Facilities'],
    sla_hours: { low: 48, medium: 24, high: 8, urgent: 4 },
    default_assignee_role: 'hr',
    email_notifications: true,
    in_app_notifications: true,
  },
  dashboard_widgets: {
    show_birthdays: true,
    show_anniversaries: true,
    show_new_joiners: true,
    show_who_is_on_leave: true,
    show_quick_links: true,
    show_holidays: true,
  },
}

export class PortalSettingsController {
  /**
   * Get all portal settings for the user's organization
   */
  static async getSettings(req: CustomRequest, res: Response): Promise<void> {
    try {
      const organizationId = req.organizationId || (req.userRole === 'organization' ? req.userId : null)
      if (!organizationId) {
        res.status(400).json({ success: false, error: 'Organization ID is required' })
        return
      }

      // Try reading from supabase table
      let settingsMap: Record<string, unknown> = {}

      try {
        const { data, error } = await supabase
          .from('portal_settings')
          .select('key, value, updated_at, updated_by')
          .eq('organization_id', organizationId)

        if (!error && data && data.length > 0) {
          data.forEach((row: { key: string; value: unknown }) => {
            settingsMap[row.key] = row.value
          })
        }
      } catch (_err) {
        // Fallback to in-memory if table does not exist
      }

      // Merge with in-memory or defaults
      const memorySettings = inMemoryPortalSettings.get(organizationId) || {}
      settingsMap = {
        ...DEFAULT_PORTAL_SETTINGS,
        ...memorySettings,
        ...settingsMap,
      }

      res.json({
        success: true,
        data: settingsMap,
      })
    } catch (error) {
      console.error('[PortalSettingsController.getSettings] Error:', error)
      res.status(500).json({ success: false, error: 'Failed to fetch portal settings' })
    }
  }

  /**
   * Update a specific portal setting key
   * Only administrator, organization, hr are permitted
   */
  static async updateSetting(req: CustomRequest, res: Response): Promise<void> {
    try {
      const organizationId = req.organizationId || (req.userRole === 'organization' ? req.userId : null)
      const userRole = req.userRole || req.user?.role
      const userId = req.userId || req.user?.id

      if (!organizationId) {
        res.status(400).json({ success: false, error: 'Organization ID is required' })
        return
      }

      // Strict role check: employees cannot modify portal settings
      const isAdminOrHr = userRole === 'administrator' || userRole === 'organization' || userRole === 'hr'
      if (!isAdminOrHr) {
        res.status(403).json({ success: false, error: 'Permission denied. Only admins and HR can configure portal settings.' })
        return
      }

      const { key } = req.params
      const { value } = req.body

      if (!key) {
        res.status(400).json({ success: false, error: 'Setting key is required' })
        return
      }

      // Store in memory
      const currentOrgSettings = inMemoryPortalSettings.get(organizationId) || { ...DEFAULT_PORTAL_SETTINGS }
      const previousValue = currentOrgSettings[key] || DEFAULT_PORTAL_SETTINGS[key]
      currentOrgSettings[key] = value
      inMemoryPortalSettings.set(organizationId, currentOrgSettings)

      // Try database upsert
      try {
        await supabase
          .from('portal_settings')
          .upsert(
            {
              organization_id: organizationId,
              key,
              value,
              updated_by: userId || null,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'organization_id,key' }
          )

        // Try audit log insert in portal_settings_audit and timeline_events
        try {
          await supabase
            .from('portal_settings_audit')
            .insert({
              organization_id: organizationId,
              setting_key: key,
              old_value: previousValue,
              new_value: value,
              changed_by: userId || null,
            })
        } catch (_auditErr) {
          try {
            // Fallback to legacy portal_settings_audit_logs if present
            await supabase
              .from('portal_settings_audit_logs')
              .insert({
                organization_id: organizationId,
                key,
                previous_value: previousValue,
                new_value: value,
                changed_by: userId || null,
              })
          } catch (_legacyErr) {
            // ignore
          }
        }

        // Also record to timeline_events audit trail
        try {
          await supabase
            .from('timeline_events')
            .insert({
              organization_id: organizationId,
              agent_id: userId || organizationId,
              event_type: 'portal_settings_updated',
              event_subtype: 'portal_config',
              title: `Updated portal setting: ${key}`,
              description: `Portal setting '${key}' was modified`,
              metadata: { key, previous_value: previousValue, new_value: value },
              entity_type: 'portal_setting',
            })
        } catch (_timelineErr) {
          // ignore
        }
      } catch (_dbErr) {
        // Log in-memory
        inMemoryAuditLogs.unshift({
          id: `audit-${Date.now()}`,
          organization_id: organizationId,
          key,
          previous_value: previousValue,
          new_value: value,
          changed_by: userId || 'admin',
          created_at: new Date().toISOString(),
        })
      }

      res.json({
        success: true,
        data: {
          key,
          value,
          updated_at: new Date().toISOString(),
        },
      })
    } catch (error) {
      console.error('[PortalSettingsController.updateSetting] Error:', error)
      res.status(500).json({ success: false, error: 'Failed to update portal setting' })
    }
  }

  /**
   * Get audit log history for portal settings
   */
  static async getAuditLogs(req: CustomRequest, res: Response): Promise<void> {
    try {
      const organizationId = req.organizationId || (req.userRole === 'organization' ? req.userId : null)
      const userRole = req.userRole || req.user?.role

      if (!organizationId) {
        res.status(400).json({ success: false, error: 'Organization ID is required' })
        return
      }

      const isAdminOrHr = userRole === 'administrator' || userRole === 'organization' || userRole === 'hr'
      if (!isAdminOrHr) {
        res.status(403).json({ success: false, error: 'Permission denied.' })
        return
      }

      let logs: Array<Record<string, unknown>> = []

      try {
        const { data, error } = await supabase
          .from('portal_settings_audit_logs')
          .select(`
            id,
            key,
            previous_value,
            new_value,
            created_at,
            changed_by,
            users:changed_by (name, email)
          `)
          .eq('organization_id', organizationId)
          .order('created_at', { ascending: false })
          .limit(50)

        if (!error && data) {
          logs = data.map((item: Record<string, unknown>) => {
            const userObj = item.users as { name?: string; email?: string } | null
            return {
              id: item.id,
              key: item.key,
              previous_value: item.previous_value,
              new_value: item.new_value,
              created_at: item.created_at,
              changed_by: item.changed_by,
              changed_by_name: userObj?.name || 'Administrator',
            }
          })
        }
      } catch (_err) {
        // Fallback to in-memory audit logs
        logs = inMemoryAuditLogs.filter(l => l.organization_id === organizationId)
      }

      res.json({
        success: true,
        data: logs,
      })
    } catch (error) {
      console.error('[PortalSettingsController.getAuditLogs] Error:', error)
      res.status(500).json({ success: false, error: 'Failed to fetch audit logs' })
    }
  }
}

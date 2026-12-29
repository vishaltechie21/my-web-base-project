import { Response } from 'express'
import crypto from 'crypto'
import { CustomRequest } from '../middleware/auth.js'
import { supabase } from '../config/database.js'
import { getClientIp } from '../utils/sessionUtils.js'

const ESS_ALL_MODULES = [
  'attendance',
  'leaves',
  'payslips',
  'documents',
  'helpdesk',
  'directory',
  'policies',
  'requests',
  'resignation',
  'loans',
  'tasks',
  'appraisal',
  'assets',
  'team',
  'approvals',
]

export const DEFAULT_PORTAL_SETTINGS: Record<string, unknown> = {
  general_branding: {
    portal_name: 'Employee Self-Service Portal',
    welcome_message: 'Welcome to your employee self-service workspace.',
    primary_color: '#20AE9B',
    secondary_color: '#0d9488',
    logo_url: '',
    support_email: 'support@company.local',
  },
  modules_access: {
    attendance: true,
    leaves: true,
    payslips: true,
    documents: true,
    helpdesk: true,
    directory: true,
    policies: true,
    requests: true,
    resignation: true,
    loans: true,
    tasks: true,
    appraisal: true,
    assets: true,
    team: true,
    approvals: true,
    role_matrix: {
      agent: ['attendance', 'leaves', 'payslips', 'documents', 'helpdesk', 'directory', 'policies', 'requests', 'resignation', 'loans', 'tasks', 'appraisal', 'assets'],
      user: ['attendance', 'leaves', 'payslips', 'documents', 'helpdesk', 'directory', 'policies', 'requests', 'resignation', 'loans', 'tasks', 'appraisal', 'assets'],
      other: ['attendance', 'leaves', 'payslips', 'documents', 'helpdesk', 'directory', 'policies', 'requests', 'resignation', 'loans', 'tasks', 'appraisal', 'assets'],
      manager: ESS_ALL_MODULES,
      hr: ESS_ALL_MODULES,
    },
  },
  asset_config: {
    categories: [
      { name: 'Laptop', prefix: 'LAP', kind: 'hardware', useful_life_months: 36, salvage_percent: 10, requires_acknowledgement: true },
      { name: 'Desktop', prefix: 'DT', kind: 'hardware', useful_life_months: 48, salvage_percent: 10, requires_acknowledgement: true },
      { name: 'Mobile Phone', prefix: 'MOB', kind: 'hardware', useful_life_months: 24, salvage_percent: 5, requires_acknowledgement: true },
      { name: 'Monitor & Accessories', prefix: 'ACC', kind: 'accessory', useful_life_months: 36, salvage_percent: 5, requires_acknowledgement: false },
      { name: 'ID / Access Card', prefix: 'ID', kind: 'access_card', useful_life_months: 24, salvage_percent: 0, requires_acknowledgement: true },
      { name: 'Furniture', prefix: 'FRN', kind: 'furniture', useful_life_months: 60, salvage_percent: 10, requires_acknowledgement: false },
      { name: 'Software License', prefix: 'SW', kind: 'software', useful_life_months: 12, salvage_percent: 0, requires_acknowledgement: false },
    ],
    locations: ['Head Office', 'Remote / WFH', 'Branch Office'],
    kits: [
      { name: 'New Joiner Standard Kit', items: ['Laptop', 'Monitor & Accessories', 'ID / Access Card'] },
    ],
    aup_text:
      'I confirm receipt of the company asset(s) listed in the stated condition and agree to use them responsibly for official work, report any loss or damage immediately, and return them upon transfer or exit.',
    block_offboarding_on_unreturned: true,
  },
  profile_workflows: {
    direct_edit_fields: ['phone', 'emergency_contact_name', 'emergency_contact_phone', 'emergency_contact_relation', 'address', 'city', 'state', 'pincode'],
    approval_required_fields: ['name', 'bank_account_number', 'bank_ifsc', 'bank_name', 'pan_number', 'aadhaar_number', 'designation', 'department', 'date_of_birth'],
    approval_chain: ['reporting_manager', 'hr'],
  },
  announcements_policies: {
    allow_department_targeting: true,
    require_policy_acknowledgement: true,
    pinned_announcements_limit: 3,
  },
  helpdesk_notifications: {
    categories: ['IT & Hardware', 'HR & Payroll', 'Leaves & Attendance', 'Administration', 'Facilities'],
    sla_hours: { low: 48, medium: 24, high: 8, urgent: 4 },
    default_assignee_role: 'hr',
    email_notifications: true,
    in_app_notifications: true,
    allow_anonymous_grievance: true,
    grievance_sla_hours: { received: 24, investigation: 240, resolution: 72, satisfied: 168 },
  },
  dashboard_widgets: {
    show_birthdays: true,
    show_anniversaries: true,
    show_new_joiners: true,
    show_who_is_on_leave: true,
    show_quick_links: true,
    show_holidays: true,
    show_latest_payslip: true,
  },
  dpdp_config: {
    enabled: false,
    notice_version: '2026-1',
    notice_text:
      'We collect and process your employment, attendance, leave, payroll, and contact details solely for HR administration, statutory compliance, and payroll processing. You may request access to or correction of your personal data via My Data / Helpdesk.',
  },
  punch_geofence: {
    enabled: false,
    site_name: 'Main Office',
    latitude: null,
    longitude: null,
    radius_meters: 250,
    max_accuracy_meters: 100,
    outside_policy: 'ALLOW_WITH_REASON', // 'BLOCK' | 'ALLOW_WITH_REASON' | 'WARN'
  },
  security_policy: {
    pw_min_length: 8,
    pw_min_classes: 3,
  },
}

function resolveOrgId(req: CustomRequest): string | null {
  return req.organizationId || (req.userRole === 'organization' ? req.userId || null : null)
}

function isPortalAdmin(role?: string): boolean {
  return role === 'administrator' || role === 'organization' || role === 'hr'
}

export async function getOrgPortalSetting<T = Record<string, unknown>>(
  organizationId: string,
  key: string
): Promise<T> {
  const fallback = (DEFAULT_PORTAL_SETTINGS[key] || {}) as T
  try {
    const { data, error } = await supabase
      .from('portal_settings')
      .select('value')
      .eq('organization_id', organizationId)
      .eq('key', key)
      .maybeSingle()

    if (!error && data?.value && typeof data.value === 'object') {
      return { ...(fallback as object), ...(data.value as object) } as T
    }
  } catch {
    // Return defaults if row/table is absent
  }
  return fallback
}

export class PortalSettingsController {
  /**
   * Get all portal settings for the user's organization
   */
  static async getSettings(req: CustomRequest, res: Response): Promise<void> {
    try {
      const organizationId = resolveOrgId(req)
      if (!organizationId) {
        res.status(400).json({ success: false, error: 'Organization ID is required' })
        return
      }

      const dbSettings: Record<string, unknown> = {}
      const { data, error } = await supabase
        .from('portal_settings')
        .select('key, value')
        .eq('organization_id', organizationId)

      if (error) {
        // Missing table in unmigrated dev DB shouldn't crash portal read,
        // but surface warning in server logs instead of silently serving stale memory.
        console.warn('[PortalSettingsController.getSettings] DB query failed, using defaults:', error.message)
      } else if (data) {
        for (const row of data as Array<{ key: string; value: unknown }>) {
          const defVal = DEFAULT_PORTAL_SETTINGS[row.key]
          dbSettings[row.key] =
            defVal && typeof defVal === 'object' && row.value && typeof row.value === 'object'
              ? { ...(defVal as object), ...(row.value as object) }
              : row.value
        }
      }

      res.json({
        success: true,
        data: {
          ...DEFAULT_PORTAL_SETTINGS,
          ...dbSettings,
        },
      })
    } catch (error) {
      console.error('[PortalSettingsController.getSettings] Error:', error)
      res.status(500).json({ success: false, error: 'Failed to fetch portal settings' })
    }
  }

  /**
   * Update a specific portal setting key (administrator, organization, hr only)
   */
  static async updateSetting(req: CustomRequest, res: Response): Promise<void> {
    try {
      const organizationId = resolveOrgId(req)
      const userRole = req.userRole || req.user?.role
      const userId = req.userId || req.user?.id

      if (!organizationId) {
        res.status(400).json({ success: false, error: 'Organization ID is required' })
        return
      }

      if (!isPortalAdmin(userRole)) {
        res.status(403).json({
          success: false,
          error: 'Permission denied. Only admins and HR can configure portal settings.',
        })
        return
      }

      const { key } = req.params
      const { value } = req.body

      if (!key || !(key in DEFAULT_PORTAL_SETTINGS)) {
        res.status(400).json({ success: false, error: `Unknown portal setting key: ${key}` })
        return
      }

      // Fetch previous value from DB
      const { data: existingRow } = await supabase
        .from('portal_settings')
        .select('value')
        .eq('organization_id', organizationId)
        .eq('key', key)
        .maybeSingle()

      const previousValue = existingRow?.value ?? DEFAULT_PORTAL_SETTINGS[key]
      const nowIso = new Date().toISOString()

      // Upsert into portal_settings (do NOT silently swallow failures!)
      const { error: upsertError } = await supabase
        .from('portal_settings')
        .upsert(
          {
            organization_id: organizationId,
            key,
            value,
            updated_by: userId || null,
            updated_at: nowIso,
          },
          { onConflict: 'organization_id,key' }
        )

      if (upsertError) {
        console.error('[PortalSettingsController.updateSetting] Upsert failed:', upsertError)
        res.status(500).json({
          success: false,
          error: `Failed to save portal setting: ${upsertError.message}`,
        })
        return
      }

      // Audit trail in portal_settings_audit
      const { error: auditError } = await supabase.from('portal_settings_audit').insert({
        organization_id: organizationId,
        setting_key: key,
        old_value: previousValue,
        new_value: value,
        changed_by: userId || null,
        changed_at: nowIso,
      })

      if (auditError) {
        console.warn('[PortalSettingsController.updateSetting] Audit insert failed:', auditError.message)
      }

      // Also record in timeline_events (best effort)
      try {
        await supabase.from('timeline_events').insert({
          organization_id: organizationId,
          agent_id: userId || organizationId,
          event_type: 'portal_settings_updated',
          event_subtype: 'portal_config',
          title: `Updated portal setting: ${key}`,
          description: `Portal setting '${key}' was modified`,
          metadata: { key, previous_value: previousValue, new_value: value },
          entity_type: 'portal_setting',
        })
      } catch {
        // Best effort audit
      }

      res.json({
        success: true,
        data: { key, value, updated_at: nowIso },
      })
    } catch (error) {
      console.error('[PortalSettingsController.updateSetting] Error:', error)
      res.status(500).json({ success: false, error: 'Failed to update portal setting' })
    }
  }

  /**
   * Get audit log history for portal settings (admin / HR only)
   */
  static async getAuditLogs(req: CustomRequest, res: Response): Promise<void> {
    try {
      const organizationId = resolveOrgId(req)
      const userRole = req.userRole || req.user?.role

      if (!organizationId) {
        res.status(400).json({ success: false, error: 'Organization ID is required' })
        return
      }

      if (!isPortalAdmin(userRole)) {
        res.status(403).json({ success: false, error: 'Permission denied.' })
        return
      }

      // Query portal_settings_audit directly (canonical table in 20261115_portal_settings.sql)
      const { data, error } = await supabase
        .from('portal_settings_audit')
        .select(`
          id,
          setting_key,
          old_value,
          new_value,
          changed_at,
          changed_by,
          users:changed_by (name, email)
        `)
        .eq('organization_id', organizationId)
        .order('changed_at', { ascending: false })
        .limit(100)

      if (error) {
        console.error('[PortalSettingsController.getAuditLogs] Query error:', error)
        res.status(500).json({ success: false, error: `Failed to fetch audit logs: ${error.message}` })
        return
      }

      const logs = (data || []).map((item: Record<string, unknown>) => {
        const userObj = item.users as { name?: string; email?: string } | null
        return {
          id: item.id,
          key: item.setting_key,
          previous_value: item.old_value,
          new_value: item.new_value,
          created_at: item.changed_at,
          changed_by: item.changed_by,
          changed_by_name: userObj?.name || 'Administrator',
        }
      })

      res.json({ success: true, data: logs })
    } catch (error) {
      console.error('[PortalSettingsController.getAuditLogs] Error:', error)
      res.status(500).json({ success: false, error: 'Failed to fetch audit logs' })
    }
  }

  /**
   * List organization policies stored in hrms_documents (document_type = 'policy')
   * joined with policy_acknowledgements (zero new tables!).
   */
  static async getPolicies(req: CustomRequest, res: Response): Promise<void> {
    try {
      const organizationId = resolveOrgId(req)
      const userId = req.userId
      const userRole = req.userRole || req.user?.role

      if (!organizationId || !userId) {
        res.status(400).json({ success: false, error: 'Organization ID and user are required' })
        return
      }

      // Fetch policy docs owned by the org user or uploaded by org admins/HR in this org
      const { data: orgMembers } = await supabase
        .from('users')
        .select('id')
        .or(`id.eq.${organizationId},organization_id.eq.${organizationId}`)

      const memberIds = (orgMembers || []).map((u: { id: string }) => u.id)
      if (!memberIds.includes(organizationId)) memberIds.push(organizationId)

      const { data: docs, error: docsError } = await supabase
        .from('hrms_documents')
        .select('id, title, file_path, file_name, file_size, mime_type, metadata, created_at, updated_at, uploaded_by')
        .eq('document_type', 'policy')
        .in('user_id', memberIds)
        .order('created_at', { ascending: false })

      if (docsError) {
        console.error('[PortalSettingsController.getPolicies] Error:', docsError)
        res.status(500).json({ success: false, error: 'Failed to fetch policies' })
        return
      }

      const policyRows = docs || []
      const policyIds = policyRows.map((d: { id: string }) => d.id)

      const myAckMap = new Map<string, string>()
      const ackCountMap = new Map<string, number>()

      if (policyIds.length > 0) {
        const { data: acks } = await supabase
          .from('policy_acknowledgements')
          .select('policy_id, user_id, acknowledged_at')
          .eq('organization_id', organizationId)
          .in('policy_id', policyIds)

        for (const ack of acks || []) {
          ackCountMap.set(ack.policy_id, (ackCountMap.get(ack.policy_id) || 0) + 1)
          if (ack.user_id === userId) {
            myAckMap.set(ack.policy_id, ack.acknowledged_at)
          }
        }
      }

      const policies = policyRows.map((doc: Record<string, unknown>) => {
        const meta = (doc.metadata || {}) as Record<string, unknown>
        const id = String(doc.id)
        const acknowledgedAt = myAckMap.get(id) || null
        const mandatory = Boolean(meta.mandatory ?? meta.is_mandatory ?? false)
        return {
          id,
          title: String(doc.title || 'Untitled Policy'),
          summary: String(meta.summary || meta.description || ''),
          category: String(meta.category || 'General'),
          version: String(meta.version || '1.0'),
          effective_date: String(meta.effective_date || String(doc.created_at || '').slice(0, 10)),
          file_url: String(doc.file_path || ''),
          file_name: String(doc.file_name || ''),
          file_size: Number(doc.file_size || 0),
          mandatory,
          is_mandatory: mandatory,
          acknowledged: Boolean(acknowledgedAt),
          acknowledged_at: acknowledgedAt,
          acknowledgement_count: isPortalAdmin(userRole) ? (ackCountMap.get(id) || 0) : undefined,
          created_at: doc.created_at,
        }
      })

      res.json({ success: true, data: policies })
    } catch (error) {
      console.error('[PortalSettingsController.getPolicies] Error:', error)
      res.status(500).json({ success: false, error: 'Failed to fetch policies' })
    }
  }

  /**
   * Publish a company policy into hrms_documents (admin / HR only)
   */
  static async createPolicy(req: CustomRequest, res: Response): Promise<void> {
    try {
      const organizationId = resolveOrgId(req)
      const userId = req.userId
      const userRole = req.userRole || req.user?.role

      if (!organizationId || !userId) {
        res.status(400).json({ success: false, error: 'Organization ID is required' })
        return
      }
      if (!isPortalAdmin(userRole)) {
        res.status(403).json({ success: false, error: 'Only admins and HR can publish policies.' })
        return
      }

      const {
        title,
        category = 'General',
        summary = '',
        version = '1.0',
        effective_date,
        document_url,
        file_name,
        file_size = 0,
        mime_type = 'application/pdf',
        requires_acknowledgement = true,
      } = req.body || {}

      if (!title || typeof title !== 'string' || !title.trim()) {
        res.status(400).json({ success: false, error: 'Policy title is required' })
        return
      }

      const metadata = {
        category: String(category).trim(),
        summary: String(summary).trim(),
        version: String(version).trim(),
        effective_date: effective_date || new Date().toISOString().slice(0, 10),
        mandatory: Boolean(requires_acknowledgement),
        is_mandatory: Boolean(requires_acknowledgement),
        organization_id: organizationId,
        is_org_policy: true,
      }

      const { data, error } = await supabase
        .from('hrms_documents')
        .insert({
          user_id: organizationId,
          document_type: 'policy',
          title: title.trim(),
          file_path: document_url || null,
          file_name: file_name || `${title.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`,
          file_size: Number(file_size) || 0,
          mime_type: String(mime_type || 'application/pdf'),
          uploaded_by: userId,
          is_confidential: false,
          metadata,
          updated_at: new Date().toISOString(),
        })
        .select()
        .single()

      if (error) {
        console.error('[PortalSettingsController.createPolicy] Insert failed:', error)
        res.status(500).json({ success: false, error: `Failed to publish policy: ${error.message}` })
        return
      }

      res.status(201).json({
        success: true,
        data: {
          id: data.id,
          title: data.title,
          summary: metadata.summary,
          category: metadata.category,
          version: metadata.version,
          effective_date: metadata.effective_date,
          file_url: data.file_path || '',
          file_name: data.file_name,
          mandatory: metadata.mandatory,
          is_mandatory: metadata.mandatory,
          acknowledged: false,
          acknowledged_at: null,
          acknowledgement_count: 0,
          created_at: data.created_at,
        },
      })
    } catch (error) {
      console.error('[PortalSettingsController.createPolicy] Error:', error)
      res.status(500).json({ success: false, error: 'Failed to publish policy' })
    }
  }

  /**
   * Acknowledge a policy into policy_acknowledgements
   */
  static async acknowledgePolicy(req: CustomRequest, res: Response): Promise<void> {
    try {
      const organizationId = resolveOrgId(req)
      const userId = req.userId
      const { id } = req.params

      if (!organizationId || !userId || !id) {
        res.status(400).json({ success: false, error: 'Policy ID, user, and organization are required' })
        return
      }

      // Verify policy exists
      const { data: policyDoc, error: findErr } = await supabase
        .from('hrms_documents')
        .select('id, title, file_path, metadata')
        .eq('id', id)
        .eq('document_type', 'policy')
        .maybeSingle()

      if (findErr || !policyDoc) {
        res.status(404).json({ success: false, error: 'Policy document not found' })
        return
      }

      const checksum = crypto
        .createHash('sha256')
        .update(`${policyDoc.id}:${policyDoc.title}:${JSON.stringify(policyDoc.metadata || {})}`)
        .digest('hex')

      const nowIso = new Date().toISOString()
      const { error } = await supabase
        .from('policy_acknowledgements')
        .upsert(
          {
            organization_id: organizationId,
            policy_id: id,
            user_id: userId,
            acknowledged_at: nowIso,
            metadata: {
              ip_address: getClientIp(req),
              user_agent: String(req.headers['user-agent'] || '').slice(0, 300),
              policy_sha256: checksum,
              version: (policyDoc.metadata as Record<string, unknown> | null)?.version || '1.0',
            },
          },
          { onConflict: 'policy_id,user_id' }
        )

      if (error) {
        console.error('[PortalSettingsController.acknowledgePolicy] Upsert failed:', error)
        res.status(500).json({ success: false, error: `Failed to acknowledge policy: ${error.message}` })
        return
      }

      res.json({ success: true, data: { policy_id: id, acknowledged_at: nowIso } })
    } catch (error) {
      console.error('[PortalSettingsController.acknowledgePolicy] Error:', error)
      res.status(500).json({ success: false, error: 'Failed to acknowledge policy' })
    }
  }

  /**
   * Delete a company policy from hrms_documents (admin / HR only)
   */
  static async deletePolicy(req: CustomRequest, res: Response): Promise<void> {
    try {
      const organizationId = resolveOrgId(req)
      const userRole = req.userRole || req.user?.role
      const { id } = req.params

      if (!organizationId || !id) {
        res.status(400).json({ success: false, error: 'Policy ID and organization are required' })
        return
      }
      if (!isPortalAdmin(userRole)) {
        res.status(403).json({ success: false, error: 'Only admins and HR can delete policies.' })
        return
      }

      const { data: doc, error: fetchErr } = await supabase
        .from('hrms_documents')
        .select('id, user_id, metadata')
        .eq('id', id)
        .eq('document_type', 'policy')
        .maybeSingle()

      if (fetchErr || !doc) {
        res.status(404).json({ success: false, error: 'Policy not found' })
        return
      }

      const metaOrg = (doc.metadata as Record<string, unknown> | null)?.organization_id
      if (doc.user_id !== organizationId && metaOrg !== organizationId && userRole !== 'administrator') {
        res.status(403).json({ success: false, error: 'Cannot delete policy outside your organization' })
        return
      }

      const { error } = await supabase.from('hrms_documents').delete().eq('id', id)
      if (error) throw error

      res.json({ success: true, message: 'Policy deleted successfully' })
    } catch (error) {
      console.error('[PortalSettingsController.deletePolicy] Error:', error)
      res.status(500).json({ success: false, error: 'Failed to delete policy' })
    }
  }
}

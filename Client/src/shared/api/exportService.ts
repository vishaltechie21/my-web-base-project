import * as XLSX from 'xlsx'
import { API_BASE_URL, getAuthHeaders } from '@core/http/api'
import { DEFAULT_STAGES, stageLabel } from '@shared/utils/dealStages'
import { dealStageApi } from './dealStageApi'

type LeadRow = {
  id?: string | number | null
  full_name?: string | null
  first_name?: string | null
  last_name?: string | null
  email?: string | null
  secondary_email?: string | null
  phone?: string | null
  mobile?: string | null
  company?: string | null
  title?: string | null
  industry?: string | null
  web_page?: string | null
  website?: string | null
  street?: string | null
  city?: string | null
  state?: string | null
  postal_code?: string | null
  country?: string | null
  lead_source?: string | null
  status?: string | null
  is_deal?: boolean | null
  deal_stage?: string | null
  deal_value?: number | string | null
  deal_start_date?: string | null
  deal_end_date?: string | null
  deal_loss_reason?: string | null
  priority?: string | null
  assigned_user?: { name?: string | null; email?: string | null } | null
  organization?: { name?: string | null } | null
  description?: string | null
  created_at?: string | null
  activity_time?: string | null
  date_of_birth?: string | null
  currency?: string | number | null
  email_opt_out?: boolean | null
  private?: boolean | null
  [key: string]: unknown
}

type ExcelRow = Record<string, string | number | null>

/**
 * Service for exporting leads and deals data to Excel
 */
export class ExportService {
  /**
   * Check if leads data exists for organization
   */
  static async hasLeadsData(organizationId: string): Promise<boolean> {
    try {
      const res = await fetch(`${API_BASE_URL}/api/leads/export/has-leads/${organizationId}`, {
        headers: getAuthHeaders()
      })
      const body = await res.json()
      return body.success && body.hasData
    } catch (error) {
      console.error('Error in hasLeadsData:', error)
      return false
    }
  }

  /**
   * Check if deals data exists for organization
   */
  static async hasDealsData(organizationId: string): Promise<boolean> {
    try {
      const res = await fetch(`${API_BASE_URL}/api/leads/export/has-deals/${organizationId}`, {
        headers: getAuthHeaders()
      })
      const body = await res.json()
      return body.success && body.hasData
    } catch (error) {
      console.error('Error in hasDealsData:', error)
      return false
    }
  }

  /**
   * Fetch all leads for organization
   */
  static async fetchLeads(organizationId: string): Promise<LeadRow[]> {
    try {
      const res = await fetch(`${API_BASE_URL}/api/leads/export/leads/${organizationId}`, {
        headers: getAuthHeaders()
      })
      const body = await res.json()
      if (!res.ok || !body.success) throw new Error(body.error || 'Failed to fetch leads')
      return body.data || []
    } catch (error) {
      console.error('Error fetching leads:', error)
      throw error
    }
  }

  /**
   * Fetch all deals for organization
   */
  static async fetchDeals(organizationId: string): Promise<LeadRow[]> {
    try {
      const [res, stages] = await Promise.all([
        fetch(`${API_BASE_URL}/api/leads/export/deals/${organizationId}`, { headers: getAuthHeaders() }),
        dealStageApi.get(organizationId).then((settings) => settings.stages, () => DEFAULT_STAGES)
      ])
      const body = await res.json()
      if (!res.ok || !body.success) throw new Error(body.error || 'Failed to fetch deals')
      // The file shows the stages as the company calls them.
      return ((body.data ?? []) as LeadRow[]).map((row) => ({ ...row, deal_stage: row.deal_stage && stageLabel(row.deal_stage, stages) }))
    } catch (error) {
      console.error('Error fetching deals:', error)
      throw error
    }
  }

  /**
   * Convert lead/deal row to human-readable Excel format
   */
  private static formatRowForExcel(row: LeadRow, isDealExport: boolean = false): ExcelRow {
    const formattedRow: ExcelRow = {
      'Lead ID': row.id ?? null,
      'Full Name': row.full_name || `${row.first_name || ''} ${row.last_name || ''}`.trim() || null,
      'First Name': row.first_name || null,
      'Last Name': row.last_name || null,
      'Email': row.email || null,
      'Secondary Email': row.secondary_email || null,
      'Phone': row.phone || null,
      'Mobile': row.mobile || null,
      'Company': row.company || null,
      'Title': row.title || null,
      'Industry': row.industry || null,
      'Website': row.web_page || row.website || null,
      'Street': row.street || null,
      'City': row.city || null,
      'State': row.state || null,
      'Postal Code': row.postal_code || null,
      'Country': row.country || null,
      'Lead Source': row.lead_source || null,
      'Status': row.status || null
    }

    // For deals, add Deal Stage right after Status
    if (row.is_deal || isDealExport) {
      formattedRow['Deal Stage'] = row.deal_stage || null
      formattedRow['Deal Value'] = row.deal_value || null
      formattedRow['Deal Start Date'] = row.deal_start_date ? new Date(row.deal_start_date).toLocaleString() : null
      formattedRow['Deal End Date'] = row.deal_end_date ? new Date(row.deal_end_date).toLocaleString() : null
      formattedRow['Deal Loss Reason'] = row.deal_loss_reason || null
    }

    // Add remaining common fields
    formattedRow['Priority'] = row.priority || null
    formattedRow['Assigned To'] = row.assigned_user?.name || row.assigned_user?.email || null
    formattedRow['Organization'] = row.organization?.name || null
    formattedRow['Description'] = row.description || null
    formattedRow['Created Date'] = row.created_at ? new Date(row.created_at).toLocaleString() : null
    formattedRow['Activity Time'] = row.activity_time ? new Date(row.activity_time).toLocaleString() : null
    formattedRow['Date of Birth'] = row.date_of_birth || null
    formattedRow['Currency'] = row.currency ?? null
    formattedRow['Email Opt Out'] = row.email_opt_out ? 'Yes' : 'No'
    formattedRow['Private'] = row.private ? 'Yes' : 'No'

    return formattedRow
  }

  /**
   * Export leads to Excel
   */
  static async exportLeads(organizationId: string): Promise<void> {
    try {
      const leads = await this.fetchLeads(organizationId)
      
      if (leads.length === 0) {
        throw new Error('No leads data available to export')
      }

      // Convert to Excel format
      const excelData = leads.map(row => this.formatRowForExcel(row, false))

      // Create workbook and worksheet
      const workbook = XLSX.utils.book_new()
      const worksheet = XLSX.utils.json_to_sheet(excelData)

      // Set column widths for better readability
      const columnWidths = Object.keys(excelData[0] || {}).map(() => ({ wch: 20 }))
      worksheet['!cols'] = columnWidths

      // Add worksheet to workbook
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Leads')

      // Generate Excel file and trigger download
      const excelBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' })
      const blob = new Blob([excelBuffer], { 
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' 
      })
      
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `leads_export_${new Date().toISOString().split('T')[0]}.xlsx`
      link.click()
      window.URL.revokeObjectURL(url)
    } catch (error) {
      console.error('Error exporting leads:', error)
      throw error
    }
  }

  /**
   * Export deals to Excel
   */
  static async exportDeals(organizationId: string): Promise<void> {
    try {
      const deals = await this.fetchDeals(organizationId)
      
      if (deals.length === 0) {
        throw new Error('No deals data available to export')
      }

      // Convert to Excel format
      const excelData = deals.map(row => this.formatRowForExcel(row, true))

      // Create workbook and worksheet
      const workbook = XLSX.utils.book_new()
      const worksheet = XLSX.utils.json_to_sheet(excelData)

      // Set column widths for better readability
      const columnWidths = Object.keys(excelData[0] || {}).map(() => ({ wch: 20 }))
      worksheet['!cols'] = columnWidths

      // Add worksheet to workbook
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Deals')

      // Generate Excel file and trigger download
      const excelBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' })
      const blob = new Blob([excelBuffer], { 
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' 
      })
      
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `deals_export_${new Date().toISOString().split('T')[0]}.xlsx`
      link.click()
      window.URL.revokeObjectURL(url)
    } catch (error) {
      console.error('Error exporting deals:', error)
      throw error
    }
  }

  /**
   * Export both leads and deals to Excel (separate sheets)
   */
  static async exportLeadsAndDeals(organizationId: string): Promise<void> {
    try {
      const [leads, deals] = await Promise.all([
        this.fetchLeads(organizationId),
        this.fetchDeals(organizationId)
      ])

      if (leads.length === 0 && deals.length === 0) {
        throw new Error('No data available to export')
      }

      const workbook = XLSX.utils.book_new()

      // Add Leads sheet
      if (leads.length > 0) {
        const leadsData = leads.map(row => this.formatRowForExcel(row, false))
        const leadsWorksheet = XLSX.utils.json_to_sheet(leadsData)
        const columnWidths = Object.keys(leadsData[0] || {}).map(() => ({ wch: 20 }))
        leadsWorksheet['!cols'] = columnWidths
        XLSX.utils.book_append_sheet(workbook, leadsWorksheet, 'Leads')
      }

      // Add Deals sheet
      if (deals.length > 0) {
        const dealsData = deals.map(row => this.formatRowForExcel(row, true))
        const dealsWorksheet = XLSX.utils.json_to_sheet(dealsData)
        const columnWidths = Object.keys(dealsData[0] || {}).map(() => ({ wch: 20 }))
        dealsWorksheet['!cols'] = columnWidths
        XLSX.utils.book_append_sheet(workbook, dealsWorksheet, 'Deals')
      }

      // Generate Excel file and trigger download
      const excelBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' })
      const blob = new Blob([excelBuffer], { 
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' 
      })
      
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `leads_and_deals_export_${new Date().toISOString().split('T')[0]}.xlsx`
      link.click()
      window.URL.revokeObjectURL(url)
    } catch (error) {
      console.error('Error exporting leads and deals:', error)
      throw error
    }
  }
}



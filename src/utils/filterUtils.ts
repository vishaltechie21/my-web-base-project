/**
 * Filter Utility Functions
 * Core logic for applying filters, building queries, and managing filter state
 */

import { supabase } from '../../supabase/lib/supabase'
import type { FilterCondition, FilterGroup, FilterResult, FilterValidationError } from '../types/filter'
import type { Database } from '../../supabase/types/database.types'
import * as XLSX from 'xlsx'

type LeadRow = Database['public']['Tables']['leads']['Row'] & {
  organization?: { name: string; email: string } | null;
  assigned_user?: { name: string; email: string } | null;
}

export class FilterUtils {
  /**
   * Apply advanced filters to lead data
   */
  static applyFilters(rows: LeadRow[], filterGroup: FilterGroup): LeadRow[] {
    if (!filterGroup.conditions.length) return rows

    return rows.filter(row => {
      return this.evaluateFilterGroup(row, filterGroup)
    })
  }

  /**
   * Evaluate a filter group against a lead row
   */
  private static evaluateFilterGroup(row: LeadRow, filterGroup: FilterGroup): boolean {
    const results = filterGroup.conditions.map(condition => 
      this.evaluateCondition(row, condition)
    )

    if (filterGroup.logic === 'AND') {
      return results.every(result => result)
    } else if (filterGroup.logic === 'OR') {
      return results.some(result => result)
    }

    return true
  }

  /**
   * Evaluate a single filter condition against a lead row
   */
  private static evaluateCondition(row: LeadRow, condition: FilterCondition): boolean {
    const fieldValue = this.getFieldValue(row, condition.field)
    const result = this.compareValues(fieldValue, condition.operator, condition.value)

    if (condition.logic === 'NOT' || condition.logic === 'AND NOT') {
      return !result
    }

    return result
  }

  /**
   * Get field value from lead row
   */
  private static getFieldValue(row: LeadRow, field: string): unknown {
    return (row as Record<string, unknown>)[field]
  }

  /**
   * Compare field value with operator and target value
   */
  private static compareValues(fieldValue: unknown, operator: string, targetValue: string | string[] | number | boolean | null): boolean {
    // Handle null/undefined values
    if (fieldValue === null || fieldValue === undefined) {
      return operator === 'is empty' || operator === 'is not empty'
    }

    // Handle empty string values
    if (fieldValue === '') {
      return operator === 'is empty' || operator === 'is not empty'
    }

    switch (operator) {
      case 'is':
        return fieldValue === targetValue
      case 'isn\'t':
        return fieldValue !== targetValue
      case 'contains':
        return String(fieldValue).toLowerCase().includes(String(targetValue).toLowerCase())
      case 'doesn\'t contain':
        return !String(fieldValue).toLowerCase().includes(String(targetValue).toLowerCase())
      case 'starts with':
        return String(fieldValue).toLowerCase().startsWith(String(targetValue).toLowerCase())
      case 'ends with':
        return String(fieldValue).toLowerCase().endsWith(String(targetValue).toLowerCase())
      case 'is empty':
        return !fieldValue || fieldValue === ''
      case 'is not empty':
        return !!fieldValue && fieldValue !== ''
      case 'is greater than':
        return Number(fieldValue) > Number(targetValue)
      case 'is less than':
        return Number(fieldValue) < Number(targetValue)
      case 'is greater than or equal to':
        return Number(fieldValue) >= Number(targetValue)
      case 'is less than or equal to':
        return Number(fieldValue) <= Number(targetValue)
      case 'is any of':
        return Array.isArray(targetValue) && targetValue.includes(String(fieldValue))
      case 'is none of':
        return Array.isArray(targetValue) && !targetValue.includes(String(fieldValue))
      case 'is me':
        return fieldValue === 'me' // This will be handled by the calling component
      case 'is not me':
        return fieldValue !== 'me' // This will be handled by the calling component
      case 'is before':
        return new Date(String(fieldValue)) < new Date(String(targetValue))
      case 'is after':
        return new Date(String(fieldValue)) > new Date(String(targetValue))
      case 'is between':
        if (Array.isArray(targetValue) && targetValue.length === 2) {
          const [start, end] = targetValue
          return new Date(String(fieldValue)) >= new Date(String(start)) && new Date(String(fieldValue)) <= new Date(String(end))
        }
        return false
      case 'is today':
        return this.isSameDay(new Date(String(fieldValue)), new Date())
      case 'is yesterday':
        const yesterday = new Date()
        yesterday.setDate(yesterday.getDate() - 1)
        return this.isSameDay(new Date(String(fieldValue)), yesterday)
      case 'is this week':
        return this.isThisWeek(new Date(String(fieldValue)))
      case 'is last week':
        return this.isLastWeek(new Date(String(fieldValue)))
      case 'is this month':
        return this.isThisMonth(new Date(String(fieldValue)))
      case 'is last month':
        return this.isLastMonth(new Date(String(fieldValue)))
      case 'is this year':
        return this.isThisYear(new Date(String(fieldValue)))
      case 'is last year':
        return this.isLastYear(new Date(String(fieldValue)))
      default:
        return false
    }
  }

  /**
   * Date comparison helper functions with proper timezone handling
   */
  private static isSameDay(date1: Date, date2: Date): boolean {
    // Convert both dates to YYYY-MM-DD format in user's timezone for accurate comparison
    const date1Str = this.getDateStringInUserTimezone(date1)
    const date2Str = this.getDateStringInUserTimezone(date2)
    return date1Str === date2Str
  }

  private static isThisWeek(date: Date): boolean {
    const now = new Date()
    const userTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone
    
    // Get start of current week in user's timezone
    const startOfWeek = this.getStartOfWeekInTimezone(now, userTimezone)
    const endOfWeek = this.getEndOfWeekInTimezone(now, userTimezone)
    
    // Convert the date to user's timezone for comparison
    const dateInUserTz = this.convertToUserTimezone(date, userTimezone)
    
    return dateInUserTz >= startOfWeek && dateInUserTz <= endOfWeek
  }

  private static isLastWeek(date: Date): boolean {
    const now = new Date()
    const userTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone
    
    // Get last week boundaries in user's timezone
    const lastWeekStart = this.getStartOfWeekInTimezone(now, userTimezone)
    lastWeekStart.setDate(lastWeekStart.getDate() - 7)
    
    const lastWeekEnd = this.getEndOfWeekInTimezone(now, userTimezone)
    lastWeekEnd.setDate(lastWeekEnd.getDate() - 7)
    
    // Convert the date to user's timezone for comparison
    const dateInUserTz = this.convertToUserTimezone(date, userTimezone)
    
    return dateInUserTz >= lastWeekStart && dateInUserTz <= lastWeekEnd
  }

  private static isThisMonth(date: Date): boolean {
    const now = new Date()
    const userTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone
    
    // Get current month boundaries in user's timezone
    const nowInUserTz = this.convertToUserTimezone(now, userTimezone)
    const dateInUserTz = this.convertToUserTimezone(date, userTimezone)
    
    return dateInUserTz.getMonth() === nowInUserTz.getMonth() && 
           dateInUserTz.getFullYear() === nowInUserTz.getFullYear()
  }

  private static isLastMonth(date: Date): boolean {
    const now = new Date()
    const userTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone
    
    // Get last month boundaries in user's timezone
    const nowInUserTz = this.convertToUserTimezone(now, userTimezone)
    const lastMonth = new Date(nowInUserTz.getFullYear(), nowInUserTz.getMonth() - 1)
    const dateInUserTz = this.convertToUserTimezone(date, userTimezone)
    
    return dateInUserTz.getMonth() === lastMonth.getMonth() && 
           dateInUserTz.getFullYear() === lastMonth.getFullYear()
  }

  private static isThisYear(date: Date): boolean {
    const now = new Date()
    const userTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone
    
    // Compare years in user's timezone
    const nowInUserTz = this.convertToUserTimezone(now, userTimezone)
    const dateInUserTz = this.convertToUserTimezone(date, userTimezone)
    
    return dateInUserTz.getFullYear() === nowInUserTz.getFullYear()
  }

  private static isLastYear(date: Date): boolean {
    const now = new Date()
    const userTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone
    
    // Compare years in user's timezone
    const nowInUserTz = this.convertToUserTimezone(now, userTimezone)
    const dateInUserTz = this.convertToUserTimezone(date, userTimezone)
    
    return dateInUserTz.getFullYear() === nowInUserTz.getFullYear() - 1
  }

  /**
   * Helper function to get date string in user's timezone
   */
  private static getDateStringInUserTimezone(date: Date): string {
    const userTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone
    return new Intl.DateTimeFormat('en-CA', { 
      timeZone: userTimezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(date)
  }

  /**
   * Helper function to convert date to user's timezone
   */
  private static convertToUserTimezone(date: Date, timezone: string): Date {
    // Create a new date object that represents the same moment in time
    // but displays the local time in the specified timezone
    const utcTime = date.getTime() + (date.getTimezoneOffset() * 60000)
    const targetTime = new Date(utcTime + (this.getTimezoneOffset(timezone) * 60000))
    return targetTime
  }

  /**
   * Helper function to get start of week in specific timezone
   */
  private static getStartOfWeekInTimezone(date: Date, timezone: string): Date {
    const dateInTz = this.convertToUserTimezone(date, timezone)
    const dayOfWeek = dateInTz.getDay()
    const startOfWeek = new Date(dateInTz)
    startOfWeek.setDate(dateInTz.getDate() - dayOfWeek)
    startOfWeek.setHours(0, 0, 0, 0)
    return startOfWeek
  }

  /**
   * Helper function to get end of week in specific timezone
   */
  private static getEndOfWeekInTimezone(date: Date, timezone: string): Date {
    const dateInTz = this.convertToUserTimezone(date, timezone)
    const dayOfWeek = dateInTz.getDay()
    const endOfWeek = new Date(dateInTz)
    endOfWeek.setDate(dateInTz.getDate() + (6 - dayOfWeek))
    endOfWeek.setHours(23, 59, 59, 999)
    return endOfWeek
  }

  /**
   * Helper function to get timezone offset in minutes
   */
  private static getTimezoneOffset(timezone: string): number {
    const now = new Date()
    const utc = new Date(now.getTime() + (now.getTimezoneOffset() * 60000))
    const targetTime = new Date(utc.toLocaleString('en-US', { timeZone: timezone }))
    return (targetTime.getTime() - utc.getTime()) / 60000
  }

  /**
   * Validate filter conditions
   */
  static validateFilters(filterGroup: FilterGroup): FilterValidationError[] {
    const errors: FilterValidationError[] = []

    filterGroup.conditions.forEach((condition, index) => {
      // Check if field is valid
      if (!condition.field) {
        errors.push({
          field: `condition_${index}`,
          message: 'Field is required',
          type: 'error'
        })
      }

      // Check if operator is valid
      if (!condition.operator) {
        errors.push({
          field: `condition_${index}`,
          message: 'Operator is required',
          type: 'error'
        })
      }

      // Check if value is provided for non-empty operators
      if (!['is empty', 'is not empty'].includes(condition.operator) && !condition.value) {
        errors.push({
          field: `condition_${index}`,
          message: 'Value is required',
          type: 'error'
        })
      }
    })

    return errors
  }

  /**
   * Generate filter chips for display
   */
  static generateFilterChips(filterGroup: FilterGroup): Array<{ id: string; label: string; value: string; removable: boolean }> {
    return filterGroup.conditions.map(condition => ({
      id: condition.id,
      label: `${condition.field}: ${condition.operator}`,
      value: Array.isArray(condition.value) ? condition.value.join(', ') : String(condition.value),
      removable: true
    }))
  }

  /**
   * Export filtered data
   */
  static async exportFilteredData(
    rows: LeadRow[], 
    filterGroup: FilterGroup, 
    format: 'csv' | 'excel' | 'json' = 'csv'
  ): Promise<void> {
    const filteredRows = this.applyFilters(rows, filterGroup)
    
    if (format === 'csv') {
      this.exportToCSV(filteredRows)
    } else if (format === 'json') {
      this.exportToJSON(filteredRows)
    } else if (format === 'excel') {
      this.exportToExcel(filteredRows)
    }
  }

  /**
   * Export to CSV
   */
  private static exportToCSV(rows: LeadRow[]): void {
    if (rows.length === 0) return

    // Define user-friendly headers and their corresponding database fields
    const headerMapping = [
      { csvHeader: 'ID', dbField: 'id' },
      { csvHeader: 'Full Name', dbField: 'full_name' },
      { csvHeader: 'First Name', dbField: 'first_name' },
      { csvHeader: 'Last Name', dbField: 'last_name' },
      { csvHeader: 'Email', dbField: 'email' },
      { csvHeader: 'Phone', dbField: 'phone' },
      { csvHeader: 'Mobile', dbField: 'mobile' },
      { csvHeader: 'Company', dbField: 'company' },
      { csvHeader: 'Job Title', dbField: 'title' },
      { csvHeader: 'Industry', dbField: 'industry' },
      { csvHeader: 'Website', dbField: 'website' },
      { csvHeader: 'City', dbField: 'city' },
      { csvHeader: 'State', dbField: 'state' },
      { csvHeader: 'Country', dbField: 'country' },
      { csvHeader: 'Postal Code', dbField: 'postal_code' },
      { csvHeader: 'Status', dbField: 'status' },
      { csvHeader: 'Priority', dbField: 'priority' },
      { csvHeader: 'Lead Source', dbField: 'lead_source' },
      { csvHeader: 'Organization Name', dbField: 'organization_name' },
      { csvHeader: 'Organization Email', dbField: 'organization_email' },
      { csvHeader: 'Assigned To', dbField: 'assigned_to_name' },
      { csvHeader: 'Assigned Email', dbField: 'assigned_email' },
      { csvHeader: 'Created Date', dbField: 'created_at' },
      { csvHeader: 'Updated Date', dbField: 'updated_at' },
      { csvHeader: 'Last Activity', dbField: 'activity_time' },
      { csvHeader: 'Ad Platform', dbField: 'ad_platform' },
      { csvHeader: 'Campaign ID', dbField: 'ad_campaign_id' },
      { csvHeader: 'Ad Network', dbField: 'ad_network' },
      { csvHeader: 'Device', dbField: 'ad_device' },
      { csvHeader: 'Project Interested', dbField: 'project_interested' },
      { csvHeader: 'Sub Source', dbField: 'subsource' },
      { csvHeader: 'Location', dbField: 'location' },
      { csvHeader: 'Area in Yards', dbField: 'area_in_yards' }
    ]

    // Extract headers for CSV
    const headers = headerMapping.map(mapping => mapping.csvHeader)

    // Process data rows
    const processedRows = rows.map(row => {
      const processedRow: Record<string, string> = {}
      
      headerMapping.forEach(mapping => {
        const { csvHeader, dbField } = mapping
        let value: string = ''

        // Handle nested objects
        if (dbField === 'organization_name' || dbField === 'organization_email') {
          const orgData = row.organization
          if (orgData) {
            value = dbField === 'organization_name' ? orgData.name || '' : orgData.email || ''
          }
        } else if (dbField === 'assigned_to_name' || dbField === 'assigned_email') {
          const assignedData = row.assigned_user
          if (assignedData) {
            value = dbField === 'assigned_to_name' ? assignedData.name || '' : assignedData.email || ''
          }
        } else {
          // Handle regular fields
          const rawValue = (row as Record<string, unknown>)[dbField]
          
          if (rawValue === null || rawValue === undefined) {
            value = ''
          } else if (dbField.includes('_at') || dbField.includes('date') || dbField.includes('time')) {
            // Format dates
            value = rawValue ? new Date(String(rawValue)).toLocaleString() : ''
          } else if (dbField === 'phone' || dbField === 'mobile') {
            // Fix phone number formatting (handle scientific notation)
            if (typeof rawValue === 'number') {
              // Convert to string and ensure it's not in scientific notation
              value = rawValue.toFixed(0)
            } else if (typeof rawValue === 'string') {
              // Handle string that might be in scientific notation
              const numValue = parseFloat(rawValue)
              if (!isNaN(numValue) && rawValue.includes('E')) {
                // Convert scientific notation back to full number
                value = numValue.toFixed(0)
              } else {
                value = rawValue
              }
            } else {
              value = String(rawValue)
            }
            
            // For CSV export, prefix with ' to force Excel to treat as text
            // This prevents Excel from converting back to scientific notation
            if (value && value !== '') {
              value = `'${value}`
            }
          } else if (typeof rawValue === 'object' && rawValue !== null) {
            // Handle other objects
            value = JSON.stringify(rawValue)
          } else if (Array.isArray(rawValue)) {
            // Handle arrays
            value = rawValue.join(', ')
          } else {
            // Handle regular values
            value = String(rawValue)
          }
        }

        processedRow[csvHeader] = value
      })

      return processedRow
    })

    // Create CSV content
    const csvContent = [
      headers.join(','),
      ...processedRows.map(row => 
        headers.map(header => {
          const value = row[header] || ''
          // Escape quotes and wrap in quotes
          const escapedValue = value.toString().replace(/"/g, '""')
          return `"${escapedValue}"`
        }).join(',')
      )
    ].join('\n')

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `leads_${new Date().toISOString().split('T')[0]}.csv`
    link.click()
    window.URL.revokeObjectURL(url)
  }

  /**
   * Export to JSON
   */
  private static exportToJSON(rows: LeadRow[]): void {
    const jsonContent = JSON.stringify(rows, null, 2)
    const blob = new Blob([jsonContent], { type: 'application/json' })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `leads_${new Date().toISOString().split('T')[0]}.json`
    link.click()
    window.URL.revokeObjectURL(url)
  }

  /**
   * Export to Excel
   */
  private static exportToExcel(rows: LeadRow[]): void {
    if (rows.length === 0) return

    // Prepare data for Excel export
    const excelData = rows.map(row => {
      const processedRow: Record<string, string | number> = {}
      
      // Map database fields to user-friendly column names
      Object.keys(row).forEach(key => {
        const value = (row as Record<string, unknown>)[key]
        
        // Handle null/undefined values
        if (value === null || value === undefined) {
          processedRow[key] = ''
        }
        // Handle date fields
        else if (key.includes('_at') || key.includes('date') || key.includes('time')) {
          processedRow[key] = value ? new Date(String(value)).toLocaleString() : ''
        }
        // Handle nested objects (organization, assigned_user)
        else if (typeof value === 'object' && value !== null) {
          if (key === 'organization' && 'name' in value && typeof value.name === 'string') {
            processedRow['Organization Name'] = value.name
            processedRow['Organization Email'] = ('email' in value && typeof value.email === 'string') ? value.email : ''
          } else if (key === 'assigned_user' && 'name' in value && typeof value.name === 'string') {
            processedRow['Assigned To'] = value.name
            processedRow['Assigned Email'] = ('email' in value && typeof value.email === 'string') ? value.email : ''
          } else {
            processedRow[key] = JSON.stringify(value)
          }
        }
        // Handle arrays
        else if (Array.isArray(value)) {
          processedRow[key] = value.join(', ')
        }
        // Handle phone numbers (prevent scientific notation in Excel)
        else if (key === 'phone' || key === 'mobile') {
          if (typeof value === 'number') {
            // Convert to string and ensure it's not in scientific notation
            processedRow[key] = value.toFixed(0)
          } else if (typeof value === 'string') {
            // Handle string that might be in scientific notation
            const numValue = parseFloat(value)
            if (!isNaN(numValue) && value.includes('E')) {
              // Convert scientific notation back to full number
              processedRow[key] = numValue.toFixed(0)
            } else {
              processedRow[key] = value
            }
          } else {
            processedRow[key] = String(value)
          }
        }
        // Handle regular values
        else {
          processedRow[key] = value as string | number
        }
      })
      
      return processedRow
    })

    // Create workbook and worksheet
    const workbook = XLSX.utils.book_new()
    const worksheet = XLSX.utils.json_to_sheet(excelData)

    // Set column widths for better readability
    const columnWidths = [
      { wch: 15 }, // id
      { wch: 20 }, // full_name
      { wch: 15 }, // first_name
      { wch: 15 }, // last_name
      { wch: 25 }, // email
      { wch: 15 }, // phone
      { wch: 15 }, // mobile
      { wch: 20 }, // company
      { wch: 15 }, // title
      { wch: 15 }, // industry
      { wch: 20 }, // website
      { wch: 15 }, // city
      { wch: 15 }, // state
      { wch: 15 }, // country
      { wch: 12 }, // postal_code
      { wch: 15 }, // status
      { wch: 12 }, // priority
      { wch: 15 }, // lead_source
      { wch: 20 }, // Organization Name
      { wch: 20 }, // Assigned To
      { wch: 20 }, // created_at
      { wch: 20 }, // updated_at
    ]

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
    link.download = `leads_${new Date().toISOString().split('T')[0]}.xlsx`
    link.click()
    window.URL.revokeObjectURL(url)
  }

  /**
   * Generate filter URL for sharing
   */
  static generateFilterURL(filterGroup: FilterGroup): string {
    const params = new URLSearchParams()
    params.set('filters', JSON.stringify(filterGroup))
    return `${window.location.pathname}?${params.toString()}`
  }

  /**
   * Parse filter URL
   */
  static parseFilterURL(): FilterGroup | null {
    const params = new URLSearchParams(window.location.search)
    const filtersParam = params.get('filters')
    
    if (filtersParam) {
      try {
        return JSON.parse(filtersParam)
      } catch (error) {
        console.error('Failed to parse filter URL:', error)
        return null
      }
    }
    
    return null
  }

  /**
   * Save filters to session storage
   */
  static saveFiltersToSession(filterGroup: FilterGroup): void {
    sessionStorage.setItem('advancedFilters', JSON.stringify(filterGroup))
  }

  /**
   * Load filters from session storage
   */
  static loadFiltersFromSession(): FilterGroup | null {
    const saved = sessionStorage.getItem('advancedFilters')
    if (saved) {
      try {
        return JSON.parse(saved)
      } catch (error) {
        console.error('Failed to load filters from session:', error)
        return null
      }
    }
    return null
  }

  /**
   * Clear saved filters
   */
  static clearSavedFilters(): void {
    sessionStorage.removeItem('advancedFilters')
  }
}

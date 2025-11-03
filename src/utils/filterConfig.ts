/**
 * Filter Configuration
 * Defines all available filter fields and their properties based on user roles
 */

import type { FilterField, FilterPreset } from '../types/filter'
import type { FilterOptions } from '../services/filterOptionsService'

export const FILTER_FIELDS: Record<string, FilterField> = {
  // Basic Info
  full_name: {
    key: 'full_name',
    label: 'Lead Name',
    type: 'text',
    roles: ['administrator', 'organization', 'manager', 'agent']
  },
  first_name: {
    key: 'first_name',
    label: 'First Name',
    type: 'text',
    roles: ['administrator', 'organization', 'manager', 'agent']
  },
  last_name: {
    key: 'last_name',
    label: 'Last Name',
    type: 'text',
    roles: ['administrator', 'organization', 'manager', 'agent']
  },
  email: {
    key: 'email',
    label: 'Email',
    type: 'text',
    roles: ['administrator', 'organization', 'manager', 'agent']
  },
  phone: {
    key: 'phone',
    label: 'Phone',
    type: 'text',
    roles: ['administrator', 'organization', 'manager', 'agent']
  },
  mobile: {
    key: 'mobile',
    label: 'Mobile',
    type: 'text',
    roles: ['administrator', 'organization', 'manager', 'agent']
  },

  // Company Info
  company: {
    key: 'company',
    label: 'Company',
    type: 'text',
    roles: ['administrator', 'organization', 'manager', 'agent']
  },
  title: {
    key: 'title',
    label: 'Job Title',
    type: 'text',
    roles: ['administrator', 'organization', 'manager']
  },
  industry: {
    key: 'industry',
    label: 'Industry',
    type: 'text',
    roles: ['administrator', 'organization', 'manager']
  },
  website: {
    key: 'website',
    label: 'Website',
    type: 'text',
    roles: ['administrator', 'organization', 'manager']
  },

  // Location
  city: {
    key: 'city',
    label: 'City',
    type: 'text',
    roles: ['administrator', 'organization', 'manager']
  },
  state: {
    key: 'state',
    label: 'State',
    type: 'text',
    roles: ['administrator', 'organization', 'manager']
  },
  country: {
    key: 'country',
    label: 'Country',
    type: 'text',
    roles: ['administrator', 'organization', 'manager']
  },
  postal_code: {
    key: 'postal_code',
    label: 'Postal Code',
    type: 'text',
    roles: ['administrator', 'organization', 'manager']
  },

  // Lead Management
  status: {
    key: 'status',
    label: 'Status',
    type: 'select',
    options: ['Not Contacted', 'Attempted to Contact', 'Contacted', 'Qualified', 'Unqualified', 'Junk Lead', 'Lost Lead'],
    roles: ['administrator', 'organization', 'manager', 'agent']
  },
  priority: {
    key: 'priority',
    label: 'Priority',
    type: 'select',
    options: ['Normal', 'High', 'Urgent'],
    roles: ['administrator', 'organization', 'manager', 'agent']
  },
  lead_source: {
    key: 'lead_source',
    label: 'Lead Source',
    type: 'select',
    options: [], // Will be populated dynamically
    roles: ['administrator', 'organization', 'manager']
  },

  // Assignment
  assigned_to: {
    key: 'assigned_to',
    label: 'Assigned To',
    type: 'user',
    roles: ['administrator', 'organization', 'manager']
  },
  organization_id: {
    key: 'organization_id',
    label: 'Organization',
    type: 'user',
    roles: ['administrator']
  },

  // Dates
  created_at: {
    key: 'created_at',
    label: 'Created Date',
    type: 'date',
    roles: ['administrator', 'organization', 'manager', 'agent']
  },
  updated_at: {
    key: 'updated_at',
    label: 'Updated Date',
    type: 'date',
    roles: ['administrator', 'organization', 'manager']
  },
  activity_time: {
    key: 'activity_time',
    label: 'Last Activity',
    type: 'date',
    roles: ['administrator', 'organization', 'manager']
  },
  date: {
    key: 'date',
    label: 'Visit Date',
    type: 'date',
    roles: ['administrator', 'organization', 'manager']
  },

  // Ad Platform Data
  ad_platform: {
    key: 'ad_platform',
    label: 'Ad Platform',
    type: 'select',
    options: ['google_ads', 'meta_ads', 'linkedin_ads', 'x_ads'],
    roles: ['administrator', 'organization']
  },
  ad_campaign_id: {
    key: 'ad_campaign_id',
    label: 'Campaign ID',
    type: 'text',
    roles: ['administrator', 'organization']
  },
  ad_network: {
    key: 'ad_network',
    label: 'Ad Network',
    type: 'select',
    options: ['GOOGLE_SEARCH', 'GOOGLE_DISPLAY', 'FACEBOOK_FEED', 'INSTAGRAM_FEED', 'LINKEDIN_FEED'],
    roles: ['administrator', 'organization']
  },
  ad_device: {
    key: 'ad_device',
    label: 'Device',
    type: 'select',
    options: ['MOBILE', 'DESKTOP', 'TABLET'],
    roles: ['administrator', 'organization']
  },

  // Custom Fields
  project_interested: {
    key: 'project_interested',
    label: 'Project Interested',
    type: 'text',
    roles: ['administrator', 'organization']
  },
  subsource: {
    key: 'subsource',
    label: 'Sub Source',
    type: 'text',
    roles: ['administrator', 'organization']
  },
  number_of_visitor: {
    key: 'number_of_visitor',
    label: 'Number of Visitors',
    type: 'number',
    roles: ['administrator', 'organization']
  },
  area_in_yards: {
    key: 'area_in_yards',
    label: 'Area in Yards',
    type: 'text',
    roles: ['administrator', 'organization']
  },
  location: {
    key: 'location',
    label: 'Location',
    type: 'text',
    roles: ['administrator', 'organization']
  }
}

export const FILTER_OPERATORS: Record<string, string[]> = {
  text: ['is', 'isn\'t', 'contains', 'doesn\'t contain', 'starts with', 'ends with', 'is empty', 'is not empty'],
  date: ['is', 'isn\'t', 'is before', 'is after', 'is between', 'is today', 'is yesterday', 'is this week', 'is last week', 'is this month', 'is last month', 'is this year', 'is last year', 'is empty', 'is not empty'],
  number: ['is', 'isn\'t', 'is greater than', 'is less than', 'is greater than or equal to', 'is less than or equal to', 'is between', 'is empty', 'is not empty'],
  select: ['is', 'isn\'t', 'is any of', 'is none of', 'is empty', 'is not empty'],
  user: ['is', 'isn\'t', 'is any of', 'is none of', 'is me', 'is not me', 'is empty', 'is not empty'],
  boolean: ['is', 'isn\'t', 'is empty', 'is not empty']
}

export const FILTER_LOGIC_OPERATORS: Record<string, string[]> = {
  agent: ['AND', 'OR'],
  manager: ['AND', 'OR'],
  organization: ['AND', 'OR', 'NOT', 'AND NOT'],
  administrator: ['AND', 'OR', 'NOT', 'AND NOT']
}

export const FILTER_PRESETS: Record<string, FilterPreset> = {
  'active_facebook_leads': {
    id: 'active_facebook_leads',
    name: 'Active Facebook Leads',
    description: 'Facebook leads excluding converted and lost',
    roles: ['administrator', 'organization'],
    filterGroup: {
      id: 'active_facebook_leads',
      name: 'Active Facebook Leads',
      conditions: [
        { id: '1', field: 'lead_source', operator: 'is', value: 'Facebook', logic: 'AND' },
        { id: '2', field: 'status', operator: 'isn\'t', value: 'Converted', logic: 'AND' },
        { id: '3', field: 'status', operator: 'isn\'t', value: 'Lost Lead', logic: 'AND' }
      ],
      logic: 'AND'
    }
  },
  'high_priority_uncontacted': {
    id: 'high_priority_uncontacted',
    name: 'High Priority Uncontacted',
    description: 'High priority leads that haven\'t been contacted',
    roles: ['administrator', 'organization', 'manager'],
    filterGroup: {
      id: 'high_priority_uncontacted',
      name: 'High Priority Uncontacted',
      conditions: [
        { id: '1', field: 'priority', operator: 'is any of', value: ['High', 'Urgent'], logic: 'AND' },
        { id: '2', field: 'status', operator: 'is', value: 'Not Contacted', logic: 'AND' }
      ],
      logic: 'AND'
    }
  },
  'my_recent_leads': {
    id: 'my_recent_leads',
    name: 'My Recent Leads',
    description: 'Leads assigned to me in the last 30 days',
    roles: ['administrator', 'organization', 'manager', 'agent'],
    filterGroup: {
      id: 'my_recent_leads',
      name: 'My Recent Leads',
      conditions: [
        { id: '1', field: 'assigned_to', operator: 'is', value: 'me', logic: 'AND' },
        { id: '2', field: 'created_at', operator: 'is after', value: '30 days ago', logic: 'AND' }
      ],
      logic: 'AND'
    }
  }
}

export function getAvailableFields(userRole: string): FilterField[] {
  return Object.values(FILTER_FIELDS).filter(field => 
    !field.roles || field.roles.includes(userRole)
  )
}

export function getAvailableOperators(fieldType: string, userRole: string): string[] {
  const operators = FILTER_OPERATORS[fieldType] || []
  
  // Limit operators based on role
  if (userRole === 'agent') {
    return operators.filter(op => ['is', 'isn\'t', 'contains', 'is empty', 'is not empty'].includes(op))
  }
  
  if (userRole === 'manager') {
    return operators.filter(op => !['is greater than', 'is less than', 'is greater than or equal to', 'is less than or equal to', 'is between'].includes(op))
  }
  
  return operators
}

export function getAvailableLogicOperators(userRole: string): string[] {
  return FILTER_LOGIC_OPERATORS[userRole] || ['AND', 'OR']
}

export function getAvailablePresets(userRole: string): FilterPreset[] {
  return Object.values(FILTER_PRESETS).filter(preset => 
    preset.roles.includes(userRole)
  )
}

/**
 * Get filter fields with dynamic options populated
 */
export function getFilterFieldsWithOptions(filterOptions: FilterOptions): Record<string, FilterField> {
  const fieldsWithOptions = { ...FILTER_FIELDS }
  
  // Update lead_source options
  if (fieldsWithOptions.lead_source) {
    fieldsWithOptions.lead_source.options = filterOptions.lead_sources
  }
  
  // Update status options if they exist
  if (fieldsWithOptions.status) {
    fieldsWithOptions.status.options = filterOptions.statuses.length > 0 
      ? filterOptions.statuses 
      : ['Not Contacted', 'Attempted to Contact', 'Contacted', 'Qualified', 'Unqualified', 'Junk Lead', 'Lost Lead']
  }
  
  // Update priority options if they exist
  if (fieldsWithOptions.priority) {
    fieldsWithOptions.priority.options = filterOptions.priorities.length > 0 
      ? filterOptions.priorities 
      : ['Normal', 'High', 'Urgent']
  }
  
  return fieldsWithOptions
}

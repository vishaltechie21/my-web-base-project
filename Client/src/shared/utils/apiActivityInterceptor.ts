/**
 * Global Fetch Interceptor for Activity Tracking
 * 
 * Automatically logs every POST/PUT/DELETE/PATCH API call
 * so that ALL actions across ALL pages appear in the session report.
 * 
 * This means: Lead Management, Deal Management, Call Management,
 * Task Management, Platform Integration, Rules Management, Team Management,
 * Inventory Management, HR, Payroll, Leave, Appraisal, Documents, Boarding,
 * Feedback, Performance, Employee — EVERYTHING gets tracked automatically.
 */

// Map API endpoint patterns to human-readable action names
const ENDPOINT_ACTION_MAP: Record<string, { action: string; module: string }> = {
  // Lead Management
  '/api/leads': { action: 'Lead Operation', module: 'Lead Management' },
  '/api/bulk-assign': { action: 'Bulk Assign Leads', module: 'Lead Management' },
  '/api/bulk-delete-leads': { action: 'Bulk Delete Leads', module: 'Lead Management' },
  '/api/import-leads': { action: 'Import Leads', module: 'Lead Management' },
  '/api/leads/assign': { action: 'Assign Lead', module: 'Lead Management' },
  '/api/lead-status': { action: 'Lead Status Config', module: 'Lead Management' },
  '/api/filter-options': { action: 'Filter Config', module: 'Lead Management' },
  '/api/website-lead': { action: 'Website Lead', module: 'Lead Management' },

  // Deal Management
  '/api/deals': { action: 'Deal Operation', module: 'Deal Management' },
  '/api/deals-board': { action: 'Deal Pipeline', module: 'Deal Management' },
  '/api/quotations': { action: 'Quotation Operation', module: 'Deal Management' },
  '/api/crm-sales': { action: 'Sale Operation', module: 'Deal Management' },

  // Call Management
  '/api/calls': { action: 'Call Operation', module: 'Call Management' },
  '/api/call-logs': { action: 'Call Log', module: 'Call Management' },
  '/api/callerdesk': { action: 'CallerDesk Operation', module: 'Call Management' },
  '/api/tata-tele': { action: 'TataTele Operation', module: 'Call Management' },
  '/api/smartflo': { action: 'SmartFlo Operation', module: 'Call Management' },
  '/api/ai-calling': { action: 'AI Calling', module: 'Call Management' },

  // Task Management
  '/api/tasks': { action: 'Task Operation', module: 'Task Management' },
  '/api/activities': { action: 'Activity Operation', module: 'Task Management' },
  '/api/hrms-tasks': { action: 'HRMS Task', module: 'Task Management' },

  // Platform Integration
  '/api/integrations': { action: 'Integration Config', module: 'Platform Integration' },
  '/api/webhooks': { action: 'Webhook Config', module: 'Platform Integration' },
  '/api/whatsapp': { action: 'WhatsApp Operation', module: 'WhatsApp Integration' },
  '/api/facebook': { action: 'Facebook Integration', module: 'Platform Integration' },
  '/api/facebook-lead': { action: 'Facebook Lead Ad', module: 'Platform Integration' },
  '/api/meta-forms': { action: 'Meta Form', module: 'Platform Integration' },
  '/api/meta-oauth': { action: 'Meta OAuth', module: 'Platform Integration' },
  '/api/google-ads': { action: 'Google Ads', module: 'Platform Integration' },
  '/api/google-auth': { action: 'Google Auth', module: 'Platform Integration' },
  '/api/x-ads': { action: 'X Ads', module: 'Platform Integration' },
  '/api/website-forms': { action: 'Website Form Config', module: 'Platform Integration' },
  '/api/website-management': { action: 'Website Config', module: 'Platform Integration' },

  // Rules Management
  '/api/assignment-rules': { action: 'Assignment Rule', module: 'Rules Management' },
  '/api/lead-management': { action: 'Lead Rule Config', module: 'Rules Management' },
  '/api/auto-assignment': { action: 'Auto Assignment Config', module: 'Rules Management' },

  // Team Management
  '/api/users': { action: 'User Operation', module: 'Team Management' },
  '/api/agents': { action: 'Agent Operation', module: 'Team Management' },
  '/api/managers': { action: 'Manager Operation', module: 'Team Management' },
  '/api/teams': { action: 'Team Operation', module: 'Team Management' },
  '/api/project-agents': { action: 'Project Agent Assignment', module: 'Team Management' },

  // Inventory Management
  '/api/projects': { action: 'Project Operation', module: 'Inventory Management' },
  '/api/plots': { action: 'Unit/Plot Operation', module: 'Inventory Management' },
  '/api/blocks': { action: 'Block/Section Operation', module: 'Inventory Management' },
  '/api/inventory': { action: 'Inventory Operation', module: 'Inventory Management' },
  '/api/inventory-dashboard': { action: 'Inventory Dashboard', module: 'Inventory Management' },
  '/api/unit-release': { action: 'Unit Release Request', module: 'Inventory Management' },
  '/api/unit-timeline': { action: 'Unit Timeline', module: 'Inventory Management' },
  '/api/properties': { action: 'Property Operation', module: 'Inventory Management' },
  '/api/housing': { action: 'Housing Operation', module: 'Inventory Management' },

  // Independent Team & Channel Partners
  '/api/independent': { action: 'Independent Agent', module: 'Independent Team' },
  '/api/channel-partners': { action: 'Channel Partner', module: 'Independent Team' },

  // HR & Employee Management
  '/api/employees': { action: 'Employee Operation', module: 'Employee Management' },
  '/api/hr': { action: 'HR Operation', module: 'HR Administration' },
  '/api/departments': { action: 'Department Operation', module: 'Department Management' },
  '/api/designations': { action: 'Designation Config', module: 'HR Administration' },
  '/api/employee-timeline': { action: 'Employee Timeline', module: 'Employee Management' },
  '/api/hrms-dashboard': { action: 'HRMS Dashboard', module: 'HR Administration' },

  // Leave Management
  '/api/leaves': { action: 'Leave Operation', module: 'Leave Management' },
  '/api/leave-types': { action: 'Leave Type Config', module: 'Leave Management' },
  '/api/leave-balance': { action: 'Leave Balance Update', module: 'Leave Management' },
  '/api/holidays': { action: 'Holiday Config', module: 'Leave Management' },

  // Payroll Management
  '/api/payroll': { action: 'Payroll Operation', module: 'Payroll Management' },
  '/api/salary': { action: 'Salary Operation', module: 'Payroll Management' },
  '/api/working-day-plans': { action: 'Working Day Plan', module: 'Payroll Management' },
  '/api/working-shifts': { action: 'Working Shift Config', module: 'Payroll Management' },
  '/api/payments': { action: 'Payment Operation', module: 'Payroll Management' },

  // Appraisal & Performance
  '/api/appraisal': { action: 'Appraisal Operation', module: 'Appraisal Centre' },
  '/api/performance': { action: 'Performance Review', module: 'Performance Management' },
  '/api/feedback': { action: 'Feedback Operation', module: 'Feedback Management' },
  '/api/kpi': { action: 'KPI Operation', module: 'Performance Management' },

  // Documents & Boarding
  '/api/documents': { action: 'Document Operation', module: 'Documents' },
  '/api/hrms-documents': { action: 'HRMS Document', module: 'Documents' },
  '/api/boarding': { action: 'Boarding Operation', module: 'Boarding Management' },
  '/api/onboarding': { action: 'Onboarding Operation', module: 'Boarding Management' },
  '/api/offboarding': { action: 'Offboarding Operation', module: 'Boarding Management' },
  '/api/checklists': { action: 'Checklist Operation', module: 'Boarding Management' },

  // Attendance
  '/api/attendance': { action: 'Attendance Operation', module: 'Attendance' },
  '/api/biometric': { action: 'Biometric Sync', module: 'Attendance' },

  // Organization & Subscription
  '/api/organizations': { action: 'Organization Operation', module: 'Organization' },
  '/api/subscriptions': { action: 'Subscription Operation', module: 'Subscription' },
  '/api/plans': { action: 'Plan Operation', module: 'Subscription' },

  // Communication
  '/api/email': { action: 'Email Operation', module: 'Communication' },
  '/api/notices': { action: 'Notice Operation', module: 'Communication' },
  '/api/fcm': { action: 'Push Notification', module: 'Communication' },

  // OTP & Auth
  '/api/otp': { action: 'OTP Verification', module: 'Security' },
  '/api/auth': { action: 'Auth Operation', module: 'Authentication' },

  // Timeline
  '/api/timeline': { action: 'Timeline Event', module: 'Timeline' },
  '/api/notes': { action: 'Note Operation', module: 'Timeline' },

  // Notifications
  '/api/notifications': { action: 'Notification Operation', module: 'Notifications' },

  // Tools & Upload
  '/api/tools': { action: 'Tool Operation', module: 'Tools' },
  '/api/upload': { action: 'File Upload', module: 'File Management' },

  // Analytics
  '/api/analytics': { action: 'Analytics Query', module: 'Analytics' },
  '/api/admin-analytics': { action: 'Admin Analytics', module: 'Analytics' },
  '/api/crm-dashboard': { action: 'CRM Dashboard', module: 'Analytics' },
}

// HTTP method to action verb mapping
const METHOD_VERB_MAP: Record<string, string> = {
  POST: 'Created',
  PUT: 'Updated',
  PATCH: 'Updated',
  DELETE: 'Deleted',
}

/**
 * Match a URL path to the best endpoint pattern
 */
function matchEndpoint(url: string): { action: string; module: string } | null {
  try {
    const urlObj = new URL(url, window.location.origin)
    const path = urlObj.pathname.toLowerCase()

    // Find the best matching pattern (longest match wins)
    let bestMatch: { action: string; module: string } | null = null
    let bestMatchLen = 0

    for (const [pattern, info] of Object.entries(ENDPOINT_ACTION_MAP)) {
      if (path.includes(pattern.toLowerCase()) && pattern.length > bestMatchLen) {
        bestMatch = info
        bestMatchLen = pattern.length
      }
    }

    return bestMatch
  } catch {
    return null
  }
}

/**
 * Extract a readable endpoint name from the URL path
 */
function extractEndpointName(url: string): string {
  try {
    const urlObj = new URL(url, window.location.origin)
    const parts = urlObj.pathname.split('/').filter(Boolean)
    // Remove 'api' prefix and UUIDs
    const meaningful = parts
      .filter(p => p !== 'api' && !/^[0-9a-f]{8}-[0-9a-f]{4}-/.test(p))
      .map(p => p.replace(/-/g, '_'))
    return meaningful.join('_') || 'unknown'
  } catch {
    return 'unknown'
  }
}

// Track recently logged URLs to avoid duplicate logging
const recentLogs = new Map<string, number>()
const DEDUP_WINDOW_MS = 1000 // 1 second dedup window

/**
 * Install the global fetch interceptor.
 * Call this once at app startup (e.g., in main.tsx).
 */
export function installApiActivityInterceptor() {
  const originalFetch = window.fetch

  window.fetch = async function (input: RequestInfo | URL, init?: RequestInit) {
    const method = (init?.method || 'GET').toUpperCase()

    // Only intercept mutation methods
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      return originalFetch.call(this, input, init)
    }

    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : (input as Request).url

    // Skip logging for activity log and socket endpoints (prevent infinite loops)
    const urlLower = url.toLowerCase()
    if (
      urlLower.includes('log-activity') ||
      urlLower.includes('activity-log') ||
      urlLower.includes('socket') ||
      urlLower.includes('/health') ||
      urlLower.includes('keep-alive')
    ) {
      return originalFetch.call(this, input, init)
    }

    // Dedup: skip if same URL+method was logged within the last second
    const dedupKey = `${method}:${url}`
    const lastLogged = recentLogs.get(dedupKey)
    if (lastLogged && Date.now() - lastLogged < DEDUP_WINDOW_MS) {
      return originalFetch.call(this, input, init)
    }

    // Execute the actual request
    const response = await originalFetch.call(this, input, init)

    // Only log successful requests (2xx status)
    if (response.ok) {
      try {
        const match = matchEndpoint(url)
        const verb = METHOD_VERB_MAP[method] || method
        const endpointName = extractEndpointName(url)
        const module = match?.module || 'Other'

        // Try to extract meaningful details from the request body
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        let bodyData: any = {}
        let entityName = ''
        
        if (init?.body) {
          try {
            if (typeof init.body === 'string') {
              bodyData = JSON.parse(init.body)
            } else if (init.body instanceof URLSearchParams) {
              bodyData = Object.fromEntries(init.body.entries())
            }
            
            // Look for common name fields to make the activity name more descriptive
            const nameFields = ['full_name', 'name', 'userName', 'title', 'subject', 'label', 'projectName', 'employeeName'];
            for (const field of nameFields) {
              if (bodyData[field]) {
                entityName = String(bodyData[field]);
                break;
              }
            }
          } catch {
            // Ignore body parsing errors
          }
        }

        const activityName = match
          ? `${match.action} ${verb}${entityName ? `: ${entityName}` : ''}`
          : `${endpointName} ${verb}${entityName ? `: ${entityName}` : ''}`

        // Mark as recently logged
        recentLogs.set(dedupKey, Date.now())
        // Cleanup old entries
        if (recentLogs.size > 100) {
          const cutoff = Date.now() - DEDUP_WINDOW_MS * 5
          for (const [key, time] of recentLogs) {
            if (time < cutoff) recentLogs.delete(key)
          }
        }

        // Extract UUID from URL to ensure the target entity can be identified
        let targetId = '';
        try {
          const urlObj = new URL(url, window.location.origin);
          const parts = urlObj.pathname.split('/');
          const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
          const foundId = parts.find(p => uuidRegex.test(p));
          if (foundId) targetId = foundId;
        } catch { /* ignore */ }

        // Merge body data into details (filtered by UI formatter later)
        const activityDetails = {
          ...bodyData,
          module,
          method,
          endpoint: endpointName,
          status: response.status,
          ...(targetId ? { targetId } : {})
        }

        // Dispatch custom event that the ActivityTracker will pick up
        window.dispatchEvent(new CustomEvent('api-activity', {
          detail: {
            activity_name: activityName,
            activity_type: 'action' as const,
            details: activityDetails
          }
        }))
      } catch {
        // Never let tracking break the actual API call
      }
    }

    return response
  }
}

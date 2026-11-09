import { useState, useEffect } from 'react'
import { unitTimelineService, type UnitTimelineEventWithCreator, type UnitTimelineEventUpdate } from '@crm/inventory/api/unitTimelineService'
import type { Json } from '@shared/types/db'
import { formatDate } from '@shared/utils/dateFormat'
import { UI_TERMINOLOGY } from '@shared/constants/terminology'
import { useProfile } from '@shared/hooks/useProfile'
import { usePermissions } from '@core/auth/permissions-context'
import Swal from 'sweetalert2'

interface UnitTimelineProps {
  plotId: string
  plotNumber?: string
  className?: string
  hideHeader?: boolean
  plotStatus?: string
}

import type { OrganizationPermission } from '@shared/types/user'

export default function UnitTimeline({ plotId, plotNumber, className = '', hideHeader = false, plotStatus }: UnitTimelineProps) {
  const [events, setEvents] = useState<UnitTimelineEventWithCreator[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  
  const { data: profile } = useProfile()
  const { hasPermission } = usePermissions()

  const canManageTimeline = (() => {
    if (profile?.role === 'administrator' || profile?.role === 'organization') return true;

    const statusSuffix = plotStatus === 'empty' || !plotStatus ? 'available' : plotStatus;
    const permKey = `edit_timeline_${statusSuffix}` as OrganizationPermission;

    return hasPermission(permKey);
  })();

  // Format hold information (could be JSON array string, array of strings, or single string)
  const formatHoldBy = (holdBy: unknown): string => {
    if (!holdBy) return ''

    // If it's already an array
    if (Array.isArray(holdBy)) {
      return holdBy.map(h => {
        if (typeof h === 'string') return h
        if (typeof h === 'object' && h !== null && 'name' in h) return String(h.name)
        return String(h)
      }).join(', ')
    }

    if (typeof holdBy !== 'string') return String(holdBy)

    const trimmed = holdBy.trim()

    // Try to parse as JSON if it looks like an array
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed)
        if (Array.isArray(parsed)) {
          return parsed.map(h => {
            if (typeof h === 'string') return h
            if (typeof h === 'object' && h !== null && 'name' in h) return String(h.name)
            return String(h)
          }).join(', ')
        }
      } catch {
        // Fall through to standard string processing
      }
    }

    return trimmed
  }

  // Format dates in content from YYYY-MM-DD to DD/MM/YYYY
  const formatDatesInContent = (content: string): string => {
    if (!content) return content

    let processed = content

    // Special case: if content contains JSON-like arrays of holders (common in auto-generated descriptions)
    // and replace them with readable names before date formatting
    const jsonArrayPattern = /\[\s*{[\s\S]*?}\s*(?:,\s*{[\s\S]*?}\s*)*\]/g
    processed = processed.replace(jsonArrayPattern, (match) => {
      try {
        const parsed = JSON.parse(match)
        if (Array.isArray(parsed)) {
          return formatHoldBy(parsed)
        }
      } catch {
        // ignore parsing errors
      }
      return match
    })

    // Match YYYY-MM-DD format (standalone or followed by space, newline, colon, end of string, or T for datetime)
    const datePattern = /(\d{4})-(\d{2})-(\d{2})(?=\s|$|\n|:|T|\.)/g

    return processed.replace(datePattern, (match) => {
      const [year, month, day] = match.split('-')
      return `${day}/${month}/${year}`
    })
  }

  useEffect(() => {
    const loadEvents = async () => {
      if (!plotId) return

      try {
        setLoading(true)
        setError(null)
        const timelineEvents = await unitTimelineService.getUnitTimelineEvents(plotId)
        setEvents(timelineEvents)
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : 'Failed to load timeline'
        setError(errorMessage)
        console.error('Error loading unit timeline:', err)
      } finally {
        setLoading(false)
      }
    }

    void loadEvents()
  }, [plotId])

  const handleDeleteEvent = async (event: UnitTimelineEventWithCreator) => {
    const result = await Swal.fire({
      title: 'Are you sure?',
      text: 'Do you want to delete this timeline event? This action cannot be undone.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Yes, delete it',
      cancelButtonText: 'Cancel',
      confirmButtonColor: 'var(--color-error)'
    })

    if (result.isConfirmed) {
      try {
        await unitTimelineService.deleteUnitTimelineEvent(event.id)
        setEvents(prev => prev.filter(e => e.id !== event.id))
        void Swal.fire({
          title: 'Deleted!',
          text: 'Timeline event has been deleted.',
          icon: 'success',
          timer: 1500,
          showConfirmButton: false
        })
      } catch (err) {
        void Swal.fire('Error', 'Failed to delete: ' + (err instanceof Error ? err.message : 'Unknown error'), 'error')
      }
    }
  }

  const handleEditEvent = (event: UnitTimelineEventWithCreator) => {
    const newMetadata = event.metadata ? { ...(event.metadata as Record<string, unknown>) } : {}
    
    let htmlContent = `
      <div class="space-y-4">
        <div class="mb-4 text-left">
          <label class="block text-sm font-semibold text-neutral-700 mb-1">Event Title</label>
          <input id="swal-title" class="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary" value="${event.title || ''}">
        </div>
        <div class="mb-4 text-left">
          <label class="block text-sm font-semibold text-neutral-700 mb-1">Description</label>
          <textarea id="swal-description" class="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary" rows="3">${event.description || ''}</textarea>
        </div>
    `

    if (newMetadata.previous_status !== undefined) {
      htmlContent += `
        <div class="mb-4 text-left">
          <label class="block text-sm font-semibold text-neutral-700 mb-1">Previous Status</label>
          <input id="swal-prev-status" class="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary" value="${newMetadata.previous_status}">
        </div>
      `
    }

    if (newMetadata.new_status !== undefined) {
      htmlContent += `
        <div class="mb-4 text-left">
          <label class="block text-sm font-semibold text-neutral-700 mb-1">New Status</label>
          <input id="swal-new-status" class="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary" value="${newMetadata.new_status}">
        </div>
      `
    }

    if (newMetadata.sold_to !== undefined) {
      htmlContent += `
        <div class="mb-4 text-left">
          <label class="block text-sm font-semibold text-neutral-700 mb-1">${UI_TERMINOLOGY.SOLD_TO}</label>
          <input id="swal-sold-to" class="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary" value="${newMetadata.sold_to}">
        </div>
      `
    }

    if (newMetadata.sold_by !== undefined) {
      htmlContent += `
        <div class="mb-4 text-left">
          <label class="block text-sm font-semibold text-neutral-700 mb-1">${UI_TERMINOLOGY.SOLD_BY}</label>
          <input id="swal-sold-by" class="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary" value="${newMetadata.sold_by}">
        </div>
      `
    }

    if (newMetadata.expected_registry_date !== undefined) {
      htmlContent += `
        <div class="mb-4 text-left">
          <label class="block text-sm font-semibold text-neutral-700 mb-1">Expected Registry Date</label>
          <input type="date" id="swal-expected-registry-date" class="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary" value="${newMetadata.expected_registry_date || ''}">
        </div>
      `
    }

    if (newMetadata.registry_date !== undefined) {
      htmlContent += `
        <div class="mb-4 text-left">
          <label class="block text-sm font-semibold text-neutral-700 mb-1">Registry Date</label>
          <input type="date" id="swal-registry-date" class="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary" value="${newMetadata.registry_date || ''}">
        </div>
      `
    }

    if (newMetadata.sold_date !== undefined) {
      htmlContent += `
        <div class="mb-4 text-left">
          <label class="block text-sm font-semibold text-neutral-700 mb-1">${UI_TERMINOLOGY.SOLD_DATE}</label>
          <input type="date" id="swal-sold-date" class="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary" value="${newMetadata.sold_date || ''}">
        </div>
      `
    }

    if (newMetadata.registry_name !== undefined) {
      htmlContent += `
        <div class="mb-4 text-left">
          <label class="block text-sm font-semibold text-neutral-700 mb-1">Registry Name</label>
          <input id="swal-registry-name" class="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary" value="${newMetadata.registry_name}">
        </div>
      `
    }

    htmlContent += '</div>'

    void Swal.fire({
      title: 'Edit Event Details',
      html: htmlContent,
      showCancelButton: true,
      confirmButtonText: 'Save Changes',
      cancelButtonText: 'Cancel',
      confirmButtonColor: 'var(--color-primary)',
      focusConfirm: false,
      preConfirm: () => {
        const title = (document.getElementById('swal-title') as HTMLInputElement).value
        const description = (document.getElementById('swal-description') as HTMLTextAreaElement).value

        const updatedMetadata = { ...newMetadata }

        if (updatedMetadata.previous_status !== undefined) {
          const el = document.getElementById('swal-prev-status') as HTMLInputElement | null
          if (el) updatedMetadata.previous_status = el.value
        }
        if (updatedMetadata.new_status !== undefined) {
          const el = document.getElementById('swal-new-status') as HTMLInputElement | null
          if (el) updatedMetadata.new_status = el.value
        }
        if (updatedMetadata.sold_to !== undefined) {
          const el = document.getElementById('swal-sold-to') as HTMLInputElement | null
          if (el) updatedMetadata.sold_to = el.value
        }
        if (updatedMetadata.sold_by !== undefined) {
          const el = document.getElementById('swal-sold-by') as HTMLInputElement | null
          if (el) updatedMetadata.sold_by = el.value
        }
        if (updatedMetadata.expected_registry_date !== undefined) {
          const el = document.getElementById('swal-expected-registry-date') as HTMLInputElement | null
          if (el) updatedMetadata.expected_registry_date = el.value
        }
        if (updatedMetadata.registry_date !== undefined) {
          const el = document.getElementById('swal-registry-date') as HTMLInputElement | null
          if (el) updatedMetadata.registry_date = el.value
        }
        if (updatedMetadata.sold_date !== undefined) {
          const el = document.getElementById('swal-sold-date') as HTMLInputElement | null
          if (el) updatedMetadata.sold_date = el.value
        }
        if (updatedMetadata.registry_name !== undefined) {
          const el = document.getElementById('swal-registry-name') as HTMLInputElement | null
          if (el) updatedMetadata.registry_name = el.value
        }

        return { title, description, metadata: updatedMetadata }
      }
    }).then(async (result) => {
      if (result.isConfirmed && result.value) {
        const { title, description, metadata } = result.value
        try {
          const updates: UnitTimelineEventUpdate = {
            title,
            description,
            metadata: metadata as Json
          }
          await unitTimelineService.updateUnitTimelineEvent(event.id, updates)
          setEvents(prev => prev.map(e => e.id === event.id ? { ...e, ...updates } as UnitTimelineEventWithCreator : e))
          void Swal.fire({
            title: 'Success',
            text: 'Timeline event updated successfully',
            icon: 'success',
            timer: 1500,
            showConfirmButton: false
          })
        } catch (err) {
          void Swal.fire('Error', 'Failed to update: ' + (err instanceof Error ? err.message : 'Unknown error'), 'error')
        }
      }
    })
  }

  const getEventIcon = (eventType: string) => {
    switch (eventType) {
      case 'unit_created':
        return 'fas fa-plus-circle'
      case 'status_change':
        return 'fas fa-exchange-alt'
      case 'hold_assigned':
        return 'fas fa-lock'
      case 'hold_released':
        return 'fas fa-unlock'
      case 'hold_expired':
        return 'fas fa-clock'
      case 'sold':
        return 'fas fa-handshake'
      case 'price_updated':
        return 'fas fa-dollar-sign'
      case 'details_updated':
        return 'fas fa-edit'
      case 'assignment':
        return 'fas fa-user-plus'
      case 'note':
        return 'fas fa-sticky-note'
      case 'release_requested':
        return 'fas fa-hourglass-half'
      case 'release_approved':
        return 'fas fa-check-circle'
      case 'release_rejected':
        return 'fas fa-times-circle'
      default:
        return 'fas fa-circle'
    }
  }

  const getEventColor = (eventType: string) => {
    switch (eventType) {
      case 'unit_created':
        return 'text-success'
      case 'status_change':
        return 'text-primary'
      case 'hold_assigned':
        return 'text-warning'
      case 'hold_released':
        return 'text-success'
      case 'hold_expired':
        return 'text-error'
      case 'sold':
        return 'text-error'
      case 'price_updated':
        return 'text-info'
      case 'details_updated':
        return 'text-primary'
      case 'assignment':
        return 'text-warning'
      case 'note':
        return 'text-neutral-600'
      case 'release_requested':
        return 'text-warning'
      case 'release_approved':
        return 'text-success'
      case 'release_rejected':
        return 'text-error'
      default:
        return 'text-neutral-600'
    }
  }

  const getEventBgColor = (eventType: string) => {
    switch (eventType) {
      case 'unit_created':
        return 'bg-success-light'
      case 'status_change':
        return 'bg-primary-50'
      case 'hold_assigned':
        return 'bg-warning-light'
      case 'hold_released':
        return 'bg-success-light'
      case 'hold_expired':
        return 'bg-error-light'
      case 'sold':
        return 'bg-error-light'
      case 'price_updated':
        return 'bg-info-light'
      case 'details_updated':
        return 'bg-primary-50'
      case 'assignment':
        return 'bg-warning-light'
      case 'note':
        return 'bg-neutral-100'
      case 'release_requested':
        return 'bg-warning-light'
      case 'release_approved':
        return 'bg-success-light'
      case 'release_rejected':
        return 'bg-error-light'
      default:
        return 'bg-neutral-100'
    }
  }

  const formatRelativeDate = (dateString: string): string => {
    const date = new Date(dateString)
    const now = new Date()
    const diffInMs = now.getTime() - date.getTime()
    const diffInMinutes = Math.floor(diffInMs / (1000 * 60))
    const diffInHours = Math.floor(diffInMs / (1000 * 60 * 60))
    const diffInDays = Math.floor(diffInMs / (1000 * 60 * 60 * 24))

    if (diffInMinutes < 1) {
      return 'Just now'
    } else if (diffInMinutes < 60) {
      return `${diffInMinutes} minute${diffInMinutes !== 1 ? 's' : ''} ago`
    } else if (diffInHours < 24) {
      return `${diffInHours} hour${diffInHours !== 1 ? 's' : ''} ago`
    } else if (diffInDays < 7) {
      return `${diffInDays} day${diffInDays !== 1 ? 's' : ''} ago`
    } else {
      return formatDate(dateString)
    }
  }

  const formatStatus = (status: unknown): string => {
    const s = String(status)
    const map: Record<string, string> = {
      available: 'Available',
      sold: UI_TERMINOLOGY.SOLD,
      hold: 'Hold',
      strong_hold: 'Strong Hold',
      registry: 'Registry',
      resell: 'Resell'
    }
    return map[s] || s
  }

  const renderEventMetadata = (event: UnitTimelineEventWithCreator) => {
    if (!event.metadata || typeof event.metadata !== 'object') return null

    const metadata = event.metadata as Record<string, unknown>
    const items: Array<{ label: string; value: string }> = []
    const isRegistry = metadata.new_status === 'registry' || !!metadata.registry_date

    // Status change
    if (metadata.previous_status && metadata.new_status) {
      items.push({
        label: 'Status Change',
        value: `${formatStatus(metadata.previous_status)} → ${formatStatus(metadata.new_status)}`
      })
    }

    // Hold information
    if (metadata.hold_by) {
      items.push({
        label: 'Held By',
        value: formatHoldBy(metadata.hold_by)
      })
    }

    if (metadata.previous_hold_by) {
      items.push({
        label: 'Previous Holder',
        value: formatHoldBy(metadata.previous_hold_by)
      })
    }

    if (metadata.hold_valid_till) {
      items.push({
        label: 'Hold Valid Till',
        value: new Date(String(metadata.hold_valid_till)).toLocaleDateString()
      })
    }

    // Price information
    if (metadata.price_change !== undefined && metadata.price_change !== null) {
      const priceChange = Number(metadata.price_change)
      items.push({
        label: 'Price Change',
        value: `${priceChange >= 0 ? '+' : ''}₹${Math.abs(priceChange).toLocaleString('en-IN')}`
      })
    }

    if (metadata.previous_price !== undefined && metadata.new_price !== undefined) {
      const prevPrice = metadata.previous_price ? Number(metadata.previous_price).toLocaleString('en-IN') : 'N/A'
      const newPrice = metadata.new_price ? Number(metadata.new_price).toLocaleString('en-IN') : 'N/A'
      items.push({
        label: 'Price',
        value: `₹${prevPrice} → ₹${newPrice}`
      })
    } else if (metadata.new_price !== undefined && !metadata.previous_price) {
      items.push({
        label: 'Price',
        value: `₹${Number(metadata.new_price).toLocaleString('en-IN')}`
      })
    }

    // Sold information
    if (metadata.previous_sold_to) {
      items.push({
        label: `Previously ${UI_TERMINOLOGY.SOLD_TO}`,
        value: String(metadata.previous_sold_to)
      })
    }

    if (metadata.previous_sold_by) {
      items.push({
        label: `Previously ${UI_TERMINOLOGY.SOLD_BY}`,
        value: String(metadata.previous_sold_by)
      })
    }

    if (metadata.sold_to) {
      items.push({
        label: UI_TERMINOLOGY.SOLD_TO,
        value: String(metadata.sold_to)
      })
    }

    if (metadata.sold_by) {
      items.push({
        label: isRegistry ? `Previously ${UI_TERMINOLOGY.SOLD_BY}` : UI_TERMINOLOGY.SOLD_BY,
        value: String(metadata.sold_by)
      })
    }

    if (metadata.reason) {
      items.push({
        label: 'Reason',
        value: String(metadata.reason)
      })
    }

    if (metadata.expected_registry_date) {
      items.push({
        label: 'Expected Registry Date',
        value: new Date(String(metadata.expected_registry_date)).toLocaleDateString()
      })
    }

    if (metadata.registry_date) {
      items.push({
        label: 'Registry Date',
        value: new Date(String(metadata.registry_date)).toLocaleDateString()
      })
    }

    if (metadata.sold_date) {
      items.push({
        label: UI_TERMINOLOGY.SOLD_DATE,
        value: new Date(String(metadata.sold_date)).toLocaleDateString()
      })
    }

    if (metadata.registry_name) {
      items.push({
        label: 'Registry Name',
        value: String(metadata.registry_name)
      })
    }

    if (metadata.decision_notes) {
      items.push({
        label: 'Decision Notes',
        value: String(metadata.decision_notes)
      })
    }

    if (metadata.lead_name) {
      items.push({
        label: 'Lead',
        value: String(metadata.lead_name)
      })
    }

    // Add any other fields from metadata that aren't specifically handled above
    const handledKeys = [
      'previous_status', 'new_status', 'hold_by', 'previous_hold_by', 
      'hold_valid_till', 'price_change', 'previous_price', 'new_price',
      'previous_sold_to', 'previous_sold_by', 'sold_to', 'sold_by',
      'reason', 'expected_registry_date', 'registry_date', 'sold_date',
      'registry_name', 'decision_notes', 'lead_name', 'audit_log'
    ]

    const addMetadataItems = (data: Record<string, unknown>) => {
      Object.entries(data).forEach(([key, value]) => {
        // If it's a nested 'changes' object (from old event logic), process its contents
        if (key === 'changes' && typeof value === 'object' && value !== null) {
          addMetadataItems(value as Record<string, unknown>)
          return
        }

        if (!handledKeys.includes(key) && value !== null && value !== undefined && value !== '') {
          // If this key is a previous_* and the new value exists, skip it here because we handle it when we process the new value
          if (key.startsWith('previous_')) {
            const baseKey = key.replace('previous_', '')
            if (data[baseKey] !== undefined && !handledKeys.includes(baseKey)) {
              return // Skip, handled when baseKey is processed
            }
          }

          // Format the key to be more readable (e.g., plot_number -> Plot Number)
          const label = key.split('_')
            .map(word => word.charAt(0).toUpperCase() + word.slice(1))
            .join(' ')

          let displayValue = ''
          if (typeof value === 'string' && (value.includes('T') && !isNaN(Date.parse(value)))) {
            displayValue = new Date(value).toLocaleDateString()
          } else if (typeof value === 'object') {
            displayValue = JSON.stringify(value)
          } else {
            displayValue = String(value)
          }

          // Check if there is a previous value
          const previousKey = `previous_${key}`
          if (data[previousKey] !== undefined && !handledKeys.includes(previousKey)) {
             let prevDisplayValue = ''
             const prevValue = data[previousKey]
             if (typeof prevValue === 'string' && (prevValue.includes('T') && !isNaN(Date.parse(prevValue)))) {
               prevDisplayValue = new Date(prevValue).toLocaleDateString()
             } else if (typeof prevValue === 'object') {
               prevDisplayValue = JSON.stringify(prevValue)
             } else {
               prevDisplayValue = String(prevValue)
             }
             
             displayValue = `${prevDisplayValue} → ${displayValue}`
          }

          items.push({
            label,
            value: displayValue
          })
        }
      })
    }

    addMetadataItems(metadata)

    if (items.length === 0) return null

    return (
      <div className="mt-3 pt-3 border-t border-neutral-200">
        <div className="flex items-center justify-between mb-2">
          <h5 className="text-xs font-bold text-neutral-400 uppercase tracking-wider">Details</h5>
          {canManageTimeline && (
            <button
              onClick={() => handleEditEvent(event)}
              className="text-xs text-primary hover:text-primary-dark font-medium flex items-center gap-1 cursor-pointer"
            >
              <i className="fas fa-edit"></i>
              Edit Details
            </button>
          )}
        </div>
        <div className="space-y-2">
          {items.map((item, idx) => (
            <div key={idx} className="flex items-start gap-2 text-sm">
              <span className="font-medium text-neutral-700 min-w-[120px]">{item.label}:</span>
              <span className="text-neutral-600">{item.value}</span>
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (loading) {
    return (
      <div className={`bg-background-secondary rounded-lg shadow-lg border p-6 ${className}`}>
        <div className="flex items-center justify-center py-12">
          <div className="flex items-center space-x-3">
            <i className="fas fa-spinner fa-spin text-primary text-xl"></i>
            <span className="text-neutral-600">Loading timeline...</span>
          </div>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className={`bg-background-secondary rounded-lg shadow-lg border p-6 ${className}`}>
        <div className="flex items-center justify-center py-12">
          <div className="text-center">
            <i className="fas fa-exclamation-triangle text-error text-3xl mb-4"></i>
            <h3 className="text-lg font-medium text-neutral-900 mb-2">Error Loading Timeline</h3>
            <p className="text-neutral-600">{error}</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className={`bg-background-secondary rounded-lg shadow-lg border ${className}`}>
      
      {!hideHeader && (
        <div className="p-6 border-b border-neutral-200">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-xl font-semibold text-neutral-900 flex items-center">
                <i className="fas fa-history mr-3 text-primary"></i>
                Unit Timeline
              </h2>
              {plotNumber && (
                <p className="text-sm text-neutral-600 mt-1">Unit: {plotNumber}</p>
              )}
            </div>
            <div className="flex items-center space-x-3">
              <span className="text-sm text-neutral-500">
                {events.length} {events.length === 1 ? 'event' : 'events'}
              </span>
            </div>
          </div>
        </div>
      )}

      
      <div className="p-6 overflow-hidden">
        {events.length === 0 ? (
          <div className="text-center py-12">
            <div className="mx-auto w-24 h-24 bg-neutral-100 rounded-full flex items-center justify-center mb-4">
              <i className="fas fa-history text-neutral-400 text-2xl"></i>
            </div>
            <h3 className="text-lg font-medium text-neutral-900 mb-2">No timeline events yet</h3>
            <p className="text-neutral-600">Timeline events will appear here as the unit status changes.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {events.map((event, index) => (
              <div
                key={event.id}
                className={`bg-white border border-neutral-200 rounded-lg p-4 transition-all duration-200 ${index === 0 ? 'ring-2 ring-primary/20' : ''
                  }`}
              >
                <div className="flex items-start gap-4">
                  
                  <div
                    className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${getEventBgColor(event.event_type)}`}
                  >
                    <i className={`${getEventIcon(event.event_type)} ${getEventColor(event.event_type)} text-lg`}></i>
                  </div>

                  
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-4 mb-2">
                      <div className="flex-1">
                        <h4 className="font-semibold text-neutral-900 mb-1">{event.title}</h4>
                        {event.description && (
                          <p className="text-sm text-neutral-600 mb-2">{formatDatesInContent(event.description)}</p>
                        )}
                        {event.notes && (
                          <p className="text-sm text-neutral-700 italic mb-2">{event.notes}</p>
                        )}
                      </div>
                      <div className="text-right text-sm text-neutral-500 shrink-0">
                        <div>{formatRelativeDate(event.event_date || event.created_at || '')}</div>
                        <div className="text-xs mt-1">{formatDate(event.event_date || event.created_at || '')}</div>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm text-neutral-600 mb-2 mt-2">
                      <div className="flex items-center gap-2">
                        <i className="fas fa-user text-xs"></i>
                        <span>
                          By {event.creator?.name || 'System'}
                        </span>
                      </div>
                      {canManageTimeline && (
                        <div className="flex items-center gap-3 text-neutral-400">
                          <button
                            type="button"
                            onClick={() => handleEditEvent(event)}
                            className="hover:text-primary transition-colors flex items-center gap-1.5 cursor-pointer"
                            title="Edit Event"
                          >
                            <i className="fas fa-edit text-xs"></i>
                            <span className='cursor-pointer'>Edit</span>
                          </button>
                          <span className="text-neutral-200">|</span>
                          <button
                            type="button"
                            onClick={() => handleDeleteEvent(event)}
                            className="hover:text-error transition-colors flex items-center gap-1.5 cursor-pointer"
                            title="Delete Event"
                          >
                            <i className="fas fa-trash-alt text-xs"></i>
                            <span className='cursor-pointer'>Delete</span>
                          </button>
                        </div>
                      )}
                    </div>

                    
                    {renderEventMetadata(event)}

                    
                    {event.priority && event.priority !== 'normal' && (
                      <div className="mt-2">
                        <span
                          className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${event.priority === 'urgent'
                            ? 'bg-error text-white'
                            : event.priority === 'high'
                              ? 'bg-warning text-white'
                              : 'bg-info text-white'
                            }`}
                        >
                          {event.priority.toUpperCase()}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}


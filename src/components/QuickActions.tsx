import React, { useState } from 'react'
import type { TimelineEventType, TimelineEventSubtype } from '../types/timeline'
import { useProfile } from '../hooks/useProfile'

interface QuickActionsProps {
  leadId: string
  onActionClick: (action: TimelineEventType, subtype?: TimelineEventSubtype) => void
  className?: string
}

export default function QuickActions({ leadId, onActionClick, className = '' }: QuickActionsProps) {
  const [isExpanded, setIsExpanded] = useState(false)
  const { data: profile } = useProfile()
  
  // Only show quick actions to agents
  if (profile?.role !== 'agent') {
    return null
  }
  
  // Check if user can reassign leads (not agents)
  const canReassignLead = profile?.role !== 'agent'

  const quickActions = [
    {
      type: 'call' as TimelineEventType,
      subtype: 'outbound_call' as TimelineEventSubtype,
      icon: 'fas fa-phone',
      label: 'Call',
      color: 'bg-primary text-white hover:bg-primary-dark'
    },
    {
      type: 'email' as TimelineEventType,
      subtype: 'email_sent' as TimelineEventSubtype,
      icon: 'fas fa-envelope',
      label: 'Email',
      color: 'bg-success text-white hover:bg-success-dark'
    },
    {
      type: 'meeting' as TimelineEventType,
      subtype: 'meeting_scheduled' as TimelineEventSubtype,
      icon: 'fas fa-calendar-alt',
      label: 'Meeting',
      color: 'bg-warning text-white hover:bg-warning-dark'
    },
    {
      type: 'status_change' as TimelineEventType,
      subtype: 'status_updated' as TimelineEventSubtype,
      icon: 'fas fa-exchange-alt',
      label: 'Status',
      color: 'bg-error text-white hover:bg-error-dark'
    },
    {
      type: 'task' as TimelineEventType,
      subtype: 'task_created' as TimelineEventSubtype,
      icon: 'fas fa-tasks',
      label: 'Task',
      color: 'bg-primary text-white hover:bg-primary-dark'
    }
  ]

  const primaryActions = quickActions.slice(0, 4)
  const secondaryActions = quickActions.slice(4)

  return (
    <div className={`bg-white rounded-lg border border-gray-200 p-4 ${className}`}>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-gray-900 flex items-center">
          <i className="fas fa-bolt text-primary mr-2"></i>
          Quick Actions
        </h3>
        {secondaryActions.length > 0 && (
          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className="text-sm text-gray-500 hover:text-gray-700 flex items-center px-3 py-1 rounded-md hover:bg-gray-100 transition-colors"
          >
            {isExpanded ? 'Show Less' : 'Show More'}
            <i className={`fas fa-chevron-${isExpanded ? 'up' : 'down'} ml-1 text-xs`}></i>
          </button>
        )}
      </div>

      {/* Primary Actions */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {primaryActions.map((action) => (
          <button
            key={`${action.type}-${action.subtype}`}
            onClick={() => onActionClick(action.type, action.subtype)}
            className={`flex flex-col items-center justify-center p-4 rounded-lg transition-colors duration-200 ${action.color}`}
          >
            <i className={`${action.icon} text-xl mb-2`}></i>
            <span className="text-sm font-medium">{action.label}</span>
          </button>
        ))}
      </div>

      {/* Secondary Actions (Expandable) */}
      {isExpanded && secondaryActions.length > 0 && (
        <div className="mt-4 pt-4 border-t border-gray-100">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {secondaryActions.map((action) => (
              <button
                key={`${action.type}-${action.subtype}`}
                onClick={() => onActionClick(action.type, action.subtype)}
                className={`flex flex-col items-center justify-center p-4 rounded-lg transition-colors duration-200 ${action.color}`}
              >
                <i className={`${action.icon} text-xl mb-2`}></i>
                <span className="text-sm font-medium">{action.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Additional Actions */}
      <div className="mt-4 pt-4 border-t border-gray-100">
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => onActionClick('document', 'document_uploaded')}
            className="flex items-center px-3 py-2 text-sm text-gray-600 hover:text-gray-800 hover:bg-gray-50 rounded-md transition-colors"
          >
            <i className="fas fa-file-alt mr-2"></i>
            Upload Document
          </button>
          {canReassignLead && (
            <button
              onClick={() => onActionClick('assignment', 'lead_reassigned')}
              className="flex items-center px-3 py-2 text-sm text-gray-600 hover:text-gray-800 hover:bg-gray-50 rounded-md transition-colors"
            >
              <i className="fas fa-user-plus mr-2"></i>
              Reassign Lead
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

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
  
  // Check if user can reassign leads (not agents)
  const canReassignLead = profile?.role !== 'agent'

  interface QuickActionItem {
    type: TimelineEventType
    subtype: TimelineEventSubtype
    icon: string
    label: string
    color: string
  }

  const quickActions: QuickActionItem[] = [
    {
      type: 'call',
      subtype: 'outbound_call',
      icon: 'fas fa-phone',
      label: 'Call',
      color: 'bg-primary text-white hover:bg-primary-dark'
    },
    {
      type: 'email',
      subtype: 'email_sent',
      icon: 'fas fa-envelope',
      label: 'Email',
      color: 'bg-success text-white hover:bg-success-dark'
    },
    {
      type: 'task',
      subtype: 'task_created',
      icon: 'fas fa-tasks',
      label: 'Task',
      color: 'bg-primary text-white hover:bg-primary-dark'
    }
  ]

  const primaryActions = quickActions
  const secondaryActions: QuickActionItem[] = []

  return (
    <div className={`bg-white rounded-lg ${className}`}>
      {/* Quick Actions Header */}
      <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
        <h3 className="text-lg font-semibold text-gray-900 flex items-center">
          <i className="fas fa-bolt text-primary mr-2"></i>
          Quick Actions
        </h3>
      </div>

      {/* Actions Row */}
      <div className="px-6 py-4 flex items-center gap-3 overflow-x-auto">
        {/* Primary Actions - Colored Buttons */}
        <button
          onClick={() => onActionClick('call', 'outbound_call')}
          className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors duration-200 font-medium whitespace-nowrap"
        >
          <i className="fas fa-phone"></i>
          Call
        </button>

        <button
          onClick={() => onActionClick('email', 'email_sent')}
          className="flex items-center gap-2 px-4 py-2 bg-success text-white rounded-lg hover:bg-success-dark transition-colors duration-200 font-medium whitespace-nowrap"
        >
          <i className="fas fa-envelope"></i>
          Send Email
        </button>

        <button
          onClick={() => onActionClick('task', 'task_created')}
          className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors duration-200 font-medium whitespace-nowrap"
        >
          <i className="fas fa-tasks"></i>
          Task
        </button>

        {/* Divider */}
        <div className="h-8 w-px bg-gray-300"></div>

        {/* Secondary Actions - White/Light Buttons */}
        {canReassignLead && (
          <button
            onClick={() => onActionClick('assignment', 'lead_reassigned')}
            className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors duration-200 font-medium whitespace-nowrap"
          >
            <i className="fas fa-user-plus"></i>
            Convert
          </button>
        )}

        <button
          onClick={() => onActionClick('document', 'document_uploaded')}
          className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors duration-200 font-medium whitespace-nowrap"
        >
          <i className="fas fa-file-alt"></i>
          Upload Document
        </button>

        <button
          onClick={() => onActionClick('document', 'document_uploaded')}
          className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors duration-200 font-medium whitespace-nowrap"
        >
          <i className="fab fa-whatsapp"></i>
          WhatsApp Message
          <i className="fas fa-chevron-down text-xs"></i>
        </button>

        {/* More Options */}
        <button
          className="flex items-center justify-center w-10 h-10 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors duration-200"
          title="More options"
        >
          <i className="fas fa-ellipsis-h"></i>
        </button>
      </div>
    </div>
  )
}

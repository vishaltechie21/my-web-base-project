import React from 'react'
import { formatDate } from '../../utils/dateFormat'

interface EmployeeTimelineEventProps {
  event: {
    id: string
    type: 'created' | 'joined' | 'attendance' | 'leave' | 'kpi' | 'appraisal' | 'document' | 'task_assigned' | 'task_completed'
    title: string
    description: string
    date: string
    metadata?: Record<string, unknown>
  }
  showAbsoluteTime?: boolean
  className?: string
}

export default function EmployeeTimelineEvent({
  event,
  showAbsoluteTime = true,
  className = ''
}: EmployeeTimelineEventProps) {
  const formatRelativeDate = (dateString: string): string => {
    const date = new Date(dateString)
    const now = new Date()
    const diffInMs = now.getTime() - date.getTime()
    const diffInMinutes = Math.floor(diffInMs / (1000 * 60))
    const diffInHours = Math.floor(diffInMs / (1000 * 60 * 60))
    const diffInDays = Math.floor(diffInMs / (1000 * 60 * 60 * 24))

    // Less than 1 minute
    if (diffInMinutes < 1) {
      return 'Just now'
    }
    // Less than 1 hour
    else if (diffInMinutes < 60) {
      return `${diffInMinutes}m ago`
    }
    // Less than 24 hours
    else if (diffInHours < 24) {
      return `${diffInHours}h ago`
    }
    // Yesterday
    else if (diffInDays === 1) {
      return 'Yesterday'
    }
    // Less than 7 days
    else if (diffInDays < 7) {
      return `${diffInDays}d ago`
    }
    // More than a week - show full date
    else {
      const formattedDate = formatDate(date)
      const time = date.toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit'
      })
      return `${formattedDate} ${time}`
    }
  }

  const formatDetailedTime = (dateString: string) => {
    const date = new Date(dateString)
    return date.toLocaleString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    })
  }

  const formatTimeWithAMPM = (dateString: string) => {
    const date = new Date(dateString)
    return date.toLocaleString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    })
  }

  const getEventIcon = (type: typeof event.type) => {
    switch (type) {
      case 'created':
        return 'fa-user-plus'
      case 'joined':
        return 'fa-calendar-check'
      case 'attendance':
        return 'fa-clock'
      case 'leave':
        return 'fa-calendar-times'
      case 'kpi':
        return 'fa-chart-line'
      case 'appraisal':
        return 'fa-star'
      case 'document':
        return 'fa-file-alt'
      case 'task_assigned':
        return 'fa-clipboard-list'
      case 'task_completed':
        return 'fa-check-double'
      default:
        return 'fa-circle'
    }
  }

  const getEventColor = (type: typeof event.type) => {
    switch (type) {
      case 'created':
        return 'text-success'
      case 'joined':
        return 'text-primary'
      case 'attendance':
        return 'text-primary'
      case 'leave':
        return 'text-warning'
      case 'kpi':
        return 'text-info'
      case 'appraisal':
        return 'text-primary'
      case 'document':
        return 'text-gray-500'
      case 'task_assigned':
        return 'text-primary'
      case 'task_completed':
        return 'text-success'
      default:
        return 'text-gray-500'
    }
  }

  const getEventBgColor = (type: typeof event.type) => {
    switch (type) {
      case 'created':
        return 'bg-success-light'
      case 'joined':
        return 'bg-primary-light'
      case 'attendance':
        return 'bg-primary-light'
      case 'leave':
        return 'bg-warning-light'
      case 'kpi':
        return 'bg-info-light'
      case 'appraisal':
        return 'bg-primary-light'
      case 'document':
        return 'bg-gray-100'
      case 'task_assigned':
        return 'bg-primary-light'
      case 'task_completed':
        return 'bg-success-light'
      default:
        return 'bg-gray-100'
    }
  }

  return (
    <div className={`relative ${className}`}>
      {/* Timeline Line */}
      <div className="absolute left-6 top-12 w-0.5 h-full bg-gray-200"></div>

      {/* Event Content */}
      <div className="flex items-start space-x-4 pb-6">
        {/* Timeline Icon */}
        <div className={`flex-shrink-0 w-12 h-12 rounded-full ${getEventBgColor(event.type)} flex items-center justify-center relative z-10`}>
          <i className={`fas ${getEventIcon(event.type)} ${getEventColor(event.type)} text-lg`}></i>
        </div>

        {/* Event Details */}
        <div className="flex-1 min-w-0 bg-white rounded-lg border p-4 shadow-sm transition-all duration-300 border-gray-200">
          {/* Header */}
          <div className="flex items-center justify-between mb-2">
            <h4 className="text-sm font-semibold text-gray-900">{event.title}</h4>
            <div className="flex items-center space-x-3">
              {/* Creation Time Display */}
              <div className="flex items-center space-x-1 bg-gray-50 px-2 py-1 rounded-md">
                <i className="fas fa-clock text-gray-400 text-xs"></i>
                <span className="text-xs text-gray-500">Created:</span>
                <span className="text-xs text-gray-700 font-medium">
                  {showAbsoluteTime ? formatDetailedTime(event.date) : `${formatRelativeDate(event.date)} (${formatTimeWithAMPM(event.date)})`}
                </span>
                {!showAbsoluteTime && (
                  <span
                    className="text-xs text-gray-400 cursor-help ml-1"
                    title={`Full timestamp: ${formatDetailedTime(event.date)}`}
                  >
                    <i className="fas fa-info-circle"></i>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Description */}
          {event.description && (
            <div className="mb-3">
              <p className="text-sm text-gray-700 leading-relaxed inline break-words ">{event.description}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}


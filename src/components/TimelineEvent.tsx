import React, { useState, useEffect, useRef } from 'react'
import type { TimelineEvent as TimelineEventType, TimelineNote } from '../types/timeline'
import { timelineService } from '../services/timelineService'
import { useProfile } from '../hooks/useProfile'
import Swal from 'sweetalert2'
import { formatDate } from '../utils/dateFormat'

interface TimelineEventProps {
  event: TimelineEventType
  className?: string
  onNoteAdded?: (eventId: string, note: Partial<TimelineNote>) => void
  onNoteUpdated?: (noteId: string, updatedNote: Partial<TimelineNote>) => void
  showAbsoluteTime?: boolean
  allowAddNote?: boolean
  showDescriptionDiff?: boolean
  onViewInteraction?: (eventId: string) => void
  isHighlighted?: boolean
}

export default function TimelineEvent({ event, className = '', onNoteAdded, onNoteUpdated, showAbsoluteTime = false, allowAddNote = true, showDescriptionDiff = false, onViewInteraction, isHighlighted = false }: TimelineEventProps) {
  const { data: currentUser } = useProfile()
  const [showAddNote, setShowAddNote] = useState(false)
  const [newNote, setNewNote] = useState('')
  const [isAddingNote, setIsAddingNote] = useState(false)
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null)
  const [editNoteContent, setEditNoteContent] = useState('')
  const [isUpdatingNote, setIsUpdatingNote] = useState(false)
  const [expandedNotes, setExpandedNotes] = useState<Record<string, boolean>>({})
  const defaultGuardMessage = 'Please save or cancel your changes before continuing.'
  const [editingGuard, setEditingGuard] = useState<{ disabled: boolean; message: string; source: string; timelineEventId: string | null }>({
    disabled: false,
    message: defaultGuardMessage,
    source: 'lead',
    timelineEventId: null
  })

  // Check if current user can edit a note (only the author can edit)
  const canEditNote = (note: TimelineNote) => {
    if (!currentUser) return false

    // Check if current user is the author of the note
    return note.author?.id === currentUser.id || note.created_by === currentUser.id
  }

  const getEventIcon = (eventType: string, eventSubtype?: string) => {
    switch (eventType) {
      case 'call':
        return eventSubtype === 'inbound_call' ? 'fas fa-phone' : 'fas fa-phone'
      case 'email':
        return eventSubtype === 'email_sent' ? 'fas fa-envelope' : 'fas fa-envelope-open'
      case 'meeting':
        return 'fas fa-calendar-alt'
      case 'status_change':
        return 'fas fa-exchange-alt'
      case 'task':
        return 'fas fa-tasks'
      case 'document':
        return 'fas fa-file-alt'
      case 'assignment':
        return 'fas fa-user-plus'
      default:
        return 'fas fa-circle'
    }
  }

  const getEventColor = (eventType: string) => {
    switch (eventType) {
      case 'call':
        return 'text-primary'
      case 'email':
        return 'text-success'
      case 'meeting':
        return 'text-warning'
      case 'status_change':
        return 'text-error'
      case 'task':
        return 'text-white'
      case 'document':
        return 'text-gray-500'
      case 'assignment':
        return 'text-warning'
      default:
        return 'text-gray-500'
    }
  }

  const getEventBgColor = (eventType: string) => {
    switch (eventType) {
      case 'call':
        return 'bg-primary-light'
      case 'email':
        return 'bg-success-light'
      case 'meeting':
        return 'bg-warning-light'
      case 'status_change':
        return 'bg-error-light'
      case 'task':
        return 'bg-primary'
      case 'document':
        return 'bg-gray-100'
      case 'assignment':
        return 'bg-warning-light'
      default:
        return 'bg-gray-100'
    }
  }

  useEffect(() => {
    const handler = (event: Event) => {
      const customEvent = event as CustomEvent<{ disabled?: boolean; message?: string; source?: string; timelineEventId?: string | null }>
      const disabled = Boolean(customEvent.detail?.disabled)
      const message = customEvent.detail?.message?.trim() || defaultGuardMessage
      const source = customEvent.detail?.source || 'lead'
      const timelineEventId = typeof customEvent.detail?.timelineEventId === 'string' ? customEvent.detail?.timelineEventId : null
      setEditingGuard({ disabled, message, source, timelineEventId })
    }

    window.addEventListener('lead-profile-edit-state-change', handler as EventListener)

    return () => {
      window.removeEventListener('lead-profile-edit-state-change', handler as EventListener)
    }
  }, [defaultGuardMessage])

  const guardBlocksTimeline = editingGuard.disabled && (editingGuard.source !== 'timeline' || editingGuard.timelineEventId !== event.id)

  const shouldBlockTimelineAction = async () => {
    if (!guardBlocksTimeline) {
      return false
    }

    await Swal.fire({
      title: 'Finish Editing',
      text: editingGuard.message || defaultGuardMessage,
      icon: 'info',
      confirmButtonText: 'OK'
    })
    return true
  }

  useEffect(() => {
    const active = showAddNote || editingNoteId !== null
    window.dispatchEvent(
      new CustomEvent('timeline-note-edit-state-change', {
        detail: {
          disabled: active,
          message: 'Please save or cancel the timeline note before continuing.',
          eventId: active ? event.id : null
        }
      })
    )
  }, [showAddNote, editingNoteId, event.id])

  useEffect(() => {
    return () => {
      window.dispatchEvent(
        new CustomEvent('timeline-note-edit-state-change', {
          detail: { disabled: false, eventId: null }
        })
      )
    }
  }, [])

  const getOutcomeColor = (outcome?: string) => {
    switch (outcome) {
      case 'interested':
        return 'text-success'
      case 'not_interested':
        return 'text-error'
      case 'callback_requested':
        return 'text-primary'
      case 'completed':
        return 'text-success'
      case 'no_response':
        return 'text-gray-500'
      case 'wrong_number':
        return 'text-error'
      case 'busy':
        return 'text-warning'
      case 'missed':
        return 'text-warning'
      default:
        return 'text-gray-500'
    }
  }

  const formatDuration = (seconds?: number) => {
    if (!seconds) return ''
    const minutes = Math.floor(seconds / 60)
    const remainingSeconds = seconds % 60
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`
  }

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
    const formattedDate = formatDate(date)
    const time = date.toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    })
    const weekday = date.toLocaleDateString('en-GB', { weekday: 'short' })
    return `${weekday}, ${formattedDate}, ${time}`
  }

  const formatTimeWithAMPM = (dateString: string) => {
    const date = new Date(dateString)
    return date.toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    })
  }

  const handleAddNote = async () => {
    if (await shouldBlockTimelineAction()) return
    if (!newNote.trim()) return

    setIsAddingNote(true)
    try {
      // Use the database function to add the note (gets created_by from auth context)
      const noteId = await timelineService.addTimelineNote({
        event_id: event.id,
        content: newNote.trim(),
        is_private: false
      })

      if (!noteId) {
        console.error('Error adding note: No note ID returned')
        alert('Failed to add note')
        return
      }

      // Note was created successfully, dispatch custom event for immediate update
      window.dispatchEvent(new CustomEvent('timelineNoteAdded', {
        detail: {
          eventId: event.id,
          noteId: noteId,
          leadId: event.lead_id
        }
      }))
      setExpandedNotes(prev => ({ ...prev, [noteId]: true }))

      // Notify parent component about the new note
      if (onNoteAdded) {
        onNoteAdded(event.id, { id: noteId, content: newNote.trim() })
      }

      // Clear form and close
      setNewNote('')
      setShowAddNote(false)

      console.log('Note added successfully with ID:', noteId)
    } catch (error) {
      console.error('Error adding note:', error)
      alert('Failed to add note. Please try again.')
    } finally {
      setIsAddingNote(false)
    }
  }

  const handleEditNote = (note: TimelineNote) => {
    if (guardBlocksTimeline) {
      void Swal.fire({
        title: 'Finish Editing',
        text: editingGuard.message || defaultGuardMessage,
        icon: 'info',
        confirmButtonText: 'OK'
      })
      return
    }
    // Security check: Only allow the note author to edit
    if (!canEditNote(note)) {
      alert('You can only edit your own notes.')
      return
    }

    setEditingNoteId(note.id)
    setEditNoteContent(note.content)
    setExpandedNotes(prev => ({ ...prev, [note.id]: true }))
  }

  const handleUpdateNote = async (noteId: string) => {
    if (await shouldBlockTimelineAction()) return
    if (!editNoteContent.trim()) return

    // Security check: Only allow the note author to update
    const noteToUpdate = event.notes?.find(note => note.id === noteId)
    if (!noteToUpdate || !canEditNote(noteToUpdate)) {
      alert('You can only edit your own notes.')
      return
    }

    setIsUpdatingNote(true)
    try {
      await timelineService.updateTimelineNote(noteId, {
        content: editNoteContent.trim(),
        updated_at: new Date().toISOString()
      })

      // Dispatch custom event for immediate update
      window.dispatchEvent(new CustomEvent('timelineNoteUpdated', {
        detail: {
          noteId: noteId,
          leadId: event.lead_id
        }
      }))

      // Clear editing state
      setEditingNoteId(null)
      setEditNoteContent('')

      // Notify parent to refresh
      if (onNoteUpdated) {
        onNoteUpdated(noteId, { id: noteId, content: editNoteContent.trim() })
      } else if (onNoteAdded) {
        // Fallback to onNoteAdded to trigger refresh
        onNoteAdded(event.id, { id: noteId, content: editNoteContent.trim() })
      }

      console.log('Note updated successfully')
    } catch (error) {
      console.error('Error updating note:', error)
      alert('Failed to update note. Please try again.')
    } finally {
      setIsUpdatingNote(false)
    }
  }

  const handleCancelEdit = () => {
    if (guardBlocksTimeline) {
      void Swal.fire({
        title: 'Finish Editing',
        text: editingGuard.message || defaultGuardMessage,
        icon: 'info',
        confirmButtonText: 'OK'
      })
      return
    }
    setEditingNoteId(null)
    setEditNoteContent('')
  }

  const toggleNoteVisibility = (noteId: string) => {
    setExpandedNotes(prev => ({
      ...prev,
      [noteId]: !prev[noteId]
    }))
  }

  const formatNoteDate = (dateString: string) => {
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
      return formatDate(date)
    }
  }

  // Format dates in note content from YYYY-MM-DD to DD/MM/YYYY
  const formatDatesInNoteContent = (content: string): string => {
    if (!content) return content
    
    // Match YYYY-MM-DD format (standalone or followed by space, newline, colon, end of string, or T for datetime)
    const datePattern = /(\d{4})-(\d{2})-(\d{2})(?=\s|$|\n|:|T|\.)/g
    
    return content.replace(datePattern, (match) => {
      const [year, month, day] = match.split('-')
      return `${day}/${month}/${year}`
    })
  }

  // Check if event has description changes in metadata
  const hasDescriptionChanges = event.metadata && typeof event.metadata === 'object' && 'old_description' in event.metadata && 'new_description' in event.metadata

  // Ref for scrolling to highlighted event
  const eventRef = useRef<HTMLDivElement>(null)

  // Scroll to event when highlighted
  useEffect(() => {
    if (isHighlighted && eventRef.current) {
      setTimeout(() => {
        eventRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }, 100)
    }
  }, [isHighlighted])

  return (
    <div ref={eventRef} className={`relative ${className}`}>
      {/* Timeline Line */}
      <div className="absolute left-6 top-12 w-0.5 h-full bg-gray-200"></div>

      {/* Event Content */}
      <div className="flex items-start space-x-4 pb-6">
        {/* Timeline Icon */}
        <div className={`flex-shrink-0 w-12 h-12 rounded-full ${getEventBgColor(event.event_type)} flex items-center justify-center relative z-10`}>
          <i className={`${getEventIcon(event.event_type, event.event_subtype)} ${getEventColor(event.event_type)} text-lg`}></i>
        </div>

        {/* Event Details */}
        <div className={`flex-1 min-w-0 bg-white rounded-lg border p-4 shadow-sm transition-all duration-300 ${isHighlighted ? 'border-primary shadow-lg ring-2 ring-primary ring-opacity-50' : 'border-gray-200'
          }`}>
          {/* Header */}
          <div className="flex items-center justify-between mb-2">
            <h4 className="text-sm font-semibold text-gray-900">{event.title}</h4>
            <div className="flex items-center space-x-3">
              {/* Creation Time Display */}
              <div className="flex items-center space-x-1 bg-gray-50 px-2 py-1 rounded-md">
                <i className="fas fa-clock text-gray-400 text-xs"></i>
                <span className="text-xs text-gray-500">Created:</span>
                <span className="text-xs text-gray-700 font-medium">
                  {showAbsoluteTime ? formatDetailedTime(event.event_date) : `${formatRelativeDate(event.event_date)} (${formatTimeWithAMPM(event.event_date)})`}
                </span>
                {!showAbsoluteTime && (
                  <span
                    className="text-xs text-gray-400 cursor-help ml-1"
                    title={`Full timestamp: ${formatDetailedTime(event.event_date)}`}
                  >
                    <i className="fas fa-info-circle"></i>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Agent Information */}
          {event.agent && (
            <div className="flex items-center mb-2">
              <i className="fas fa-user text-gray-400 text-xs mr-2"></i>
              <span className="text-xs text-gray-600">
                by <span className="font-medium text-gray-800">{event.agent.name}</span>
              </span>
            </div>
          )}

          {/* Description */}
          {event.description && !showDescriptionDiff && (
            <div className="mb-3">
              <p className="text-sm text-gray-700 leading-relaxed inline break-words ">{formatDatesInNoteContent(event.description)}</p>
              {hasDescriptionChanges && onViewInteraction && (
                <button
                  onClick={() => onViewInteraction(event.id)}
                  className="ml-2 text-sm text-primary hover:text-primary-dark font-medium underline inline-flex items-center"
                >
                  <i className="fas fa-eye mr-1"></i>
                  View
                </button>
              )}
            </div>
          )}

          {/* Before/After Description - Only show in Interaction tab */}
          {showDescriptionDiff && event.metadata && typeof event.metadata === 'object' && 'old_description' in event.metadata && 'new_description' in event.metadata && (
            <div className="mb-3 space-y-3">
              <div className="bg-red-50 border border-red-200 rounded-lg p-3 overflow-hidden">
                <div className="flex items-center mb-2">
                  <i className="fas fa-arrow-left text-red-500 mr-2"></i>
                  <span className="text-xs font-semibold text-red-700">Before</span>
                </div>
                <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap break-words max-w-full">
                  {(event.metadata as Record<string, unknown>).old_description as string || '(empty)'}
                </p>
              </div>
              <div className="bg-green-50 border border-green-200 rounded-lg p-3 overflow-hidden">
                <div className="flex items-center mb-2">
                  <i className="fas fa-arrow-right text-green-500 mr-2"></i>
                  <span className="text-xs font-semibold text-green-700">After</span>
                </div>
                <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap break-words max-w-full">
                  {(event.metadata as Record<string, unknown>).new_description as string || '(empty)'}
                </p>
              </div>
            </div>
          )}

          {/* Notes Section */}
          <div className="mb-3">
            {/* Existing Notes */}
            {event.notes && event.notes.length > 0 && (
              <div className="space-y-2 mb-3">
                {event.notes.map((note) => (
                  <div key={note.id} className="bg-gray-50 rounded-lg p-3 border-l-4 border-gray-300">
                    <div className="flex items-start justify-between mb-1">
                      <div className="flex items-center text-xs text-gray-500">
                        <i className="fas fa-sticky-note mr-1"></i>
                        <span>Note by {note.author?.name || 'Unknown'}</span>
                      </div>
                      <div className="flex items-center space-x-2">
                        <span
                          className="text-xs text-gray-500 font-medium"
                          title={formatDetailedTime(note.created_at)}
                        >
                          {showAbsoluteTime ? formatDetailedTime(note.created_at) : formatNoteDate(note.created_at)}
                        </span>
                        {/* Edit button - only show for note author */}
                        {canEditNote(note) && (
                          <button
                            onClick={() => handleEditNote(note)}
                            disabled={guardBlocksTimeline}
                            aria-disabled={guardBlocksTimeline}
                            className={`text-xs transition-colors p-1 ${guardBlocksTimeline ? 'text-gray-300 cursor-not-allowed' : 'text-gray-400 hover:text-primary'}`}
                            title="Edit note"
                          >
                            <i className="fas fa-edit"></i>
                          </button>
                        )}
                      </div>
                    </div>

                    {editingNoteId === note.id ? (
                      // Edit form
                      <div className="mt-2">
                        <textarea
                          value={editNoteContent}
                          onChange={(e) => setEditNoteContent(e.target.value)}
                        className="w-full p-2 border border-gray-300 rounded-md text-sm resize-none focus:ring-2 focus:ring-primary focus:border-primary disabled:opacity-50"
                          rows={3}
                        disabled={guardBlocksTimeline}
                        />
                        <div className="flex items-center justify-end space-x-2 mt-2">
                          <button
                            onClick={handleCancelEdit}
                          className="px-3 py-1 text-sm text-gray-600 hover:text-gray-800 transition-colors disabled:opacity-50"
                          disabled={isUpdatingNote || guardBlocksTimeline}
                          >
                            Cancel
                          </button>
                          <button
                            onClick={() => handleUpdateNote(note.id)}
                          disabled={!editNoteContent.trim() || isUpdatingNote || guardBlocksTimeline}
                            className="px-3 py-1 text-sm bg-primary text-white rounded-md hover:bg-primary-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
                          >
                            {isUpdatingNote ? (
                              <>
                                <i className="fas fa-spinner fa-spin mr-1"></i>
                                Updating...
                              </>
                            ) : (
                              <>
                                <i className="fas fa-save mr-1"></i>
                                Update
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    ) : (
                      // Display mode
                      <>
                        {expandedNotes[note.id] ? (
                          <div className="mt-2 space-y-2">
                            <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap">
                              {formatDatesInNoteContent(note.content)}
                            </p>
                            <button
                              type="button"
                              onClick={() => toggleNoteVisibility(note.id)}
                              className="text-xs font-medium text-primary hover:text-primary-dark inline-flex items-center"
                            >
                              <i className="fas fa-eye-slash mr-1"></i>
                              Hide Note
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => toggleNoteVisibility(note.id)}
                            className="text-xs font-medium text-primary hover:text-primary-dark inline-flex items-center mt-2"
                          >
                            <i className="fas fa-eye mr-1"></i>
                            View Note
                          </button>
                        )}
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Add Note Button - Only show if allowAddNote prop is true */}
            {allowAddNote && (
              <div className="flex items-center">
                <button
                  onClick={async () => {
                    if (await shouldBlockTimelineAction()) return
                    setShowAddNote(!showAddNote)
                  }}
                  disabled={guardBlocksTimeline}
                  aria-disabled={guardBlocksTimeline}
                  className={`text-sm px-2 py-1 rounded-md transition-colors flex items-center ${guardBlocksTimeline ? 'text-gray-300 cursor-not-allowed' : 'text-gray-600 hover:text-gray-800 hover:bg-gray-50'}`}
                >
                  <i className="fas fa-plus mr-1"></i>
                  Add Note
                  <i className="fas fa-chevron-down ml-1 text-xs"></i>
                </button>
              </div>
            )}

            {/* Add Note Form */}
            {showAddNote && (
              <div className="mt-3 p-3 bg-gray-50 rounded-lg border">
                <textarea
                  value={newNote}
                  onChange={(e) => setNewNote(e.target.value)}
                  placeholder="Add a note about this event..."
                  className="w-full p-2 border border-gray-300 rounded-md text-sm resize-none focus:ring-2 focus:ring-primary focus:border-primary disabled:opacity-50"
                  rows={3}
                  disabled={guardBlocksTimeline}
                />
                <div className="flex items-center justify-end space-x-2 mt-2">
                  <button
                    onClick={() => {
                      setShowAddNote(false)
                      setNewNote('')
                    }}
                    className="px-3 py-1 text-sm text-gray-600 hover:text-gray-800 transition-colors disabled:opacity-50"
                    disabled={guardBlocksTimeline || isAddingNote}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleAddNote}
                    disabled={!newNote.trim() || isAddingNote || guardBlocksTimeline}
                    className="px-3 py-1 text-sm bg-primary text-white rounded-md hover:bg-primary-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
                  >
                    {isAddingNote ? (
                      <>
                        <i className="fas fa-spinner fa-spin mr-1"></i>
                        Adding...
                      </>
                    ) : (
                      <>
                        <i className="fas fa-save mr-1"></i>
                        Add Note
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Metadata Row */}
          <div className="flex items-center space-x-4 text-xs text-gray-500">
            {/* Duration for calls/meetings */}
            {event.duration && (event.event_type === 'call' || event.event_type === 'meeting') && (
              <div className="flex items-center">
                <i className="fas fa-clock mr-1"></i>
                <span>{formatDuration(event.duration)}</span>
              </div>
            )}

            {/* Outcome */}
            {event.outcome && (
              <div className={`flex items-center ${getOutcomeColor(event.outcome)}`}>
                <i className="fas fa-flag mr-1"></i>
                <span className="font-medium">{event.outcome.replace('_', ' ')}</span>
              </div>
            )}

            {/* Priority */}
            {event.priority && event.priority !== 'normal' && (
              <div className={`flex items-center ${event.priority === 'high' ? 'text-error' :
                  event.priority === 'urgent' ? 'text-error' :
                    event.priority === 'low' ? 'text-gray-500' : 'text-gray-500'
                }`}>
                <i className="fas fa-exclamation-circle mr-1"></i>
                <span className="font-medium">{event.priority}</span>
              </div>
            )}

            {/* Private indicator */}
            {event.is_private && (
              <div className="flex items-center text-gray-500">
                <i className="fas fa-lock mr-1"></i>
                <span>Private</span>
              </div>
            )}

            {/* Attachments */}
            {event.attachments && event.attachments.length > 0 && (
              <div className="flex items-center text-gray-500">
                <i className="fas fa-paperclip mr-1"></i>
                <span>{event.attachments.length} attachment{event.attachments.length > 1 ? 's' : ''}</span>
              </div>
            )}
          </div>

          {/* Recording URL */}
          {event.recording_url && (
            <div className="mt-3 pt-3 border-t border-gray-100">
              <a
                href={event.recording_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center text-sm text-primary hover:text-primary-dark"
              >
                <i className="fas fa-play mr-2"></i>
                Listen to recording
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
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
    return note.author?.id === currentUser.id || note.created_by === currentUser.id
  }

  const getEventIcon = (eventType: string, eventSubtype?: string) => {
    switch (eventType) {
      case 'call': return 'fas fa-phone'
      case 'email': return 'fas fa-envelope'
      case 'meeting': return 'fas fa-calendar-alt'
      case 'status_change': return 'fas fa-exchange-alt'
      case 'task': return 'fas fa-tasks'
      case 'document': return 'fas fa-file-alt'
      case 'assignment': return 'fas fa-user-plus'
      default: return 'fas fa-circle'
    }
  }

  const getEventColor = (eventType: string) => {
    switch (eventType) {
      case 'call': return 'text-emerald-600'
      case 'email': return 'text-teal-600'
      case 'meeting': return 'text-amber-600'
      case 'status_change': return 'text-rose-600'
      case 'task': return 'text-emerald-600'
      case 'document': return 'text-neutral-500'
      case 'assignment': return 'text-emerald-600'
      default: return 'text-neutral-500'
    }
  }

  const getEventBgColor = (eventType: string) => {
    switch (eventType) {
      case 'call': return 'bg-emerald-50'
      case 'email': return 'bg-teal-50'
      case 'meeting': return 'bg-amber-50'
      case 'status_change': return 'bg-rose-50'
      case 'task': return 'bg-emerald-50'
      case 'document': return 'bg-neutral-50'
      case 'assignment': return 'bg-emerald-50'
      default: return 'bg-neutral-50'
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
    return () => window.removeEventListener('lead-profile-edit-state-change', handler as EventListener)
  }, [defaultGuardMessage])

  const guardBlocksTimeline = editingGuard.disabled && (editingGuard.source !== 'timeline' || editingGuard.timelineEventId !== event.id)

  const shouldBlockTimelineAction = async () => {
    if (!guardBlocksTimeline) return false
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

  const formatRelativeDate = (dateString: string): string => {
    const date = new Date(dateString)
    const now = new Date()
    const diffInMs = now.getTime() - date.getTime()
    const diffInMinutes = Math.floor(diffInMs / (1000 * 60))
    const diffInHours = Math.floor(diffInMs / (1000 * 60 * 60))
    const diffInDays = Math.floor(diffInMs / (1000 * 60 * 60 * 24))

    if (diffInMinutes < 1) return 'Just now'
    if (diffInMinutes < 60) return `${diffInMinutes}m ago`
    if (diffInHours < 24) return `${diffInHours}h ago`
    if (diffInDays === 1) return 'Yesterday'
    if (diffInDays < 7) return `${diffInDays}d ago`
    return formatDate(date)
  }

  const handleAddNote = async () => {
    if (await shouldBlockTimelineAction()) return
    if (!newNote.trim()) return
    setIsAddingNote(true)
    try {
      const noteId = await timelineService.addTimelineNote({
        event_id: event.id,
        content: newNote.trim(),
        is_private: false
      })
      if (noteId) {
        window.dispatchEvent(new CustomEvent('timelineNoteAdded', {
          detail: { eventId: event.id, noteId: noteId, leadId: event.lead_id }
        }))
        setExpandedNotes(prev => ({ ...prev, [noteId]: true }))
        if (onNoteAdded) onNoteAdded(event.id, { id: noteId, content: newNote.trim() })
        setNewNote('')
        setShowAddNote(false)
      }
    } catch (error) {
      console.error('Error adding note:', error)
    } finally {
      setIsAddingNote(false)
    }
  }

  const eventRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (isHighlighted && eventRef.current) {
      setTimeout(() => {
        eventRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }, 100)
    }
  }, [isHighlighted])

  return (
    <div ref={eventRef} className={`relative pl-12 pb-12 last:pb-0 ${className}`}>
      {/* Connector Line */}
      <div className="absolute left-6 top-0 bottom-0 w-0.5 bg-neutral-100 -translate-x-1/2 group-last:bottom-auto"></div>
      
      {/* Icon Node */}
      <div className={`absolute left-0 top-0 w-12 h-12 rounded-[1.25rem] ${getEventBgColor(event.event_type)} flex items-center justify-center border-4 border-white shadow-lg shadow-emerald-900/5 z-10`}>
        <i className={`${getEventIcon(event.event_type)} ${getEventColor(event.event_type)} text-base`}></i>
      </div>

      {/* Event Card */}
      <div className={`bg-white rounded-[2rem] p-8 border transition-all duration-500 ${
        isHighlighted ? 'border-emerald-500 shadow-2xl shadow-emerald-500/10 ring-1 ring-emerald-500/20 scale-[1.02]' : 'border-neutral-100 hover:shadow-xl hover:shadow-emerald-900/5 hover:-translate-y-1'
      }`}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <div>
            <h4 className="text-xl font-black text-neutral-900 tracking-tight leading-none mb-2">
              {event.title}
            </h4>
            {event.agent && (
              <div className="flex items-center text-xs font-bold text-neutral-400">
                <i className="fas fa-user-circle mr-2"></i>
                <span className="uppercase tracking-widest">{event.agent.name}</span>
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <div className="px-4 py-2 bg-neutral-50 rounded-2xl border border-neutral-100 flex items-center gap-3">
              <i className="far fa-clock text-emerald-500 text-[10px]"></i>
              <span className="text-[10px] font-black text-neutral-500 uppercase tracking-widest">
                {showAbsoluteTime ? new Date(event.event_date).toLocaleString() : formatRelativeDate(event.event_date)}
              </span>
            </div>
          </div>
        </div>

        {event.description && !showDescriptionDiff && (
          <div className="bg-neutral-50/50 rounded-2xl p-6 border border-neutral-100 mb-6">
            <p className="text-base font-bold text-neutral-700 leading-relaxed break-words">
              {event.description}
            </p>
          </div>
        )}

        {/* Action Controls */}
        <div className="flex items-center gap-4">
          {allowAddNote && (
            <button
              onClick={() => setShowAddNote(!showAddNote)}
              className="px-4 py-2 text-xs font-black text-emerald-600 hover:bg-emerald-50 rounded-xl transition-all duration-300 flex items-center gap-2"
            >
              <i className="fas fa-plus-circle"></i>
              Add Note
            </button>
          )}
          {event.notes && event.notes.length > 0 && (
            <div className="px-3 py-1 bg-neutral-50 text-neutral-400 rounded-lg text-[10px] font-black uppercase tracking-tighter">
              {event.notes.length} Notes
            </div>
          )}
        </div>

        {/* Add Note Input Area */}
        {showAddNote && (
          <div className="mt-6 bg-emerald-50/30 rounded-3xl p-6 border border-emerald-100 animate-in fade-in slide-in-from-top-4 duration-300">
            <textarea
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
              placeholder="Type your note here..."
              className="w-full bg-white p-4 rounded-2xl border border-emerald-100 text-sm font-bold text-neutral-800 placeholder-neutral-400 focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-500 outline-none min-h-[100px] transition-all"
            />
            <div className="flex justify-end gap-3 mt-4">
              <button
                onClick={() => setShowAddNote(false)}
                className="px-4 py-2 text-xs font-black text-neutral-400 hover:text-neutral-600"
              >
                Cancel
              </button>
              <button
                onClick={handleAddNote}
                disabled={!newNote.trim() || isAddingNote}
                className="px-6 py-2 bg-emerald-600 text-white rounded-xl text-xs font-black shadow-lg shadow-emerald-200 hover:bg-emerald-700 disabled:opacity-50 transition-all"
              >
                {isAddingNote ? 'Saving...' : 'Save Note'}
              </button>
            </div>
          </div>
        )}

        {/* Render Notes */}
        {event.notes && event.notes.length > 0 && (
          <div className="mt-8 space-y-4">
            {event.notes.map((note) => (
              <div key={note.id} className="bg-white rounded-2xl p-5 border border-neutral-100 shadow-sm relative overflow-hidden group/note">
                <div className="absolute left-0 top-0 bottom-0 w-1 bg-emerald-500 opacity-20"></div>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 bg-emerald-50 rounded-lg flex items-center justify-center">
                      <i className="fas fa-sticky-note text-[10px] text-emerald-600"></i>
                    </div>
                    <span className="text-xs font-black text-neutral-800 tracking-tight">
                      {note.author?.name || 'Agent'}
                    </span>
                  </div>
                  <span className="text-[10px] font-black text-neutral-400 uppercase tracking-tighter">
                    {formatRelativeDate(note.created_at)}
                  </span>
                </div>
                <p className="text-sm font-bold text-neutral-600 leading-relaxed">
                  {note.content}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

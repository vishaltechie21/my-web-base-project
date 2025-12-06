import React, { useState } from 'react';
import { useTimeline } from '../hooks/useTimeline';
import type { CreateTimelineEventData } from '../services/timelineService';
import type { TimelineEventType, TimelineEventSubtype } from '../types/timeline';
import { formatDate } from '../utils/dateFormat';

interface TimelineProps {
  leadId: string;
}

export function Timeline({ leadId }: TimelineProps) {
  const { events, loading, error, createEvent } = useTimeline(leadId);
  const [showAddEvent, setShowAddEvent] = useState(false);
  const [newEvent, setNewEvent] = useState<Partial<CreateTimelineEventData>>({});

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

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEvent.title || !newEvent.event_type || !newEvent.event_subtype) return;

    try {
      await createEvent({
        lead_id: leadId,
        title: newEvent.title,
        event_type: newEvent.event_type as TimelineEventType,
        event_subtype: newEvent.event_subtype as TimelineEventSubtype,
        description: newEvent.description,
        priority: newEvent.priority || 'normal',
        is_private: newEvent.is_private || false
      });
      setNewEvent({});
      setShowAddEvent(false);
    } catch (error) {
      console.error('Failed to create event:', error);
    }
  };


  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="text-gray-500">Loading timeline...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 bg-error text-white rounded">
        Error: {error}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-semibold text-gray-900">Timeline</h3>
        <button
          onClick={() => setShowAddEvent(true)}
          className="px-4 py-2 bg-primary text-white rounded hover:bg-primary-dark"
        >
          <i className="fas fa-plus mr-2"></i>
          Add Event
        </button>
      </div>

      {showAddEvent && (
        <div className="bg-gray-50 p-4 rounded border">
          <h4 className="font-medium mb-3">Add Timeline Event</h4>
          <form onSubmit={handleCreateEvent} className="space-y-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Title
              </label>
              <input
                type="text"
                value={newEvent.title || ''}
                onChange={(e) => setNewEvent({ ...newEvent, title: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-primary"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Event Type
                </label>
                <select
                  value={newEvent.event_type || ''}
                  onChange={(e) => setNewEvent({ ...newEvent, event_type: e.target.value as TimelineEventType })}
                  className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-primary"
                  required
                >
                  <option value="">Select type</option>
                  <option value="call">Call</option>
                  <option value="email">Email</option>
                  <option value="meeting">Meeting</option>
                  <option value="status_change">Status Change</option>
                  <option value="task">Task</option>
                  <option value="document">Document</option>
                  <option value="assignment">Assignment</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Event Subtype
                </label>
                <select
                  value={newEvent.event_subtype || ''}
                  onChange={(e) => setNewEvent({ ...newEvent, event_subtype: e.target.value as TimelineEventSubtype })}
                  className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-primary"
                  required
                >
                  <option value="">Select subtype</option>
                  <option value="inbound_call">Inbound Call</option>
                  <option value="outbound_call">Outbound Call</option>
                  <option value="email_sent">Email Sent</option>
                  <option value="email_received">Email Received</option>
                  <option value="meeting_scheduled">Meeting Scheduled</option>
                  <option value="meeting_completed">Meeting Completed</option>
                  <option value="status_updated">Status Updated</option>
                  <option value="task_created">Task Created</option>
                  <option value="task_completed">Task Completed</option>
                  <option value="document_uploaded">Document Uploaded</option>
                  <option value="lead_assigned">Lead Assigned</option>
                  <option value="lead_reassigned">Lead Reassigned</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Description
              </label>
              <textarea
                value={newEvent.description || ''}
                onChange={(e) => setNewEvent({ ...newEvent, description: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-primary"
                rows={3}
              />
            </div>

            <div className="flex justify-end space-x-2">
              <button
                type="button"
                onClick={() => setShowAddEvent(false)}
                className="px-4 py-2 text-gray-600 border border-gray-300 rounded hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-primary text-white rounded hover:bg-primary-dark"
              >
                Create Event
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="space-y-4">
        {events.length === 0 ? (
          <div className="text-center py-8 text-gray-500">
            No timeline events yet. Add an event to get started.
          </div>
        ) : (
          events.map((event) => (
            <div key={event.id} className="bg-white border border-gray-200 rounded-lg p-4">
              <div className="flex justify-between items-start mb-2">
                <div>
                  <h4 className="font-medium text-gray-900">{event.title}</h4>
                  <p className="text-sm text-gray-600">
                    {event.event_type} • {event.event_subtype}
                  </p>
                </div>
                <div className="text-right text-sm text-gray-500">
                  <div>{event.agent_name}</div>
                  <div>{event.event_date ? formatDate(event.event_date) : 'No date'}</div>
                </div>
              </div>

              {event.description && (
                <p className="text-gray-700 mb-3">{formatDatesInNoteContent(event.description)}</p>
              )}

              {event.outcome && (
                <div className="mb-3">
                  <span className={`px-2 py-1 rounded text-xs font-medium ${event.outcome === 'successful' ? 'bg-success text-white' :
                      event.outcome === 'unsuccessful' ? 'bg-error text-white' :
                        'bg-warning text-white'
                    }`}>
                    {event.outcome}
                  </span>
                </div>
              )}

              {/* Notes section */}
              <div className="border-t pt-3 mt-3">
                <h5 className="font-medium text-gray-900 mb-2">Notes</h5>
                {event.notes.length === 0 ? (
                  <p className="text-sm text-gray-500">No notes yet</p>
                ) : (
                  <div className="space-y-2">
                    {event.notes.map((note) => (
                      <div key={note.id} className="bg-gray-50 p-3 rounded">
                        <p className="text-sm text-gray-700">{formatDatesInNoteContent(note.content)}</p>
                        <div className="text-xs text-gray-500 mt-1">
                          {note.author.name} • {note.created_at ? formatDate(note.created_at) : 'No date'}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
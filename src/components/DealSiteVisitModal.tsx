import { useState, useEffect } from 'react'
import { supabase } from '../../supabase/lib/supabase'
import Swal from 'sweetalert2'
import { timelineService } from '../services/timelineService'

interface DealSiteVisitModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  leadId: string
  currentSiteVisitData?: {
    date?: string | null
    time?: string | null
    project_interested?: string | null
    number_of_visitor?: number | null
  }
}

// Time slots for selection
const TIME_SLOTS = [
  '09:00 AM', '09:30 AM', '10:00 AM', '10:30 AM',
  '11:00 AM', '11:30 AM', '12:00 PM', '12:30 PM',
  '01:00 PM', '01:30 PM', '02:00 PM', '02:30 PM',
  '03:00 PM', '03:30 PM', '04:00 PM', '04:30 PM',
  '05:00 PM', '05:30 PM', '06:00 PM'
]

export default function DealSiteVisitModal({
  isOpen,
  onClose,
  onSuccess,
  leadId,
  currentSiteVisitData
}: DealSiteVisitModalProps) {
  const [preferredDate, setPreferredDate] = useState('')
  const [preferredTime, setPreferredTime] = useState('')
  const [selectedProperty, setSelectedProperty] = useState('')
  const [numberOfVisitors, setNumberOfVisitors] = useState('1')
  const [availableProperties, setAvailableProperties] = useState<string[]>([])
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    if (isOpen) {
      // Set current values if they exist
      setPreferredDate(currentSiteVisitData?.date || '')
      setPreferredTime(currentSiteVisitData?.time || '')
      setSelectedProperty(currentSiteVisitData?.project_interested || '')
      setNumberOfVisitors(currentSiteVisitData?.number_of_visitor?.toString() || '1')
      
      // Fetch available properties from existing leads/deals
      fetchAvailableProperties()
    }
  }, [isOpen, currentSiteVisitData])

  const fetchAvailableProperties = async () => {
    try {
      const { data, error } = await supabase
        .from('leads')
        .select('project_interested')
        .not('project_interested', 'is', null)
        .neq('project_interested', '')

      if (error) throw error

      // Get unique properties
      const uniqueProperties = [...new Set(data.map(lead => lead.project_interested).filter(Boolean))] as string[]
      setAvailableProperties(uniqueProperties.sort())
    } catch (error) {
      console.error('Error fetching properties:', error)
      // If error, set some default properties
      setAvailableProperties([
        'Maxpine Group',
        'Anugrah Homes',
        'Green Valley',
        'Sunset Residency',
        'Royal Gardens'
      ])
    }
  }

  const handleSave = async () => {
    if (!preferredDate) {
      await Swal.fire({
        title: 'Invalid Date!',
        text: 'Please select a preferred date for the site visit.',
        icon: 'warning',
        didOpen: () => {
          const container = document.querySelector('.swal2-container') as HTMLElement
          if (container) {
            container.style.zIndex = '10000'
          }
        }
      })
      return
    }

    if (!preferredTime) {
      await Swal.fire({
        title: 'Invalid Time!',
        text: 'Please select a preferred time for the site visit.',
        icon: 'warning',
        didOpen: () => {
          const container = document.querySelector('.swal2-container') as HTMLElement
          if (container) {
            container.style.zIndex = '10000'
          }
        }
      })
      return
    }

    if (!selectedProperty) {
      await Swal.fire({
        title: 'Property Required!',
        text: 'Please select a property for the site visit.',
        icon: 'warning',
        didOpen: () => {
          const container = document.querySelector('.swal2-container') as HTMLElement
          if (container) {
            container.style.zIndex = '10000'
          }
        }
      })
      return
    }

    setIsSaving(true)
    try {
      // Get current deal data to track old stage
      const { data: currentLead } = await supabase
        .from('leads')
        .select('deal_stage, date, time, project_interested, number_of_visitor')
        .eq('id', leadId)
        .single()

      const oldStage = currentLead?.deal_stage || 'Not Set'
      const oldDate = currentLead?.date || null
      const oldTime = currentLead?.time || null
      const oldProperty = currentLead?.project_interested || null
      const oldVisitors = currentLead?.number_of_visitor || null

      // Format date to YYYY-MM-DD
      const formattedDate = preferredDate.includes('-') ? preferredDate : 
        new Date(preferredDate).toISOString().split('T')[0]

      // Update deal stage and site visit details
      const { error } = await supabase
        .from('leads')
        .update({
          deal_stage: 'Site Visit',
          date: formattedDate,
          time: preferredTime,
          project_interested: selectedProperty,
          number_of_visitor: numberOfVisitors ? parseInt(numberOfVisitors, 10) : null
        })
        .eq('id', leadId)

      if (error) throw error

      // Get current user info for timeline event
      const savedSession = localStorage.getItem('user_session')
      interface UserSession {
        user_id: string
        name?: string
        email?: string
        role?: string
      }
      let userName = 'Unknown User'
      if (savedSession) {
        try {
          const parsed = JSON.parse(savedSession) as UserSession
          if (parsed.user_id) {
            const { data: userProfile } = await supabase
              .from('users')
              .select('name')
              .eq('id', parsed.user_id)
              .single()
            if (userProfile?.name) {
              userName = userProfile.name
            }
          }
        } catch (e) {
          console.error('Error getting user name:', e)
        }
      }

      // Create timeline event for site visit using timelineService directly to get eventId
      try {
        const eventId = await timelineService.createTimelineEvent({
          lead_id: leadId,
          event_type: 'status_change',
          event_subtype: 'status_updated',
          title: 'Deal Stage Changed to Site Visit',
          description: `Deal stage changed from "${oldStage}" to "Site Visit" by ${userName}. Site visit scheduled for ${formattedDate} at ${preferredTime} at ${selectedProperty}.`,
          metadata: {
            old_stage: oldStage,
            new_stage: 'Site Visit',
            field: 'deal_stage',
            changed_by: userName,
            site_visit_date: formattedDate,
            site_visit_time: preferredTime,
            site_visit_property: selectedProperty,
            site_visit_visitors: numberOfVisitors ? parseInt(numberOfVisitors, 10) : null,
            old_date: oldDate,
            old_time: oldTime,
            old_property: oldProperty,
            old_visitors: oldVisitors
          },
          priority: 'normal',
          is_private: false
        })

        // Dispatch custom event to notify timeline components to refresh
        window.dispatchEvent(new CustomEvent('timelineEventCreated', {
          detail: { leadId: leadId, eventId }
        }))

        // Add note with site visit details
        if (eventId) {
          try {
            let noteContent = `Site visit scheduled:\n`
            noteContent += `• Date: ${formattedDate}\n`
            noteContent += `• Time: ${preferredTime}\n`
            noteContent += `• Property: ${selectedProperty}\n`
            if (numberOfVisitors && numberOfVisitors !== '1') {
              noteContent += `• Number of Visitors: ${numberOfVisitors}\n`
            }
            await timelineService.addTimelineNote({
              event_id: eventId,
              content: noteContent,
              is_private: false
            })
          } catch (noteError) {
            console.error('Error adding timeline note:', noteError)
          }
        }
      } catch (timelineError) {
        console.error('Error creating timeline event:', timelineError)
        // Don't throw - allow the deal update to succeed even if timeline event fails
      }

      // Close modal first, then show success message
      onClose()
      onSuccess()

      // Use setTimeout to ensure modal is fully closed and removed from DOM before showing SweetAlert
      setTimeout(async () => {
        await Swal.fire({
          title: 'Success!',
          text: 'Site visit details saved successfully.',
          icon: 'success',
          timer: 2000,
          showConfirmButton: false,
          didOpen: () => {
            // Ensure SweetAlert appears above everything
            const container = document.querySelector('.swal2-container') as HTMLElement
            if (container) {
              container.style.zIndex = '10001'
            }
            // Also set backdrop z-index higher
            const backdrop = document.querySelector('.swal2-backdrop-show') as HTMLElement
            if (backdrop) {
              backdrop.style.zIndex = '10000'
            }
          }
        })
      }, 300)
    } catch (error) {
      console.error('Error updating deal:', error)
      await Swal.fire({
        title: 'Error!',
        text: 'Failed to update deal. Please try again.',
        icon: 'error',
        didOpen: () => {
          const container = document.querySelector('.swal2-container') as HTMLElement
          if (container) {
            container.style.zIndex = '10000'
          }
        }
      })
    } finally {
      setIsSaving(false)
    }
  }

  const handleCancel = () => {
    setPreferredDate('')
    setPreferredTime('')
    setSelectedProperty('')
    setNumberOfVisitors('1')
    onClose()
  }

  if (!isOpen) return null

  // Get today's date in YYYY-MM-DD format for min attribute
  const today = new Date().toISOString().split('T')[0]

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 backdrop-blur-sm transition-opacity"
        style={{
          backgroundColor: 'rgba(0, 0, 0, 0.5)',
          backdropFilter: 'blur(4px)'
        }}
        onClick={handleCancel}
        aria-hidden="true"
      />

      {/* Modal */}
      <div className="relative bg-white rounded-lg shadow-2xl w-full max-w-2xl mx-4 border border-neutral-200">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-neutral-200">
          <h2 className="text-2xl font-semibold text-neutral-800">Schedule Site Visit</h2>
          <button
            onClick={handleCancel}
            className="text-neutral-400 hover:text-neutral-600 transition-colors duration-200 p-1 hover:bg-neutral-100 rounded cursor-pointer"
          >
            <i className="fas fa-times text-xl"></i>
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6">
          {/* Grid for fields */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Preferred Date */}
            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-2">
                <i className="fas fa-calendar mr-2 text-primary"></i>
                Preferred Date *
              </label>
              <div className="relative">
                <input
                  type="date"
                  value={preferredDate}
                  onChange={(e) => setPreferredDate(e.target.value)}
                  min={today}
                  className="w-full px-4 py-2 border-2 border-primary rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                />
              </div>
              <p className="mt-1 text-xs text-neutral-500">Select the preferred date</p>
            </div>

            {/* Preferred Time */}
            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-2">
                <i className="fas fa-clock mr-2 text-info"></i>
                Preferred Time *
              </label>
              <div className="relative">
                <select
                  value={preferredTime}
                  onChange={(e) => setPreferredTime(e.target.value)}
                  className="w-full px-4 py-2 border-2 border-primary rounded-lg focus:ring-2 focus:ring-primary focus:border-primary appearance-none cursor-pointer"
                  style={{
                    backgroundImage: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%236b7280' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='m6 8 4 4 4-4'/%3e%3c/svg%3e")`,
                    backgroundPosition: 'right 0.5rem center',
                    backgroundRepeat: 'no-repeat',
                    backgroundSize: '1.2em 1.2em'
                  }}
                >
                  <option value="">Select time</option>
                  {TIME_SLOTS.map((time) => (
                    <option key={time} value={time}>
                      {time}
                    </option>
                  ))}
                </select>
              </div>
              <p className="mt-1 text-xs text-neutral-500">Select the preferred time</p>
            </div>

            {/* Select Property */}
            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-2">
                <i className="fas fa-building mr-2 text-success"></i>
                Select Property *
              </label>
              <div className="relative">
                <select
                  value={selectedProperty}
                  onChange={(e) => setSelectedProperty(e.target.value)}
                  className="w-full px-4 py-2 border-2 border-primary rounded-lg focus:ring-2 focus:ring-primary focus:border-primary appearance-none cursor-pointer"
                  style={{
                    backgroundImage: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%236b7280' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='m6 8 4 4 4-4'/%3e%3c/svg%3e")`,
                    backgroundPosition: 'right 0.5rem center',
                    backgroundRepeat: 'no-repeat',
                    backgroundSize: '1.2em 1.2em'
                  }}
                >
                  <option value="">Choose a property</option>
                  {availableProperties.map((property) => (
                    <option key={property} value={property}>
                      {property}
                    </option>
                  ))}
                </select>
              </div>
              <p className="mt-1 text-xs text-neutral-500">Select the property to visit</p>
            </div>

            {/* Number of Visitors */}
            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-2">
                <i className="fas fa-users mr-2 text-warning"></i>
                Number of Visitors
              </label>
              <div className="relative">
                <select
                  value={numberOfVisitors}
                  onChange={(e) => setNumberOfVisitors(e.target.value)}
                  className="w-full px-4 py-2 border-2 border-primary rounded-lg focus:ring-2 focus:ring-primary focus:border-primary appearance-none cursor-pointer"
                  style={{
                    backgroundImage: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%236b7280' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='m6 8 4 4 4-4'/%3e%3c/svg%3e")`,
                    backgroundPosition: 'right 0.5rem center',
                    backgroundRepeat: 'no-repeat',
                    backgroundSize: '1.2em 1.2em'
                  }}
                >
                  {Array.from({ length: 10 }, (_, i) => i + 1).map((num) => (
                    <option key={num} value={num.toString()}>
                      {num} {num === 1 ? 'Person' : 'People'}
                    </option>
                  ))}
                </select>
              </div>
              <p className="mt-1 text-xs text-neutral-500">Number of visitors (optional)</p>
            </div>
          </div>

          {/* Stage Display (Read-only) */}
          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              Stage
            </label>
            <div className="relative">
              <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary rounded-l-lg"></div>
              <input
                type="text"
                value="Site Visit"
                readOnly
                className="w-full pl-4 py-2 border border-neutral-300 rounded-lg bg-neutral-50 text-neutral-700 cursor-not-allowed"
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 p-6 border-t border-neutral-200 bg-neutral-50 rounded-b-lg">
          <button
            onClick={handleCancel}
            disabled={isSaving}
            className="px-4 py-2 text-sm font-medium text-neutral-700 bg-white border border-neutral-300 rounded-lg hover:bg-neutral-50 focus:outline-none focus:ring-2 focus:ring-neutral-500 transition-colors duration-200 cursor-pointer"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={isSaving || !preferredDate || !preferredTime || !selectedProperty}
            className="px-4 py-2 text-sm font-medium text-white bg-primary border border-transparent rounded-lg hover:bg-primary-dark focus:outline-none focus:ring-2 focus:ring-primary transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center cursor-pointer"
          >
            {isSaving ? (
              <>
                <i className="fas fa-spinner fa-spin mr-2"></i>
                Saving...
              </>
            ) : (
              <>
                <i className="fas fa-check mr-2"></i>
                Save
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}


import { useState, useEffect, useMemo } from 'react'
import { supabase } from '../../../supabase/lib/supabase'
import Swal from 'sweetalert2'
import { timelineService } from '../services/timelineService'
import { ProjectService } from '../services/projectService'
import { useProfile } from '../hooks/useProfile'
import { useFeatures } from '../hooks/useFeatures'
import { formatDate } from '../utils/dateFormat'
import type { Project } from '../types/project'

const bringSwalToFront = () => {
  const container = document.querySelector('.swal2-container') as HTMLElement | null
  if (container) {
    container.style.zIndex = '10001'
  }
  const backdrop = document.querySelector('.swal2-backdrop-show') as HTMLElement | null
  if (backdrop) {
    backdrop.style.zIndex = '10000'
  }
}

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

// Generate all 24-hour time slots (30-minute intervals)
const generateTimeSlots = (): string[] => {
  const slots: string[] = []
  
  // Generate times from 12:00 AM to 11:30 PM
  for (let hour = 0; hour < 24; hour++) {
    for (let minute = 0; minute < 60; minute += 30) {
      let displayHour = hour
      let meridiem = 'AM'
      
      if (hour === 0) {
        displayHour = 12
        meridiem = 'AM'
      } else if (hour === 12) {
        displayHour = 12
        meridiem = 'PM'
      } else if (hour > 12) {
        displayHour = hour - 12
        meridiem = 'PM'
      } else {
        meridiem = 'AM'
      }
      
      const timeString = `${displayHour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')} ${meridiem}`
      slots.push(timeString)
    }
  }
  
  return slots
}

// Time slots for selection (all 24 hours)
const TIME_SLOTS = generateTimeSlots()

const ALPHABET_REGEX = /[A-Za-z]/

const padNumber = (value: number) => value.toString().padStart(2, '0')

const getTodayIsoDate = () => {
  const now = new Date()
  return `${now.getFullYear()}-${padNumber(now.getMonth() + 1)}-${padNumber(now.getDate())}`
}

const convertTimeSlotToMinutes = (slot: string): number => {
  const [time, meridiem] = slot.split(' ')
  const [rawHours, rawMinutes] = time.split(':').map(Number)
  let hours = rawHours

  if (meridiem === 'PM' && hours !== 12) {
    hours += 12
  } else if (meridiem === 'AM' && hours === 12) {
    hours = 0
  }

  return hours * 60 + rawMinutes
}

export default function DealSiteVisitModal({
  isOpen,
  onClose,
  onSuccess,
  leadId,
  currentSiteVisitData
}: DealSiteVisitModalProps) {
  const { data: profile } = useProfile()
  const { hasFeature } = useFeatures()
  const hasInventoryFeature = hasFeature('inventory_management')
  const [projects, setProjects] = useState<Project[]>([])
  const [selectedProjectId, setSelectedProjectId] = useState<string>('')
  const [projectNameInput, setProjectNameInput] = useState('')
  const [preferredDate, setPreferredDate] = useState('')
  const [preferredTime, setPreferredTime] = useState('')
  const [numberOfVisitors, setNumberOfVisitors] = useState('1')
  const [isSaving, setIsSaving] = useState(false)
  const [loadingProjects, setLoadingProjects] = useState(false)

  useEffect(() => {
    if (!isOpen) {
      return
    }

    setPreferredDate(currentSiteVisitData?.date || '')
    setPreferredTime(currentSiteVisitData?.time || '')
    setNumberOfVisitors(currentSiteVisitData?.number_of_visitor?.toString() || '1')

    if (!hasInventoryFeature) {
      setProjectNameInput(currentSiteVisitData?.project_interested || '')
    }
  }, [
    isOpen,
    hasInventoryFeature,
    currentSiteVisitData?.date,
    currentSiteVisitData?.time,
    currentSiteVisitData?.number_of_visitor,
    currentSiteVisitData?.project_interested
  ])

  useEffect(() => {
    if (isOpen && profile && hasInventoryFeature) {
      let isMounted = true
      setLoadingProjects(true)

      ;(async () => {
        try {
          const fetchedProjects = await ProjectService.getProjects(profile)
          if (!isMounted) return
          setProjects(fetchedProjects)

          if (currentSiteVisitData?.project_interested) {
            const project = fetchedProjects.find(p => p.name === currentSiteVisitData.project_interested)
            if (project) {
              setSelectedProjectId(project.id)
            }
          } else if (fetchedProjects.length === 1) {
            setSelectedProjectId(fetchedProjects[0].id)
          }
        } catch (error) {
          console.error('Error loading projects:', error)
          if (isMounted) {
            await Swal.fire({
              title: 'Error',
              text: error instanceof Error ? error.message : 'Failed to load projects',
              icon: 'error',
              didOpen: bringSwalToFront
            })
          }
        } finally {
          if (isMounted) {
            setLoadingProjects(false)
          }
        }
      })()

      return () => {
        isMounted = false
      }
    } else if (isOpen && !hasInventoryFeature) {
      setProjects([])
      setSelectedProjectId('')
      setLoadingProjects(false)
    }
  }, [isOpen, profile, hasInventoryFeature, currentSiteVisitData?.project_interested])

  const todayIsoDate = getTodayIsoDate()

  const availableTimeSlots = useMemo(() => {
    if (!preferredDate) {
      return TIME_SLOTS
    }

    if (preferredDate !== todayIsoDate) {
      return TIME_SLOTS
    }

    const now = new Date()
    const currentMinutes = now.getHours() * 60 + now.getMinutes()

    const filteredSlots = TIME_SLOTS.filter(slot => convertTimeSlotToMinutes(slot) > currentMinutes)
    return filteredSlots.length > 0 ? filteredSlots : []
  }, [preferredDate, todayIsoDate])

  useEffect(() => {
    if (preferredTime && !availableTimeSlots.includes(preferredTime)) {
      setPreferredTime('')
    }
  }, [preferredTime, availableTimeSlots])

  useEffect(() => {
    if (!hasInventoryFeature) {
      return
    }
    if (isOpen && currentSiteVisitData?.project_interested && projects.length > 0) {
      // Try to find project by name if provided
      const project = projects.find(p => p.name === currentSiteVisitData.project_interested)
      if (project) {
        setSelectedProjectId(project.id)
      }
    }
  }, [isOpen, currentSiteVisitData?.project_interested, projects, hasInventoryFeature])

  const handleSave = async () => {
    if (!preferredDate) {
      await Swal.fire({
        title: 'Invalid Date!',
        text: 'Please select a preferred date for the site visit.',
        icon: 'warning',
        didOpen: bringSwalToFront
      })
      return
    }

    if (preferredDate < todayIsoDate) {
      await Swal.fire({
        title: 'Past Date Not Allowed',
        text: 'You cannot schedule a site visit in the past. Please choose today or a future date.',
        icon: 'warning',
        didOpen: bringSwalToFront
      })
      return
    }

    if (!preferredTime) {
      await Swal.fire({
        title: 'Invalid Time!',
        text: 'Please select a preferred time for the site visit.',
        icon: 'warning',
        didOpen: bringSwalToFront
      })
      return
    }

    if (!availableTimeSlots.includes(preferredTime)) {
      await Swal.fire({
        title: 'Time Slot Unavailable!',
        text: preferredDate === todayIsoDate
          ? 'This time slot has already passed today. Please choose a future slot.'
          : 'Please select a valid time slot.',
        icon: 'warning',
        didOpen: bringSwalToFront
      })
      return
    }

    let siteVisitProjectName = ''
    if (hasInventoryFeature) {
      if (!selectedProjectId) {
        await Swal.fire({
          title: 'Project Required!',
          text: 'Please select a project for the site visit.',
          icon: 'warning',
          didOpen: bringSwalToFront
        })
        return
      }

      const selectedProject = projects.find(p => p.id === selectedProjectId)
      if (!selectedProject) {
        await Swal.fire({
          title: 'Project Error!',
          text: 'Selected project not found. Please try again.',
          icon: 'error',
          didOpen: bringSwalToFront
        })
        return
      }
      siteVisitProjectName = selectedProject.name
    } else {
      const trimmedProjectName = projectNameInput.trim()
      if (!trimmedProjectName || !ALPHABET_REGEX.test(trimmedProjectName)) {
        await Swal.fire({
          title: 'Project Name Required!',
          text: 'Please enter the project or property name using at least one alphabet.',
          icon: 'warning',
          didOpen: bringSwalToFront
        })
        return
      }
      siteVisitProjectName = trimmedProjectName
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

      const selectedProject = projects.find(p => p.id === selectedProjectId)
      if (!selectedProject) {
        throw new Error('Selected project not found')
      }

      // Update deal stage and site visit details
      const { error } = await supabase
        .from('leads')
        .update({
          deal_stage: 'Site Visit',
          date: formattedDate,
          time: preferredTime,
          project_interested: siteVisitProjectName,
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
        // Format date to DD/MM/YYYY for description
        const formatDateForDescription = (dateStr: string): string => {
          if (!dateStr) return dateStr
          // If already in YYYY-MM-DD format, convert to DD/MM/YYYY
          if (dateStr.includes('-') && dateStr.match(/^\d{4}-\d{2}-\d{2}/)) {
            const [year, month, day] = dateStr.split('-')
            return `${day}/${month}/${year}`
          }
          // Otherwise, try to format using formatDate utility
          try {
            return formatDate(new Date(dateStr))
          } catch {
            return dateStr
          }
        }

        const eventId = await timelineService.createTimelineEvent({
          lead_id: leadId,
          event_type: 'status_change',
          event_subtype: 'status_updated',
          title: 'Deal Stage Changed to Site Visit',
          description: `Deal stage changed from "${oldStage}" to "Site Visit" by ${userName}. Site visit scheduled for ${formatDateForDescription(formattedDate)} at ${preferredTime} at ${siteVisitProjectName}.`,
          metadata: {
            old_stage: oldStage,
            new_stage: 'Site Visit',
            field: 'deal_stage',
            changed_by: userName,
            site_visit_date: formattedDate,
            site_visit_time: preferredTime,
            site_visit_property: siteVisitProjectName,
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
            // Format date to DD/MM/YYYY for note content
            const formatDateForNote = (dateStr: string): string => {
              if (!dateStr) return dateStr
              // If already in YYYY-MM-DD format, convert to DD/MM/YYYY
              if (dateStr.includes('-') && dateStr.match(/^\d{4}-\d{2}-\d{2}/)) {
                const [year, month, day] = dateStr.split('-')
                return `${day}/${month}/${year}`
              }
              // Otherwise, try to format using formatDate utility
              try {
                return formatDate(new Date(dateStr))
              } catch {
                return dateStr
              }
            }

            let noteContent = `Site visit scheduled:\n`
            noteContent += `• Date: ${formatDateForNote(formattedDate)}\n`
            noteContent += `• Time: ${preferredTime}\n`
            noteContent += `• Project: ${siteVisitProjectName}\n`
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
            bringSwalToFront()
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
        didOpen: bringSwalToFront
      })
    } finally {
      setIsSaving(false)
    }
  }

  const handleCancel = () => {
    setPreferredDate('')
    setPreferredTime('')
    setSelectedProjectId('')
    setProjectNameInput('')
    setNumberOfVisitors('1')
    onClose()
  }

  if (!isOpen) return null

    // Get today's date in YYYY-MM-DD format for min attribute
  const today = todayIsoDate
  const trimmedProjectName = projectNameInput.trim()
  const isCustomProjectNameValid = ALPHABET_REGEX.test(trimmedProjectName)
  const isProjectSelectionValid = hasInventoryFeature ? Boolean(selectedProjectId) : isCustomProjectNameValid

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
                  {preferredDate === todayIsoDate && availableTimeSlots.length === 0 && (
                    <option value="" disabled>
                      No future slots available today
                    </option>
                  )}
                  {availableTimeSlots.map((time) => (
                    <option key={time} value={time}>
                      {time}
                    </option>
                  ))}
                </select>
              </div>
              <p className="mt-1 text-xs text-neutral-500">
                {preferredDate === todayIsoDate
                  ? 'Past time slots are hidden automatically so you can only choose future times today.'
                  : 'Select the preferred time.'}
              </p>
            </div>

            {/* Select Project */}
            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-2">
                <i className="fas fa-building mr-2 text-success"></i>
                Select Project <span className="text-error">*</span>
              </label>
              <div className="relative">
                {hasInventoryFeature ? (
                  loadingProjects ? (
                    <div className="w-full px-4 py-2 border-2 border-neutral-200 rounded-lg bg-neutral-50 flex items-center justify-center">
                      <i className="fas fa-spinner fa-spin mr-2 text-primary"></i>
                      <span className="text-neutral-600">Loading projects...</span>
                    </div>
                  ) : (
                    <select
                      value={selectedProjectId}
                      onChange={(e) => setSelectedProjectId(e.target.value)}
                      className="w-full px-4 py-2 border-2 border-primary rounded-lg focus:ring-2 focus:ring-primary focus:border-primary appearance-none cursor-pointer"
                      style={{
                        backgroundImage: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%236b7280' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='m6 8 4 4 4-4'/%3e%3c/svg%3e")`,
                        backgroundPosition: 'right 0.5rem center',
                        backgroundRepeat: 'no-repeat',
                        backgroundSize: '1.2em 1.2em'
                      }}
                    >
                      <option value="">Select a project</option>
                      {projects.map((project) => (
                        <option key={project.id} value={project.id}>
                          {project.name}
                        </option>
                      ))}
                    </select>
                  )
                ) : (
                  <input
                    type="text"
                    value={projectNameInput}
                    onChange={(e) => setProjectNameInput(e.target.value)}
                    placeholder="Enter the project or property name"
                    className="w-full px-4 py-2 border-2 border-primary rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                  />
                )}
              </div>
              <p className="mt-1 text-xs text-neutral-500">
                {hasInventoryFeature
                  ? 'Select or change the project to visit'
                  : 'Enter the project or property name (must include letters)'}
              </p>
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
            disabled={
              isSaving ||
              !preferredDate ||
              !preferredTime ||
              !isProjectSelectionValid ||
              (hasInventoryFeature && loadingProjects)
            }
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


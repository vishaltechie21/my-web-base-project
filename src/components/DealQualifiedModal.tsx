import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../../supabase/lib/supabase'
import Swal from 'sweetalert2'
import { timelineService } from '../services/timelineService'
import { ProjectService } from '../services/projectService'
import { useProfile } from '../hooks/useProfile'
import type { Project } from '../types/project'
import { formatDate } from '../utils/dateFormat'

interface DealQualifiedModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  leadId: string
  currentProjectName?: string | null
}

export default function DealQualifiedModal({
  isOpen,
  onClose,
  onSuccess,
  leadId,
  currentProjectName
}: DealQualifiedModalProps) {
  const { data: profile } = useProfile()
  const [projects, setProjects] = useState<Project[]>([])
  const [selectedProjectId, setSelectedProjectId] = useState<string>('')
  const [isSaving, setIsSaving] = useState(false)
  const [loadingProjects, setLoadingProjects] = useState(false)
  const [initialProjectId, setInitialProjectId] = useState<string>('')

  useEffect(() => {
    if (isOpen && profile) {
      void loadProjects()
    } else {
      setSelectedProjectId('')
    }
  }, [isOpen, profile, loadProjects])

  useEffect(() => {
    if (isOpen && currentProjectName && projects.length > 0) {
      // Try to find project by name if provided
      const project = projects.find(p => p.name === currentProjectName)
      if (project) {
        setSelectedProjectId(project.id)
      }
    }
  }, [isOpen, currentProjectName, projects])

  // Load initial project when modal opens
  useEffect(() => {
    const loadInitialProject = async () => {
      if (!isOpen || !profile) return

      try {
        const { data: currentLead } = await supabase
          .from('leads')
          .select('project_interested')
          .eq('id', leadId)
          .single()

        if (currentLead?.project_interested && projects.length > 0) {
          const project = projects.find(p => p.name === currentLead.project_interested)
          if (project) {
            setInitialProjectId(project.id)
          } else {
            setInitialProjectId('')
          }
        } else {
          setInitialProjectId('')
        }
      } catch (error) {
        console.error('Error loading initial project:', error)
        setInitialProjectId('')
      }
    }

    if (isOpen && projects.length > 0) {
      void loadInitialProject()
    } else if (!isOpen) {
      setInitialProjectId('')
    }
  }, [isOpen, leadId, projects, profile])

  // Check if project has changed
  const hasValuesChanged = selectedProjectId !== initialProjectId

  const loadProjects = useCallback(async () => {
    if (!profile) return
    
    setLoadingProjects(true)
    try {
      const fetchedProjects = await ProjectService.getProjects(profile)
      setProjects(fetchedProjects)

      if (fetchedProjects.length === 1) {
        setSelectedProjectId(fetchedProjects[0].id)
      } else if (currentProjectName) {
        const project = fetchedProjects.find(p => p.name === currentProjectName)
        if (project) {
          setSelectedProjectId(project.id)
        }
      }
    } catch (error) {
      console.error('Error loading projects:', error)
      await Swal.fire({
        title: 'Error',
        text: error instanceof Error ? error.message : 'Failed to load projects',
        icon: 'error',
        didOpen: () => {
          const container = document.querySelector('.swal2-container') as HTMLElement
          if (container) {
            container.style.zIndex = '10000'
          }
        }
      })
    } finally {
      setLoadingProjects(false)
    }
  }, [profile, currentProjectName])

  const handleSave = async () => {
    if (!selectedProjectId) {
      await Swal.fire({
        title: 'Project Required!',
        text: 'Please select a project for this qualified lead.',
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
        .select('deal_stage, project_interested')
        .eq('id', leadId)
        .single()

      const oldStage = currentLead?.deal_stage || 'Not Set'
      const oldProject = currentLead?.project_interested || null
      
      const selectedProject = projects.find(p => p.id === selectedProjectId)
      if (!selectedProject) {
        throw new Error('Selected project not found')
      }

      // Update deal stage and project interested
      const { error } = await supabase
        .from('leads')
        .update({
          deal_stage: 'Qualified',
          project_interested: selectedProject.name
        })
        .eq('id', leadId)

      if (error) throw error

      // Get current user info for timeline event
      const savedSession = localStorage.getItem('user_session')
      interface UserSession {
        user_id: string
        name?: string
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

      // Create timeline event
      try {
        const eventId = await timelineService.createTimelineEvent({
          lead_id: leadId,
          event_type: 'status_change',
          event_subtype: 'status_updated',
          title: 'Deal Qualified',
          description: `Deal stage set to "Qualified" by ${userName}. Project: ${selectedProject.name}.`,
          metadata: {
            old_stage: oldStage,
            new_stage: 'Qualified',
            field: 'deal_stage',
            changed_by: userName,
            project_name: selectedProject.name,
            old_project: oldProject
          },
          priority: 'normal',
          is_private: false
        })

        // Dispatch custom event to notify timeline components to refresh
        window.dispatchEvent(new CustomEvent('timelineEventCreated', {
          detail: { leadId: leadId, eventId }
        }))

        // Add note with project details
        if (eventId) {
          try {
            const noteContent = `Project Selected: ${selectedProject.name}\nQualified on: ${formatDate(new Date())}`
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
      }

      onClose()
      onSuccess()

      setTimeout(async () => {
        await Swal.fire({
          title: 'Success!',
          text: 'Deal qualified successfully with project selection.',
          icon: 'success',
          timer: 2000,
          showConfirmButton: false,
          didOpen: () => {
            const container = document.querySelector('.swal2-container') as HTMLElement
            if (container) {
              container.style.zIndex = '10001'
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
    setSelectedProjectId('')
    onClose()
  }

  if (!isOpen) return null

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
          <h2 className="text-2xl font-semibold text-neutral-800">Qualify Deal - Select Project</h2>
          <button
            onClick={handleCancel}
            className="text-neutral-400 hover:text-neutral-600 transition-colors duration-200 p-1 hover:bg-neutral-100 rounded cursor-pointer"
          >
            <i className="fas fa-times text-xl"></i>
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6">
          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              <i className="fas fa-building mr-2 text-primary"></i>
              Select Project <span className="text-error">*</span>
            </label>
            <div className="relative">
              {loadingProjects ? (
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
              )}
            </div>
            <p className="mt-1 text-xs text-neutral-500">Select the project this lead is qualified for</p>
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
                value="Qualified"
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
            disabled={isSaving || !selectedProjectId || loadingProjects || !hasValuesChanged}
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
                Qualify Deal
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
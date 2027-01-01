import { useState, useEffect, useCallback } from 'react'
import Swal from 'sweetalert2'
import { fetchLeadByIdApi, updateLeadApi } from '@shared/api/leadsServerApi'
import { timelineService } from '@shared/api/timelineService'
import { ProjectService } from '@shared/api/projectService'
import { useProfile } from '@shared/hooks/useProfile'
import type { Project } from '@shared/types/project'
import { formatDate } from '@shared/utils/dateFormat'
import { Button, FormField, Input, Modal, ModalActions, Select } from '@shared/components/ui'

interface DealQualifiedModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  leadId: string
  /** How the company calls this stage. */
  stageName: string
  currentProjectName?: string | null
}

export default function DealQualifiedModal({
  isOpen,
  onClose,
  onSuccess,
  leadId,
  stageName,
  currentProjectName
}: DealQualifiedModalProps) {
  const { data: profile } = useProfile()
  const [projects, setProjects] = useState<Project[]>([])
  const [selectedProjectId, setSelectedProjectId] = useState<string>('')
  const [isSaving, setIsSaving] = useState(false)
  const [loadingProjects, setLoadingProjects] = useState(false)
  const [initialProjectId, setInitialProjectId] = useState<string>('')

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
        const { lead: currentLead } = await fetchLeadByIdApi(leadId)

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
      const { lead: currentLead } = await fetchLeadByIdApi(leadId)

      const oldStage = (currentLead?.deal_stage as string) || 'Not Set'
      const oldProject = (currentLead?.project_interested as string) || null

      const selectedProject = projects.find(p => p.id === selectedProjectId)
      if (!selectedProject) {
        throw new Error('Selected project not found')
      }

      await updateLeadApi(leadId, {
        deal_stage: 'Qualified',
        project_interested: selectedProject.name
      })

      const userName = profile?.name?.trim() || 'Unknown User'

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
    <Modal
      isOpen
      onClose={handleCancel}
      title="Qualify Deal - Select Project"
      size="lg"
      footer={
        <ModalActions>
          <Button variant="secondary" size="sm" onClick={handleCancel} disabled={isSaving}>
            Cancel
          </Button>
          <Button
            size="sm"
            onClick={handleSave}
            disabled={isSaving || !selectedProjectId || loadingProjects || !hasValuesChanged}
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
          </Button>
        </ModalActions>
      }
    >
      <div className="space-y-3">
        <FormField
          label="Select Project"
          required
          hint="Select the project this lead is qualified for"
        >
          <div className="relative">
            {loadingProjects ? (
              <div className="w-full px-3 py-2 border-2 border-neutral-200 rounded-lg bg-neutral-50 flex items-center justify-center">
                <i className="fas fa-spinner fa-spin mr-2 text-primary"></i>
                <span className="text-neutral-600">Loading projects...</span>
              </div>
            ) : (
              <Select
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
              >
                <option value="">Select a project</option>
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name}
                  </option>
                ))}
              </Select>
            )}
          </div>
        </FormField>

          
        <FormField label="Stage">
          <div className="relative">
            <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary rounded-l-lg"></div>
            <Input value={stageName} readOnly />
          </div>
        </FormField>
      </div>
    </Modal>
  )
}

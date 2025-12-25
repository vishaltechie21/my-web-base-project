import { useState, useEffect } from 'react'
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom'
import { useProfile } from '../../hooks/useProfile'
import { ProjectService } from '../../services/projectService'
import { ProjectAgentService } from '../../services/projectAgentService'
import type { Project } from '../../types/project'
import Swal from 'sweetalert2'
import { formatDate } from '../../utils/dateFormat'

interface ProjectAgent {
  id: string
  agent_id: string
  is_active: boolean
  users: {
    id: string
    name: string
    email: string
  }
}

interface ProjectWithAgents extends Project {
  agents?: ProjectAgent[]
}

export default function Projects() {
  const navigate = useNavigate()
  const location = useLocation()
  const { data: profile, loading: profileLoading } = useProfile()
  const [projects, setProjects] = useState<ProjectWithAgents[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchParams] = useSearchParams()

  useEffect(() => {
    if (profile && !profileLoading) {
      fetchProjects()
    }
  }, [profile, profileLoading, searchParams])

  const fetchProjects = async () => {
    if (!profile) return

    try {
      setLoading(true)
      setError(null)
      const organizationId = searchParams.get('organization')

      let data: Project[]
      if (profile.role === 'administrator') {
        if (!organizationId) {
          throw new Error('Organization ID not found')
        }
        data = await ProjectService.getProjectsForOrganizationId(organizationId)
      } else {
        data = await ProjectService.getProjects(profile)
      }

      // Fetch agents for each project
      const projectsWithAgents = await Promise.all(
        data.map(async (project) => {
          try {
            const agents = await ProjectAgentService.getProjectAgentsWithDetails(project.id)
            return { ...project, agents }
          } catch (err) {
            console.error(`Error fetching agents for project ${project.id}:`, err)
            return { ...project, agents: [] }
          }
        })
      )

      setProjects(projectsWithAgents)
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to fetch projects'
      setError(errorMessage)
      void Swal.fire({
        title: 'Error',
        text: errorMessage,
        icon: 'error',
        confirmButtonText: 'OK'
      })
    } finally {
      setLoading(false)
    }
  }

  const handleAddProject = () => {
    navigate('/projects/new')
  }

  const handleProjectClick = (projectId: string) => {
    const organizationId = searchParams.get('organization')
    if (profile?.role === 'administrator' && organizationId) {
      navigate(`/projects/${projectId}?organization=${organizationId}`)
    } else {
      navigate(`/projects/${projectId}`)
    }
  }

  const handleDeleteProject = async (project: Project, event?: React.MouseEvent) => {
    event?.stopPropagation()
    if (!profile) return

    const result = await Swal.fire({
      title: `Delete project "${project.name}"?`,
      text: 'This action will remove the project and all related plots. This cannot be undone.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Delete',
      cancelButtonText: 'Cancel',
      confirmButtonColor: '#dc2626'
    })

    if (!result.isConfirmed) {
      return
    }

    try {
      await ProjectService.deleteProject(project.id, profile)
      setProjects(prev => prev.filter(p => p.id !== project.id))
      await Swal.fire({
        title: 'Deleted',
        text: `"${project.name}" has been deleted successfully.`,
        icon: 'success',
        confirmButtonText: 'OK'
      })
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to delete project'
      await Swal.fire({
        title: 'Error',
        text: errorMessage,
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  const handleBack = () => {
    // For administrators coming from organizations page, go back to organizations
    if (profile?.role === 'administrator' && searchParams.get('organization')) {
      navigate('/organizations')
    } else {
      // Check if we came from ProjectDetail page via location state
      // This prevents navigation loops when going back from ProjectDetail
      const state = location.state as { fromProjectDetail?: boolean } | null
      
      if (state?.fromProjectDetail) {
        // If we came from ProjectDetail, navigate to dashboard instead of going back
        // This prevents the loop: ProjectDetail -> Projects -> ProjectDetail -> ...
        const rolePrefix = profile?.role === 'agent' ? '/agent' : 
                           profile?.role === 'manager' ? '/manager' :
                           profile?.role === 'organization' ? '/organization' :
                           profile?.role === 'administrator' ? '/superadmin' : '/dashboard'
        navigate(`${rolePrefix}/dashboard`)
      } else {
        // For normal navigation, use browser back
        navigate(-1)
      }
    }
  }

  if (profileLoading || loading) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <div className="animate-pulse">
          {/* Header Skeleton */}
          <div className="mb-8">
            <div className="flex items-center mb-4">
              <div className="w-12 h-12 bg-neutral-200 rounded-xl mr-4"></div>
              <div>
                <div className="h-10 bg-neutral-200 rounded-lg w-64 mb-2"></div>
                <div className="h-6 bg-neutral-200 rounded-lg w-96"></div>
              </div>
            </div>
          </div>

          {/* Cards Skeleton */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 xl:grid-cols-3">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="bg-background-secondary p-6 rounded-lg shadow-lg border h-48"></div>
            ))}
          </div>
        </div>
      </div>
    )
  }

  if (error && projects.length === 0) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        {/* Header Section */}
        <div className="mb-8">
          <div className="flex items-center mb-4">
            <button
              type="button"
              onClick={handleBack}
              className="mr-4 p-2 text-neutral-600 hover:text-neutral-800 hover:bg-neutral-100 rounded-lg transition-colors duration-200 cursor-pointer"
              title="Go back"
            >
              <i className="fas fa-arrow-left text-xl"></i>
            </button>
            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
              <i className="fas fa-warehouse text-white text-xl"></i>
            </div>
            <div>
              <h1 className="text-4xl font-bold text-neutral-800 mb-2">Your Projects</h1>
              <p className="text-neutral-600 text-lg">Manage your real estate projects and plot inventory</p>
            </div>
          </div>
        </div>

        {/* Error Message */}
        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
          <div className="flex items-center">
            <div className="flex-shrink-0">
              <i className="fas fa-exclamation-triangle text-error"></i>
            </div>
            <div className="ml-3">
              <h3 className="text-sm font-medium text-error-dark">Error Loading Projects</h3>
              <p className="mt-1 text-sm text-error">{error}</p>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl">
      {/* Header Section */}
      <div className="mb-8">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center">
            <button
              type="button"
              onClick={handleBack}
              className="mr-4 p-2 text-neutral-600 hover:text-neutral-800 hover:bg-neutral-100 rounded-lg transition-colors duration-200 cursor-pointer"
              title="Go back"
            >
              <i className="fas fa-arrow-left text-xl"></i>
            </button>
            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
              <i className="fas fa-warehouse text-white text-xl"></i>
            </div>
            <div>
              <h1 className="text-4xl font-bold text-neutral-800 mb-2">Your Projects</h1>
              <p className="text-neutral-600 text-lg">Manage your real estate projects and plot inventory</p>
            </div>
          </div>
          {profile?.role === 'organization' && (
            <button
              onClick={handleAddProject}
              className="bg-primary text-white px-6 py-3 rounded-lg hover:bg-primary-dark transition-colors duration-200 cursor-pointer flex items-center gap-2 shadow-lg"
            >
              <i className="fas fa-plus"></i>
              <span>Add Project</span>
            </button>
          )}
        </div>
      </div>

      {/* Error Message */}
      {error && (
        <div className="mb-6 bg-error-light border border-error-light rounded-lg p-4">
          <div className="flex items-center">
            <i className="fas fa-exclamation-triangle text-error mr-3"></i>
            <div>
              <h3 className="text-error-dark font-semibold">Error</h3>
              <p className="text-error">{error}</p>
            </div>
          </div>
        </div>
      )}

      {/* Empty State */}
      {!loading && projects.length === 0 && (
        <div className="bg-background-secondary p-12 rounded-lg shadow-lg border text-center">
          <div className="inline-flex items-center justify-center w-20 h-20 bg-neutral-100 rounded-full mb-6">
            <i className="fas fa-warehouse text-neutral-400 text-3xl"></i>
          </div>
          <h3 className="text-xl font-semibold text-neutral-900 mb-2">You Don't have any project yet</h3>
          <p className="text-neutral-600 mb-6 max-w-md mx-auto">
            Get started by creating your first project. Each project can have multiple plots that you can track and manage.
          </p>
          {profile?.role === 'organization' && (
            <button
              onClick={handleAddProject}
              className="bg-primary text-white px-6 py-3 rounded-lg hover:bg-primary-dark transition-colors duration-200 cursor-pointer inline-flex items-center gap-2 shadow-lg"
            >
              <i className="fas fa-plus"></i>
              <span>Add Project</span>
            </button>
          )}
        </div>
      )}

      {/* Projects Grid */}
      {!loading && projects.length > 0 && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 xl:grid-cols-3">
          {projects.map((project) => (
            <div
              key={project.id}
              onClick={() => handleProjectClick(project.id)}
              className="bg-background-secondary p-6 rounded-lg shadow-lg border cursor-pointer hover:shadow-xl transition-all duration-200 hover:border-primary/30"
            >
              <div className="flex items-start justify-between mb-4">
                <div className="flex-1">
                  <h3 className="text-lg font-semibold text-neutral-900 mb-2 line-clamp-1 break-words">{project.name}</h3>
                  {project.description && (
                    <p className="text-sm text-neutral-600 mb-3 line-clamp-2 break-words">
                      {project.description}
                    </p>
                  )}
                </div>
                <div className="ml-4">
                  <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                    <i className="fas fa-warehouse text-primary"></i>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center text-sm text-neutral-600">
                  <i className="fas fa-map-marker-alt text-neutral-400 mr-2 w-4"></i>
                  <span className="line-clamp-1 break-words" title={project.address}>
                    {project.address}
                  </span>
                </div>
                <div className="flex items-center text-sm text-neutral-600">
                  <i className="fas fa-th text-neutral-400 mr-2 w-4"></i>
                  <span>{project.number_of_plots} plots (Grid: {project.number_of_plots}×{project.number_of_plots})</span>
                </div>
              </div>

              {/* Assigned Agents Section */}
              {project.agents && project.agents.length > 0 && (
                <div className="mt-4 pt-4 border-t border-neutral-200">
                  <div className="mb-2">
                    <h4 className="text-xs font-medium text-neutral-700 mb-2 flex items-center">
                      <i className="fas fa-users text-primary text-xs mr-1.5"></i>
                      Assigned Agents ({project.agents.length})
                    </h4>
                    <div className="flex flex-wrap gap-2">
                      {project.agents.slice(0, 5).map((agent) => (
                        <div
                          key={agent.id}
                          className="h-7 px-2 py-1 bg-white text-neutral-700 text-xs rounded border border-neutral-300 flex items-center justify-center overflow-hidden shadow-sm min-w-0"
                          title={agent.users.name}
                        >
                          <span className="truncate">{agent.users.name}</span>
                        </div>
                      ))}
                      {project.agents.length > 5 && (
                        <div className="h-7 px-2 py-1 bg-neutral-100 text-neutral-600 text-xs rounded border border-neutral-300 flex items-center justify-center">
                          +{project.agents.length - 5} more
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              <div className="mt-4 pt-4 border-t border-neutral-200">
                <div className="flex items-center justify-between text-xs text-neutral-500">
                  <span>Created {formatDate(project.created_at)}</span>
                  {/* <div className="flex items-center gap-3">
                    {profile?.role === 'organization' && (
                      <button
                        type="button"
                        onClick={(event) => handleDeleteProject(project, event)}
                        className="text-error hover:text-error-dark cursor-pointer flex items-center gap-1"
                      >
                        <i className="fas fa-trash"></i>
                        <span>Delete</span>
                      </button>
                    )}
                    <i className="fas fa-chevron-right text-neutral-400"></i>
                  </div> */}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

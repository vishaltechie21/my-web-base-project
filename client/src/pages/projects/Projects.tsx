import { useState, useEffect, useCallback } from 'react'
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom'
import { useProfile } from '../../hooks/useProfile'
import { ProjectService } from '../../services/projectService'
import { ProjectAgentService } from '../../services/projectAgentService'
import { inventoryDashboardService, type InventoryDashboardData } from '../../services/inventoryDashboardService'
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
  const [metrics, setMetrics] = useState<InventoryDashboardData['metrics'] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [searchParams] = useSearchParams()

  const fetchProjects = useCallback(async () => {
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
  }, [profile, searchParams])

  const fetchMetrics = useCallback(async () => {
    if (!profile) return

    try {
      const data = await inventoryDashboardService(profile).getInventoryDashboardData(30)
      setMetrics(data.metrics)
    } catch (err) {
      console.error('Failed to fetch metrics:', err)
    } finally {
      // Done fetching metrics
    }
  }, [profile])

  useEffect(() => {
    if (profile && !profileLoading) {
      void fetchProjects()
      void fetchMetrics()
    }
  }, [profile, profileLoading, searchParams, fetchProjects, fetchMetrics])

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

  const handleShowAgents = (project: ProjectWithAgents, e: React.MouseEvent) => {
    e.stopPropagation()
    if (!project.agents || project.agents.length === 0) {
      void Swal.fire({
        title: 'No Agents',
        text: 'This project has no assigned agents.',
        icon: 'info'
      })
      return
    }

    const agentsListHtml = `
      <div class="text-left space-y-3 max-h-60 overflow-y-auto pr-2 custom-scrollbar">
        ${project.agents.map(agent => `
          <div class="flex items-center p-3 rounded-lg bg-neutral-50 border border-neutral-100 mb-2">
            <div class="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold mr-3">
              ${agent.users.name.charAt(0).toUpperCase()}
            </div>
            <div class="flex-1 min-w-0">
              <div class="text-sm font-semibold text-neutral-900 truncate">${agent.users.name}</div>
              <div class="text-xs text-neutral-500 truncate">${agent.users.email}</div>
            </div>
            <div class="ml-2">
              <span class="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium bg-success/10 text-success border border-success/20">
                Active
              </span>
            </div>
          </div>
        `).join('')}
      </div>
    `

    void Swal.fire({
      title: `<span class="text-neutral-800 font-bold">Project Agents</span>`,
      html: agentsListHtml,
      width: '400px',
      showConfirmButton: true,
      confirmButtonText: 'Close',
      confirmButtonColor: '#0061FF',
      customClass: {
        container: 'swal-wide',
        popup: 'rounded-2xl',
        title: 'text-xl border-b pb-4 mb-4'
      }
    })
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
          <div className="mb-10">
            <div className="flex items-center mb-4">
              <div className="w-12 h-12 bg-neutral-200 rounded-xl mr-5"></div>
              <div>
                <div className="h-10 bg-neutral-200 rounded-lg w-64 mb-3"></div>
                <div className="h-6 bg-neutral-200 rounded-lg w-96"></div>
              </div>
            </div>
          </div>

          {/* Metrics Grid Skeleton */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-6 mb-12">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="bg-white p-6 rounded-2xl border border-neutral-100 h-44 flex flex-col justify-between">
                <div className="w-12 h-12 bg-neutral-100 rounded-xl"></div>
                <div className="space-y-2">
                  <div className="h-4 bg-neutral-100 rounded w-1/2"></div>
                  <div className="h-8 bg-neutral-200 rounded w-3/4"></div>
                </div>
              </div>
            ))}
          </div>

          {/* Cards Skeleton */}
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-2 xl:grid-cols-2">
            {[...Array(2)].map((_, i) => (
              <div key={i} className="bg-white rounded-2xl border border-neutral-100 flex flex-col md:flex-row overflow-hidden shadow-sm h-72 md:h-64">
                {/* Left Side Skeleton */}
                <div className="w-full md:w-56 bg-neutral-50 flex items-center justify-center border-b md:border-b-0 md:border-r border-neutral-100 shrink-0">
                  <div className="w-32 h-32 bg-white rounded-2xl shadow-inner"></div>
                </div>
                {/* Right Side Skeleton */}
                <div className="flex-1 p-8 flex flex-col justify-between">
                  <div>
                    <div className="flex justify-between items-start mb-4">
                      <div className="h-8 bg-neutral-200 rounded-lg w-3/4"></div>
                      <div className="h-6 bg-neutral-100 rounded-full w-32"></div>
                    </div>
                    <div className="h-4 bg-neutral-100 rounded w-1/2 mb-6"></div>
                    <div className="space-y-4">
                      <div className="flex items-center gap-4">
                        <div className="w-8 h-8 rounded-full bg-neutral-100"></div>
                        <div className="h-4 bg-neutral-100 rounded w-2/3"></div>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="w-8 h-8 rounded-full bg-neutral-100"></div>
                        <div className="h-4 bg-neutral-100 rounded w-1/3"></div>
                      </div>
                    </div>
                  </div>
                  <div className="flex justify-between items-end mt-4">
                    <div className="flex -space-x-2">
                      {[...Array(3)].map((_, j) => (
                        <div key={j} className="w-8 h-8 rounded-full bg-neutral-100 border-2 border-white"></div>
                      ))}
                    </div>
                    <div className="h-5 bg-neutral-200 rounded-lg w-24"></div>
                  </div>
                </div>
              </div>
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

      {/* Metrics Grid */}
      {metrics && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-6 mb-10">
          {Object.entries(metrics).map(([key, metric], index) => {
            const getIcon = () => {
              switch (key) {
                case 'totalUnits': return 'fa-warehouse'
                case 'availableUnits': return 'fa-circle-check'
                case 'bookedUnits': return 'fa-bookmark'
                case 'holdUnits': return 'fa-hand-paper'
                case 'strongHoldUnits': return 'fa-lock'
                case 'soldUnits': return 'fa-file-invoice'
                default: return 'fa-chart-bar'
              }
            }
            const getColors = () => {
              const bgColors = ['bg-primary', 'bg-success', 'bg-info', 'bg-warning', 'bg-chart-purple', 'bg-error']
              const textColors = ['text-primary', 'text-success', 'text-info', 'text-warning', 'text-chart-purple', 'text-error']
              return { bg: bgColors[index] || 'bg-primary', text: textColors[index] || 'text-primary' }
            }
            const colors = getColors()
            
            return (
              <div 
                key={key} 
                onClick={() => navigate(`/inventory/details?status=${key}`)}
                className="relative cursor-pointer overflow-hidden rounded-2xl border border-neutral-200 bg-[linear-gradient(180deg,_#ffffff,_#f8faf9)] p-5 shadow-[0_10px_28px_rgba(15,23,42,0.08)] ring-1 ring-neutral-100 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_16px_34px_rgba(15,23,42,0.12)] active:scale-[0.98]"
              >
                <div className={`pointer-events-none absolute right-0 top-0 h-24 w-24 rounded-full opacity-10 blur-[1px] ${colors.bg} -mr-8 -mt-8`}></div>
                
                <div className="mb-4 flex items-start justify-between gap-3">
                  <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${colors.bg}/10 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.08)]`}>
                    <i className={`fas ${getIcon()} ${colors.text} text-base`}></i>
                  </div>
                  {metric.trend !== 0 && (
                    <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${metric.trendDirection === 'up' ? 'bg-success/12 text-success' : 'bg-error/10 text-error'}`}>
                      {metric.trend > 0 ? '+' : ''}{metric.trend}%
                    </span>
                  )}
                </div>

                <div className="space-y-1.5">
                  <p className="line-clamp-3 min-h-[3rem] text-xs font-bold uppercase tracking-[0.18em] text-neutral-500">{metric.label}</p>
                  <div className="flex items-end gap-1.5">
                    <h3 className={`text-5xl font-black leading-none tracking-tight ${colors.text}`}>{metric.value.toLocaleString()}</h3>
                    <span className="pb-1 text-[10px] font-bold uppercase tracking-wider text-neutral-400">Units</span>
                  </div>
                </div>
                
                <div className={`absolute bottom-0 left-0 h-1.5 w-full ${colors.bg}`}></div>
              </div>
            )
          })}
        </div>
      )}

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
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2 xl:grid-cols-2">
          {projects.map((project) => (
            <div
              key={project.id}
              onClick={() => handleProjectClick(project.id)}
              className="bg-white rounded-2xl shadow-xl border border-neutral-100 cursor-pointer hover:shadow-2xl transition-all duration-300 hover:-translate-y-1 overflow-hidden flex flex-col md:flex-row group"
            >
              {/* Left Side: Logo/Visual (V-Card Style) */}
              <div className="w-full md:w-56 bg-white flex items-center justify-center border-b md:border-b-0 md:border-r border-neutral-100 shrink-0 overflow-hidden relative group">
                {project.logo_url ? (
                  <img src={project.logo_url} alt={project.name} className="w-full h-full object-contain p-4 group-hover:scale-110 transition-transform duration-500" />
                ) : (
                  <div className="bg-primary/5 w-full h-full flex items-center justify-center p-12">
                    <i className="fas fa-warehouse text-primary text-5xl opacity-40 group-hover:scale-110 transition-transform duration-500"></i>
                  </div>
                )}
                {/* Visual Accent */}
                <div className="absolute top-0 left-0 w-1.5 h-full bg-primary opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
              </div>

              {/* Right Side: Info */}
              <div className="flex-1 p-6 flex flex-col justify-between">
                <div>
                  <div className="flex justify-between items-start mb-2">
                    <h3 className="text-2xl font-bold text-neutral-800 line-clamp-1">{project.name}</h3>
                    <div className="px-3 py-1 bg-primary/10 text-primary text-xs font-bold rounded-full">
                      Project ID: {project.id.slice(0, 8).toUpperCase()}
                    </div>
                  </div>
                  {project.description && (
                    <p className="text-sm text-neutral-600 mb-4 line-clamp-2 italic">
                      "{project.description}"
                    </p>
                  )}
                  
                  <div className="space-y-3">
                    <div className="flex items-center text-sm text-neutral-500">
                      <div className="w-8 h-8 rounded-full bg-neutral-100 flex items-center justify-center mr-3">
                        <i className="fas fa-map-marker-alt text-primary/70"></i>
                      </div>
                      <span className="line-clamp-1 font-medium">{project.address}</span>
                    </div>
                    <div className="flex items-center text-sm text-neutral-500">
                      <div className="w-8 h-8 rounded-full bg-neutral-100 flex items-center justify-center mr-3">
                        <i className="fas fa-th text-primary/70"></i>
                      </div>
                      <span className="font-semibold text-neutral-700">
                        {project.number_of_plots} Units (Grid: {project.number_of_plots}×{project.number_of_plots})
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-neutral-100 flex items-center justify-between">
                  {/* Assigned Agents section handled below in the original file, but we'll integrate it here for the V-Card look */}
                  <div 
                    className="flex -space-x-2 cursor-pointer hover:scale-105 transition-transform duration-200"
                    onClick={(e) => handleShowAgents(project, e)}
                    title="Click to view all agents"
                  >
                    {project.agents?.slice(0, 3).map((agent, i) => (
                      <div 
                        key={i} 
                        className="w-8 h-8 rounded-full bg-white border-2 border-white shadow-sm flex items-center justify-center overflow-hidden"
                      >
                        <div className="bg-primary/20 w-full h-full flex items-center justify-center text-[10px] font-bold text-primary">
                          {agent.users.name.charAt(0).toUpperCase()}
                        </div>
                      </div>
                    ))}
                    {project.agents && project.agents.length > 3 && (
                      <div className="w-8 h-8 rounded-full bg-neutral-100 border-2 border-white flex items-center justify-center text-[10px] font-bold text-neutral-500">
                        +{project.agents.length - 3}
                      </div>
                    )}
                  </div>
                  
                  <button 
                    className="flex items-center gap-2 text-primary font-bold text-sm hover:underline"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleProjectClick(project.id);
                    }}
                  >
                    Manage Project
                    <i className="fas fa-chevron-right text-xs"></i>
                  </button>
                </div>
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
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

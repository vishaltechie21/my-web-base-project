import { useState, useEffect, useCallback } from 'react'
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom'
import { useProfile } from '../../hooks/useProfile'
import { usePermissions } from '../../components/layout/permissions-context'
import { useAuthorizationAccess } from '../../components/layout/authorization-context'
import { canUserViewUnitsGrid, canUserViewUnitsTable } from '../../utils/unitsAccess'
import { ProjectService } from '../../services/projectService'
import { ProjectAgentService } from '../../services/projectAgentService'
import { inventoryDashboardService, type InventoryDashboardData } from '../../services/inventoryDashboardService'
import type { Project } from '../../types/project'
import Swal from 'sweetalert2'
import { formatDate } from '../../utils/dateFormat'
import { StatCard } from '../../components/StatCards'
import { calculateGridDimensions } from '../../utils/gridCalculations'

interface ProjectAgent {
  id: string
  agent_id: string
  is_active: boolean
  users?: {
    id: string
    name: string
    email: string
  } | null
}

interface ProjectWithAgents extends Project {
  agents?: ProjectAgent[]
}

export default function Projects() {
  const navigate = useNavigate()
  const location = useLocation()
  const { data: profile, loading: profileLoading } = useProfile()
  const { hasPermission } = usePermissions()
  const { can } = useAuthorizationAccess()
  const hasTableView = canUserViewUnitsTable(profile ?? null, hasPermission, can)
  const hasGridView = canUserViewUnitsGrid(profile ?? null, hasPermission, can)
  const [projects, setProjects] = useState<ProjectWithAgents[]>([])
  const [loading, setLoading] = useState(true)
  const [metrics, setMetrics] = useState<InventoryDashboardData['metrics'] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [searchParams] = useSearchParams()

  useEffect(() => {
    if (profileLoading || loading) return
    if (!hasTableView && hasGridView && projects.length > 0) {
      const firstProjId = projects[0].id
      const organizationId = searchParams.get('organization')
      if (profile?.role === 'administrator' && organizationId) {
        navigate(`/projects/${firstProjId}?organization=${organizationId}`, { replace: true })
      } else {
        navigate(`/projects/${firstProjId}`, { replace: true })
      }
    }
  }, [profileLoading, loading, hasTableView, hasGridView, projects, navigate, searchParams, profile])

  // Drag and drop states for metrics cards
  const [cardOrder, setCardOrder] = useState<string[]>(['totalUnits', 'availableUnits', 'bookedUnits', 'holdUnits', 'strongHoldUnits', 'soldUnits'])
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null)
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)

  // Load card order from localStorage or default on user role load
  useEffect(() => {
    if (profile?.role) {
      const savedOrder = localStorage.getItem(`projects_metrics_order_${profile.role}`)
      if (savedOrder) {
        try {
          const parsed = JSON.parse(savedOrder)
          const defaultOrder = ['totalUnits', 'availableUnits', 'bookedUnits', 'holdUnits', 'strongHoldUnits', 'soldUnits']
          if (Array.isArray(parsed) && parsed.length === defaultOrder.length) {
            const hasSameKeys = parsed.every(key => defaultOrder.includes(key))
            if (hasSameKeys) {
              setCardOrder(parsed)
              return
            }
          }
        } catch (e) {
          console.error('Error loading projects metrics card order:', e)
        }
      }
      setCardOrder(['totalUnits', 'availableUnits', 'bookedUnits', 'holdUnits', 'strongHoldUnits', 'soldUnits'])
    }
  }, [profile?.role])

  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIndex(index)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', index.toString())
  }

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault()
    if (draggedIndex === null || draggedIndex === index) return
    if (dragOverIndex !== index) {
      setDragOverIndex(index)
    }
  }

  const handleDrop = (e: React.DragEvent, index: number) => {
    e.preventDefault()
    if (draggedIndex === null) return

    const newOrder = [...cardOrder]
    const draggedKey = newOrder[draggedIndex]
    
    newOrder.splice(draggedIndex, 1)
    newOrder.splice(index, 0, draggedKey)

    setCardOrder(newOrder)
    if (profile?.role) {
      localStorage.setItem(`projects_metrics_order_${profile.role}`, JSON.stringify(newOrder))
    }

    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  const handleDragEnd = () => {
    setDraggedIndex(null)
    setDragOverIndex(null)
  }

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
        title: 'No Members',
        text: 'This project has no assigned members.',
        icon: 'info'
      })
      return
    }

    const agentsListHtml = `
      <div class="text-left space-y-3 max-h-60 overflow-y-auto pr-2 custom-scrollbar">
        ${project.agents.map(agent => `
          <div class="flex items-center p-3 rounded-lg bg-neutral-50 border border-neutral-100 mb-2">
            <div class="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold mr-3">
              ${(agent.users?.name || 'U').charAt(0).toUpperCase()}
            </div>
            <div class="flex-1 min-w-0">
              <div class="text-sm font-semibold text-neutral-900 truncate">${agent.users?.name || 'Unknown Agent'}</div>
              <div class="text-xs text-neutral-500 truncate">${agent.users?.email || 'No email'}</div>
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
      title: `<span class="text-neutral-800 font-bold">Project Members</span>`,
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

          <div className="mb-10">
            <div className="flex items-center mb-4">
              <div className="w-12 h-12 bg-neutral-200 rounded-xl mr-5"></div>
              <div>
                <div className="h-10 bg-neutral-200 rounded-lg w-64 mb-3"></div>
                <div className="h-6 bg-neutral-200 rounded-lg w-96"></div>
              </div>
            </div>
          </div>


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


          <div className="grid grid-cols-1 gap-8 lg:grid-cols-2 xl:grid-cols-2">
            {[...Array(2)].map((_, i) => (
              <div key={i} className="bg-white rounded-2xl border border-neutral-100 flex flex-col md:flex-row overflow-hidden shadow-sm h-72 md:h-64">

                <div className="w-full md:w-56 bg-neutral-50 flex items-center justify-center border-b md:border-b-0 md:border-r border-neutral-100 shrink-0">
                  <div className="w-32 h-32 bg-white rounded-2xl shadow-inner"></div>
                </div>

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

  if (!profileLoading && !loading && !hasTableView) {
    if (hasGridView) {
      return (
        <div className="mx-auto w-full max-w-7xl p-6">
          <div className="text-center py-12">
            <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <i className="fas fa-warehouse text-neutral-400 text-2xl"></i>
            </div>
            <h2 className="text-2xl font-bold text-neutral-900 mb-2">No Projects Assigned</h2>
            <p className="text-neutral-600">You have grid layout access, but there are no projects currently assigned to you.</p>
          </div>
        </div>
      )
    }

    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="text-center py-12">
          <div className="w-16 h-16 bg-error/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <i className="fas fa-ban text-error text-2xl"></i>
          </div>
          <h2 className="text-2xl font-bold text-neutral-900 mb-2">Access Denied</h2>
          <p className="text-neutral-600">You do not have permission to view the projects list.</p>
        </div>
      </div>
    )
  }

  if (error && projects.length === 0) {
    return (
      <div className="mx-auto w-full max-w-7xl">

        <div className="mb-8">
          <div className="flex items-center mb-2">
            <button
              type="button"
              onClick={handleBack}
              className="mr-4 p-2 text-neutral-600 hover:text-neutral-800 hover:bg-neutral-100 rounded-lg transition-colors duration-200 cursor-pointer"
              title="Go back"
            >
              <i className="fas fa-arrow-left text-xl"></i>
            </button>
            <div className="flex items-center">
              <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                <i className="fas fa-warehouse text-white text-xl"></i>
              </div>
              <h1 className="text-4xl font-bold text-neutral-800">Your Projects</h1>
            </div>
          </div>
          <div className="ml-14 pl-2">
            <p className="text-neutral-600 text-lg">Manage your real estate projects and plot inventory</p>
          </div>
        </div>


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

      <div className="mb-8">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center">
            <button
              type="button"
              onClick={handleBack}
              className="mr-4 p-2 text-neutral-600 hover:text-neutral-800 hover:bg-neutral-100 rounded-lg transition-colors duration-200 cursor-pointer"
              title="Go back"
            >
              <i className="fas fa-arrow-left text-xl"></i>
            </button>
            <div className="flex items-center">
              <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                <i className="fas fa-warehouse text-white text-xl"></i>
              </div>
              <h1 className="text-4xl font-bold text-neutral-800">Your Projects</h1>
            </div>
          </div>
          {hasPermission('can_add_projects') && (
            <button
              onClick={handleAddProject}
              className="bg-primary text-white px-6 py-3 rounded-lg hover:bg-primary-dark transition-colors duration-200 cursor-pointer flex items-center gap-2 shadow-lg"
            >
              <i className="fas fa-plus"></i>
              <span>Add Project</span>
            </button>
          )}
        </div>
        <div className="ml-14 pl-2">
          <p className="text-neutral-600 text-lg">Manage your real estate projects and plot inventory</p>
        </div>
      </div>


      {metrics && (() => {
        const visibleCardsCount = [
          true, // totalUnits is always visible
          hasPermission('view_plot_available') || hasPermission('view_tooltip_available') || hasPermission('edit_unit_available') || hasPermission('edit_timeline_available'),
          hasPermission('view_plot_hold') || hasPermission('view_tooltip_hold') || hasPermission('edit_unit_hold') || hasPermission('edit_timeline_hold'),
          hasPermission('view_plot_strong_hold') || hasPermission('view_tooltip_strong_hold') || hasPermission('edit_unit_strong_hold') || hasPermission('edit_timeline_strong_hold'),
          hasPermission('view_plot_sold') || hasPermission('view_tooltip_sold') || hasPermission('edit_unit_sold') || hasPermission('edit_timeline_sold'),
          hasPermission('view_plot_registry') || hasPermission('view_tooltip_registry') || hasPermission('edit_unit_registry') || hasPermission('edit_timeline_registry')
        ].filter(Boolean).length

        const gridColsClass = 
          visibleCardsCount === 1 ? 'grid-cols-1 max-w-sm mx-auto' :
          visibleCardsCount === 2 ? 'grid-cols-1 sm:grid-cols-2 max-w-2xl mx-auto' :
          visibleCardsCount === 3 ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3' :
          visibleCardsCount === 4 ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4' :
          visibleCardsCount === 5 ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5' :
          'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6'

        const totalProjectsPlots = projects.reduce((sum, p) => sum + (p.number_of_plots || 0), 0)

        return (
          <div className={`grid ${gridColsClass} gap-6 mb-10`}>
            {cardOrder.map((key, index) => {
              const metric = metrics[key as keyof typeof metrics]
              if (!metric) return null

              // Check permission for status visibility
              if (key === 'availableUnits' && !hasPermission('view_plot_available') && !hasPermission('view_tooltip_available') && !hasPermission('edit_unit_available') && !hasPermission('edit_timeline_available')) return null
              if (key === 'holdUnits' && !hasPermission('view_plot_hold') && !hasPermission('view_tooltip_hold') && !hasPermission('edit_unit_hold') && !hasPermission('edit_timeline_hold')) return null
              if (key === 'strongHoldUnits' && !hasPermission('view_plot_strong_hold') && !hasPermission('view_tooltip_strong_hold') && !hasPermission('edit_unit_strong_hold') && !hasPermission('edit_timeline_strong_hold')) return null
              if (key === 'bookedUnits' && !hasPermission('view_plot_sold') && !hasPermission('view_tooltip_sold') && !hasPermission('edit_unit_sold') && !hasPermission('edit_timeline_sold')) return null
              if (key === 'soldUnits' && !hasPermission('view_plot_registry') && !hasPermission('view_tooltip_registry') && !hasPermission('edit_unit_registry') && !hasPermission('edit_timeline_registry')) return null

              const getIcon = () => {
                switch (key) {
                  case 'totalUnits': return 'fas fa-home'
                  case 'availableUnits': return 'fas fa-circle-check'
                  case 'bookedUnits': return 'fas fa-bookmark'
                  case 'holdUnits': return 'fas fa-hand-paper'
                  case 'strongHoldUnits': return 'fas fa-lock'
                  case 'soldUnits': return 'fas fa-file-invoice'
                  default: return 'fas fa-chart-bar'
                }
              }

              const getVariant = () => {
                switch (key) {
                  case 'totalUnits': return 'primary'
                  case 'availableUnits': return 'success'
                  case 'bookedUnits': return 'error'
                  case 'holdUnits': return 'warning'
                  case 'strongHoldUnits': return 'primary'
                  case 'soldUnits': return 'info'
                  default: return 'primary'
                }
              }

              return (
                <StatCard
                  key={key}
                  title={metric.label}
                  value={
                    key === 'totalUnits'
                      ? totalProjectsPlots.toLocaleString()
                      : metric.value.toLocaleString()
                  }
                  icon={getIcon()}
                  variant={getVariant()}
                  onClick={() => navigate(`/inventory/details?status=${key}`)}
                  draggable={true}
                  onDragStart={(e) => handleDragStart(e, index)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDragEnd={handleDragEnd}
                  onDrop={(e) => handleDrop(e, index)}
                  isDragging={draggedIndex === index}
                  isDragOver={dragOverIndex === index}
                />
              )
            })}
          </div>
        )
      })()}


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


      {!loading && projects.length === 0 && (
        <div className="bg-background-secondary p-12 rounded-lg shadow-lg border text-center">
          <div className="inline-flex items-center justify-center w-20 h-20 bg-neutral-100 rounded-full mb-6">
            <i className="fas fa-warehouse text-neutral-400 text-3xl"></i>
          </div>
          <h3 className="text-xl font-semibold text-neutral-900 mb-2">You Don't have any project yet</h3>
          <p className="text-neutral-600 mb-6 max-w-md mx-auto">
            Get started by creating your first project. Each project can have multiple plots that you can track and manage.
          </p>
          {hasPermission('can_add_projects') && (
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


      {!loading && projects.length > 0 && (
        <div className="grid grid-cols-1 gap-x-10 gap-y-16 lg:grid-cols-2 xl:grid-cols-2 pt-12">
          {projects.map((project, index) => {
            const themes = [
              {
                hoverShadow: 'hover:shadow-[8px_8px_0px_0px_#20AE9B]',
                text: 'text-[#20AE9B]',
                hoverText: 'group-hover:text-[#20AE9B]',
                bgLight10: 'bg-[#20AE9B]/10',
                border: 'border-[#20AE9B]',
                hoverBorder: 'hover:border-[#20AE9B]',
                groupHoverBorder: 'group-hover:border-[#20AE9B]',
                border30: 'border-[#20AE9B]/30',
                btnShadow: 'shadow-[4px_4px_0px_0px_#20AE9B]',
                btnHoverBg: 'hover:bg-[#20AE9B]/5',
                groupHoverBg: 'group-hover:bg-[#20AE9B]/5',
                ring: 'ring-[#20AE9B]/30',
              },
              {
                hoverShadow: 'hover:shadow-[8px_8px_0px_0px_#4F46E5]',
                text: 'text-[#4F46E5]',
                hoverText: 'group-hover:text-[#4F46E5]',
                bgLight10: 'bg-[#4F46E5]/10',
                border: 'border-[#4F46E5]',
                hoverBorder: 'hover:border-[#4F46E5]',
                groupHoverBorder: 'group-hover:border-[#4F46E5]',
                border30: 'border-[#4F46E5]/30',
                btnShadow: 'shadow-[4px_4px_0px_0px_#4F46E5]',
                btnHoverBg: 'hover:bg-[#4F46E5]/5',
                groupHoverBg: 'group-hover:bg-[#4F46E5]/5',
                ring: 'ring-[#4F46E5]/30',
              },
              {
                hoverShadow: 'hover:shadow-[8px_8px_0px_0px_#E11D48]',
                text: 'text-[#E11D48]',
                hoverText: 'group-hover:text-[#E11D48]',
                bgLight10: 'bg-[#E11D48]/10',
                border: 'border-[#E11D48]',
                hoverBorder: 'hover:border-[#E11D48]',
                groupHoverBorder: 'group-hover:border-[#E11D48]',
                border30: 'border-[#E11D48]/30',
                btnShadow: 'shadow-[4px_4px_0px_0px_#E11D48]',
                btnHoverBg: 'hover:bg-[#E11D48]/5',
                groupHoverBg: 'group-hover:bg-[#E11D48]/5',
                ring: 'ring-[#E11D48]/30',
              },
              {
                hoverShadow: 'hover:shadow-[8px_8px_0px_0px_#D97706]',
                text: 'text-[#D97706]',
                hoverText: 'group-hover:text-[#D97706]',
                bgLight10: 'bg-[#D97706]/10',
                border: 'border-[#D97706]',
                hoverBorder: 'hover:border-[#D97706]',
                groupHoverBorder: 'group-hover:border-[#D97706]',
                border30: 'border-[#D97706]/30',
                btnShadow: 'shadow-[4px_4px_0px_0px_#D97706]',
                btnHoverBg: 'hover:bg-[#D97706]/5',
                groupHoverBg: 'group-hover:bg-[#D97706]/5',
                ring: 'ring-[#D97706]/30',
              },
              {
                hoverShadow: 'hover:shadow-[8px_8px_0px_0px_#0284C7]',
                text: 'text-[#0284C7]',
                hoverText: 'group-hover:text-[#0284C7]',
                bgLight10: 'bg-[#0284C7]/10',
                border: 'border-[#0284C7]',
                hoverBorder: 'hover:border-[#0284C7]',
                groupHoverBorder: 'group-hover:border-[#0284C7]',
                border30: 'border-[#0284C7]/30',
                btnShadow: 'shadow-[4px_4px_0px_0px_#0284C7]',
                btnHoverBg: 'hover:bg-[#0284C7]/5',
                groupHoverBg: 'group-hover:bg-[#0284C7]/5',
                ring: 'ring-[#0284C7]/30',
              },
              {
                hoverShadow: 'hover:shadow-[8px_8px_0px_0px_#7C3AED]',
                text: 'text-[#7C3AED]',
                hoverText: 'group-hover:text-[#7C3AED]',
                bgLight10: 'bg-[#7C3AED]/10',
                border: 'border-[#7C3AED]',
                hoverBorder: 'hover:border-[#7C3AED]',
                groupHoverBorder: 'group-hover:border-[#7C3AED]',
                border30: 'border-[#7C3AED]/30',
                btnShadow: 'shadow-[4px_4px_0px_0px_#7C3AED]',
                btnHoverBg: 'hover:bg-[#7C3AED]/5',
                groupHoverBg: 'group-hover:bg-[#7C3AED]/5',
                ring: 'ring-[#7C3AED]/30',
              }
            ];
            const theme = themes[index % themes.length];

            return (
              <div
                key={project.id}
                onClick={() => handleProjectClick(project.id)}
                className={`relative bg-white rounded-tr-[40px] rounded-bl-[40px] rounded-tl-2xl rounded-br-2xl border border-neutral-200 ${theme.hoverBorder} shadow-[4px_4px_0px_0px_rgba(0,0,0,0.03)] ${theme.hoverShadow} hover:-translate-x-1 hover:-translate-y-1 cursor-pointer transition-all duration-300 flex flex-col group p-6 pt-16 min-h-[320px] hover:z-20`}
              >
                {/* Floating logo/icon circular badge */}
                <div className={`absolute -top-[26px] left-6 w-32 h-32 bg-white border border-neutral-200 ${theme.groupHoverBorder} rounded-tr-[32px] rounded-bl-[32px] rounded-tl-2xl rounded-br-2xl shadow-md flex items-center justify-center p-1.5 z-10 transition-all duration-300 group-hover:scale-110 group-hover:rotate-3`}>
                  {project.logo_url ? (
                    <img src={project.logo_url} alt={project.name} className="w-full h-full object-contain rounded-tr-[26px] rounded-bl-[26px] rounded-tl-md rounded-br-md" />
                  ) : (
                    <div className={`w-full h-full rounded-tr-[26px] rounded-bl-[26px] rounded-tl-md rounded-br-md ${theme.bgLight10} flex items-center justify-center ${theme.text}`}>
                      <i className="fas fa-warehouse text-5xl"></i>
                    </div>
                  )}
                </div>

                {/* Header Area */}
                <div className="flex justify-between items-start mb-5 gap-4">
                  {/* Empty spacer block on the left to prevent overlap with the absolute badge */}
                  <div className="w-32 shrink-0 h-1" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-3 w-fit">
                      <h3 className={`text-xl font-extrabold text-neutral-900 tracking-tight leading-snug ${theme.hoverText} transition-colors duration-200 line-clamp-2 w-fit`}>
                        {project.name}
                      </h3>
                      {project.logo_url && (
                        <img src={project.logo_url} alt="" className={`w-10 h-10 rounded-full object-contain bg-white border ${theme.border} shadow-sm shrink-0`} />
                      )}
                    </div>
                  </div>
                   <div className="flex flex-col items-end gap-1.5 shrink-0 text-right">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded text-[9px] font-mono font-bold tracking-wider bg-white border ${theme.border30} ${theme.text} uppercase shadow-sm`}>
                      ID: {project.id.slice(0, 8).toUpperCase()}
                    </span>
                    <span className="text-[10px] text-neutral-400 font-semibold tracking-wide flex items-center gap-1">
                      <i className="far fa-calendar-alt text-neutral-400"></i>
                      {formatDate(project.created_at)}
                    </span>
                  </div>
                </div>

                {/* Description Box */}
                {project.description && (
                  <div className={`bg-neutral-50 border-l-[4px] ${theme.border} rounded-r-xl px-4 py-2.5 mb-5 ${theme.groupHoverBg} transition-colors duration-300`}>
                    <p className="text-xs text-neutral-600 leading-relaxed font-medium italic">
                      "{project.description}"
                    </p>
                  </div>
                )}

                {/* Technical Spec Blueprint Cells */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
                  <div className="flex items-center gap-3 p-3.5 bg-neutral-50 rounded-2xl border border-neutral-100 hover:border-neutral-200 transition-all duration-300">
                    <div className={`w-9 h-9 rounded-xl bg-white border border-neutral-200 ${theme.text} flex items-center justify-center shadow-sm shrink-0`}>
                      <i className="fas fa-map-marker-alt text-xs"></i>
                    </div>
                    <div className="min-w-0">
                      <span className="block text-[9px] font-bold uppercase tracking-wider text-neutral-400">Location</span>
                      <span className="block text-xs font-semibold text-neutral-800 truncate" title={project.address}>{project.address}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 p-3.5 bg-neutral-50 rounded-2xl border border-neutral-100 hover:border-neutral-200 transition-all duration-300">
                    <div className={`w-9 h-9 rounded-xl bg-white border border-neutral-200 ${theme.text} flex items-center justify-center shadow-sm shrink-0`}>
                      <i className="fas fa-th-large text-xs"></i>
                    </div>
                    <div className="min-w-0">
                      <span className="block text-[9px] font-bold uppercase tracking-wider text-neutral-400">Layout Grid</span>
                      <span className="block text-xs font-semibold text-neutral-800 truncate">
                        {project.number_of_plots} Units <span className="text-neutral-500 font-normal">({calculateGridDimensions(project.number_of_plots).rows}×{calculateGridDimensions(project.number_of_plots).cols})</span>
                      </span>
                    </div>
                  </div>
                </div>

                {/* Footer Area */}
                <div className="mt-auto pt-5 border-t border-neutral-100 flex items-center justify-between">
                  {/* Agents List */}
                  <div className="flex items-center gap-2">
                    <div
                      className="flex -space-x-2 cursor-pointer hover:scale-105 transition-transform duration-200"
                      onClick={(e) => handleShowAgents(project, e)}
                      title="Click to view all agents"
                    >
                      {project.agents?.slice(0, 3).map((agent, i) => (
                        <div
                          key={i}
                          className="w-8 h-8 rounded-full bg-white border-2 border-white shadow-sm flex items-center justify-center overflow-hidden ring-1 ring-neutral-200"
                        >
                          <div className={`w-full h-full ${theme.bgLight10} flex items-center justify-center text-[10px] font-bold ${theme.text}`}>
                            {(agent.users?.name || 'U').charAt(0).toUpperCase()}
                          </div>
                        </div>
                      ))}
                      {project.agents && project.agents.length > 3 && (
                        <div className={`w-8 h-8 rounded-full bg-white border-2 border-white flex items-center justify-center text-[10px] font-bold ${theme.text} shadow-sm ring-1 ${theme.ring}`}>
                          +{project.agents.length - 3}
                        </div>
                      )}
                    </div>
                    {project.agents && project.agents.length > 0 && (
                      <span className="text-[9px] font-bold text-neutral-400 uppercase tracking-wider">Members</span>
                    )}
                  </div>

                  {/* CTA Button */}
                  <button
                    className={`inline-flex items-center justify-center px-5 py-2.5 bg-white ${theme.btnHoverBg} ${theme.text} font-extrabold text-xs uppercase tracking-wider rounded-xl ${theme.btnShadow} hover:shadow-none hover:translate-x-0.5 hover:translate-y-0.5 transition-all duration-200 cursor-pointer gap-2 shrink-0 border ${theme.border}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleProjectClick(project.id);
                    }}
                  >
                    {project.logo_url && (
                      <img src={project.logo_url} alt="" className={`w-5 h-5 rounded-full object-contain border ${theme.border} mr-0.5 shrink-0 bg-white`} />
                    )}
                    <span>Manage Project</span>
                    <i className="fas fa-arrow-right text-[10px]"></i>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  )
}

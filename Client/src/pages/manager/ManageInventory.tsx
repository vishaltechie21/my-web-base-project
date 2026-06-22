import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useProfile } from '../../hooks/useProfile'
import type { Project, Plot } from '../../types/project'
import Loader from '../../components/Loader'
import { usePermissions } from '../../components/layout/permissions-context'
import { useAuthorizationAccess } from '../../components/layout/authorization-context'
import { canUserViewUnitsGrid, canUserViewUnitsTable, isPlotHoldOwnedByUser, isPlotSoldOwnedByUser } from '../../utils/unitsAccess'

export default function ManageInventory() {
    const navigate = useNavigate()
    const { data: profile } = useProfile()
    const { hasPermission } = usePermissions()
    const { can } = useAuthorizationAccess()
    const hasTableView = canUserViewUnitsTable(profile ?? null, hasPermission, can)
    const hasGridView = canUserViewUnitsGrid(profile ?? null, hasPermission, can)
    const onlyViewAvailable = hasPermission('view_tooltip_available') &&
        !hasPermission('view_tooltip_hold') &&
        !hasPermission('view_tooltip_strong_hold') &&
        !hasPermission('view_tooltip_sold') &&
        !hasPermission('view_tooltip_registry') &&
        !hasPermission('view_tooltip_resell')
    const [projects, setProjects] = useState<Project[]>([])
    const [selectedProject, setSelectedProject] = useState<Project | null>(null)
    const [plots, setPlots] = useState<(Plot & { blocks: { name: string } | null })[]>([])
    const [loading, setLoading] = useState(true)
    const [fetchingPlots, setFetchingPlots] = useState(false)
    const [statusFilter, setStatusFilter] = useState<'available' | 'hold'>('available')

    // If permission restricts to available-only, lock the filter
    useEffect(() => {
        if (onlyViewAvailable) {
            setStatusFilter('available')
        }
    }, [onlyViewAvailable])
    const [currentPage, setCurrentPage] = useState(1)
    const itemsPerPage = 10
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        async function loadManagerProjects() {
            if (!profile?.id) return
            setLoading(true)
            try {
                // 1. Get all agents under this manager
                const { data: agents, error: agentsError } = await supabase
                    .from('users')
                    .select('id')
                    .eq('parent_id', profile.id)
                    .eq('role', 'agent')

                if (agentsError) throw agentsError

                const agentIds = (agents || []).map(a => a.id)
                if (agentIds.length === 0) {
                    setProjects([])
                    return
                }

                // 2. Get project IDs assigned to these agents
                const { data: assignments, error: assignmentsError } = await supabase
                    .from('project_agents')
                    .select('project_id')
                    .in('agent_id', agentIds)
                    .eq('is_active', true)

                if (assignmentsError) throw assignmentsError

                const projectIds = Array.from(new Set((assignments || []).map(a => a.project_id)))
                if (projectIds.length === 0) {
                    setProjects([])
                    return
                }

                // 3. Get project details
                const { data: projectData, error: projectsError } = await supabase
                    .from('projects')
                    .select('*')
                    .in('id', projectIds)
                    .or('is_hidden.is.null,is_hidden.eq.false')
                    .order('name')

                if (projectsError) throw projectsError
                const normalizedProjects: Project[] = (projectData || []).map((project) => ({
                    ...project,
                    is_hidden: project.is_hidden ?? undefined
                }))

                if (!hasTableView && hasGridView && normalizedProjects.length > 0) {
                    navigate(`/projects/${normalizedProjects[0].id}`, { replace: true })
                    return
                }

                setProjects(normalizedProjects)
            } catch (err) {
                console.error('Error loading manager projects:', err)
                setError(err instanceof Error ? err.message : 'Failed to load projects')
            } finally {
                setLoading(false)
            }
        }

        loadManagerProjects()
    }, [profile?.id, hasTableView, hasGridView, navigate])

    const handleProjectClick = async (project: Project) => {
        setSelectedProject(project)
        setFetchingPlots(true)
        try {
            const statusesToFetch: string[] = onlyViewAvailable ? ['available'] : ['available', 'hold']
            const { data: plotData, error: plotError } = await supabase
                .from('plots')
                .select(`
                    *,
                    blocks (name)
                `)
                .eq('project_id', project.id)
                .in('status', statusesToFetch)
                .order('plot_number')

            if (plotError) throw plotError
            setPlots(plotData || [])
        } catch (err) {
            console.error('Error loading plots:', err)
            setError(err instanceof Error ? err.message : 'Failed to load units')
        } finally {
            setFetchingPlots(false)
        }
    }

    const getStatusBadge = (status: string) => {
        const styles: Record<string, string> = {
            'available': 'bg-emerald-50 text-emerald-700 border-emerald-100',
            'hold': 'bg-amber-50 text-amber-700 border-amber-100',
            'strong_hold': 'bg-purple-50 text-purple-700 border-purple-100'
        }
        return styles[status] || 'bg-gray-50 text-gray-700 border-gray-100'
    }

    const filteredPlots = plots.filter(p => {
        const isSuperUser = profile?.role === 'administrator' || profile?.role === 'organization'
        if (p.status === 'hold' && !isSuperUser && hasPermission('view_own_held_units')) {
            if (!isPlotHoldOwnedByUser(p, profile)) return false
        }
        if (p.status === 'strong_hold' && !isSuperUser && hasPermission('view_own_strong_held_units')) {
            if (!isPlotHoldOwnedByUser(p, profile)) return false
        }
        if (p.status === 'sold' && !isSuperUser && hasPermission('view_own_booked_units')) {
            if (!isPlotSoldOwnedByUser(p, profile)) return false
        }
        return p.status === statusFilter
    })
    const totalPages = Math.ceil(filteredPlots.length / itemsPerPage)
    const paginatedPlots = filteredPlots.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage)

    const handleStatusFilterChange = (status: 'available' | 'hold') => {
        setStatusFilter(status)
        setCurrentPage(1)
    }

    if (loading) return <Loader label="Loading your projects..." />

    if (!hasTableView) {
        if (hasGridView) {
            return (
                <div className="mx-auto w-full max-w-7xl p-6">
                    <div className="text-center py-12">
                        <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-4">
                            <i className="fas fa-warehouse text-neutral-400 text-2xl"></i>
                        </div>
                        <h2 className="text-2xl font-bold text-neutral-900 mb-2">No Projects Assigned</h2>
                        <p className="text-neutral-600">You have grid layout access, but there are no projects currently assigned to your team.</p>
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
                    <p className="text-neutral-600">You do not have permission to view the manage inventory list.</p>
                </div>
            </div>
        )
    }

    if (selectedProject) {
        return (
            <div className="mx-auto w-full max-w-7xl pb-12 p-4">
                <div className="mb-8">
                    <button 
                        onClick={() => setSelectedProject(null)}
                        className="mb-4 text-sm font-medium text-primary hover:text-primary-dark transition-colors flex items-center gap-2 cursor-pointer"
                    >
                        <i className="fas fa-arrow-left"></i>
                        Back to Projects
                    </button>
                    <h1 className="text-3xl font-bold text-neutral-800">
                         {selectedProject.name} - Inventory
                    </h1>
                    <p className="text-neutral-500 mt-1">
                        Showing {statusFilter} units for your team's project.
                    </p>
                </div>

                <div className="flex flex-col sm:flex-row items-center justify-between mb-6 gap-4">
                    <div className="flex bg-neutral-100 p-1.5 rounded-2xl border border-neutral-200 shadow-inner self-start w-full sm:w-auto">
                        <button
                            onClick={() => handleStatusFilterChange('available')}
                            className={`px-8 py-3 rounded-xl text-sm font-bold transition-all duration-200 flex items-center gap-2 ${
                                statusFilter === 'available'
                                    ? 'bg-white text-emerald-600 shadow-sm border border-neutral-100'
                                    : 'text-neutral-500 hover:text-neutral-700 hover:bg-neutral-50 cursor-pointer border border-transparent'
                            }`}
                        >
                            <i className={`fas fa-circle-check ${statusFilter === 'available' ? 'text-emerald-500' : 'text-neutral-400'}`}></i>
                            AVAILABLE
                        </button>
                        {!onlyViewAvailable && (
                            <button
                                onClick={() => handleStatusFilterChange('hold')}
                                className={`px-8 py-3 rounded-xl text-sm font-bold transition-all duration-200 flex items-center gap-2 ${
                                    statusFilter === 'hold'
                                        ? 'bg-white text-amber-600 shadow-sm border border-neutral-100'
                                        : 'text-neutral-500 hover:text-neutral-700 hover:bg-neutral-50 cursor-pointer border border-transparent'
                                }`}
                            >
                                <i className={`fas fa-hand-paper ${statusFilter === 'hold' ? 'text-amber-500' : 'text-neutral-400'}`}></i>
                                HOLD
                            </button>
                        )}
                    </div>

                    <div className="bg-white px-6 py-3 rounded-2xl shadow-sm border border-neutral-100 min-w-[140px] relative overflow-hidden hidden md:block w-full sm:w-auto self-start sm:self-auto">
                        <div className="absolute top-0 right-0 w-1 h-full bg-primary/20"></div>
                        <span className="text-sm font-semibold text-neutral-500 uppercase tracking-wider block text-right">
                             {statusFilter.toUpperCase()} COUNT
                        </span>
                        <div className="flex items-baseline justify-end gap-2">
                             <span className="text-2xl font-bold text-neutral-800">
                                {fetchingPlots ? '...' : filteredPlots.length}
                             </span>
                        </div>
                    </div>
                </div>

                {fetchingPlots ? (
                    <div className="flex justify-center p-12">
                        <Loader label="Fetching units..." />
                    </div>
                ) : (
                    <div className="bg-white rounded-2xl shadow-sm border border-neutral-100 overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="bg-neutral-50 border-b border-neutral-100">
                                        <th className="px-6 py-4 text-sm font-bold text-neutral-600 uppercase tracking-wider">Unit Number</th>
                                        <th className="px-6 py-4 text-sm font-bold text-neutral-600 uppercase tracking-wider">Block/Sector</th>
                                        <th className="px-6 py-4 text-sm font-bold text-neutral-600 uppercase tracking-wider">Status</th>
                                        <th className="px-6 py-4 text-sm font-bold text-neutral-600 uppercase tracking-wider">Size</th>
                                        <th className="px-6 py-4 text-sm font-bold text-neutral-600 uppercase tracking-wider">Price</th>
                                        {statusFilter === 'hold' && (
                                            <th className="px-6 py-4 text-sm font-bold text-neutral-600 uppercase tracking-wider">Status Date</th>
                                        )}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-neutral-100">
                                    {paginatedPlots.map((plot) => (
                                        <tr key={plot.id} className="hover:bg-neutral-50 transition-colors group">
                                            <td className="px-6 py-4 font-bold text-neutral-800 group-hover:text-primary transition-colors">{plot.plot_number}</td>
                                            <td className="px-6 py-4">
                                                <div className="flex items-center gap-2">
                                                    <div className="w-2 h-2 rounded-full bg-primary/30"></div>
                                                    {plot.blocks?.name || <span className="text-neutral-400 italic text-sm">No Block</span>}
                                                </div>
                                            </td>
                                            <td className="px-6 py-4">
                                                <span className={`px-3 py-1 rounded-full text-[10px] font-black border tracking-wider ${getStatusBadge(plot.status)}`}>
                                                    {plot.status.replace('_', ' ').toUpperCase()}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4 text-neutral-600 text-sm font-medium">
                                                {plot.plot_size || 'N/A'} <span className="text-[10px] text-neutral-400">SQFT</span>
                                            </td>
                                            <td className="px-6 py-4 text-neutral-800 font-black">
                                                ₹{plot.price ? Number(plot.price).toLocaleString() : 'N/A'}
                                            </td>
                                            {statusFilter === 'hold' && (
                                                <td className="px-6 py-4 text-neutral-500 text-sm font-medium italic">
                                                    {plot.updated_at ? new Date(plot.updated_at).toLocaleDateString() : '—'}
                                                </td>
                                            )}
                                        </tr>
                                    ))}
                                    {paginatedPlots.length === 0 && (
                                        <tr>
                                            <td colSpan={statusFilter === 'hold' ? 6 : 5} className="px-6 py-12 text-center text-neutral-500 italic">
                                                No {statusFilter} units found for this project.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {/* Pagination Controls */}
                        {totalPages > 1 && (
                            <div className="px-6 py-4 bg-neutral-50 border-t border-neutral-100 flex items-center justify-between">
                                <div className="text-sm text-neutral-500 font-medium">
                                    Showing <span className="font-bold text-neutral-800">{(currentPage - 1) * itemsPerPage + 1}</span> to <span className="font-bold text-neutral-800">{Math.min(currentPage * itemsPerPage, filteredPlots.length)}</span> of <span className="font-bold text-neutral-800">{filteredPlots.length}</span> units
                                </div>
                                <div className="flex gap-2">
                                    <button
                                        onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                                        disabled={currentPage === 1}
                                        className={`px-4 py-2 rounded-lg text-sm font-bold border transition-all ${
                                            currentPage === 1
                                                ? 'bg-neutral-100 text-neutral-400 border-neutral-200 cursor-not-allowed'
                                                : 'bg-white text-neutral-700 border-neutral-200 hover:bg-neutral-50 hover:border-primary-200 hover:text-primary cursor-pointer shadow-sm active:scale-95'
                                        }`}
                                    >
                                        <i className="fas fa-chevron-left mr-2"></i>
                                        Previous
                                    </button>
                                    <div className="flex items-center px-4 bg-white rounded-lg border border-neutral-200 text-sm font-black text-primary shadow-sm">
                                        {currentPage} / {totalPages}
                                    </div>
                                    <button
                                        onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                                        disabled={currentPage === totalPages}
                                        className={`px-4 py-2 rounded-lg text-sm font-bold border transition-all ${
                                            currentPage === totalPages
                                                ? 'bg-neutral-100 text-neutral-400 border-neutral-200 cursor-not-allowed'
                                                : 'bg-white text-neutral-700 border-neutral-200 hover:bg-neutral-50 hover:border-primary-200 hover:text-primary cursor-pointer shadow-sm active:scale-95'
                                        }`}
                                    >
                                        Next
                                        <i className="fas fa-chevron-right ml-2"></i>
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>
        )
    }

    return (
        <div className="mx-auto w-full max-w-7xl p-4">
            <div className="mb-10">
                <div className="flex items-center mb-4">
                    <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-5 shadow-lg">
                        <i className="fas fa-warehouse text-white text-xl"></i>
                    </div>
                    <div>
                        <h1 className="text-4xl font-bold text-neutral-800 mb-2">Manage Inventory</h1>
                        <p className="text-neutral-600 text-lg">Assigned projects for your team</p>
                    </div>
                </div>
            </div>

            {error && (
                <div className="mb-6 bg-red-50 border border-red-100 text-red-600 p-4 rounded-xl flex items-center gap-3">
                    <i className="fas fa-exclamation-circle"></i>
                    {error}
                </div>
            )}

            {projects.length === 0 ? (
                <div className="bg-white p-16 rounded-2xl shadow-sm border border-neutral-100 text-center">
                    <div className="inline-flex items-center justify-center w-20 h-20 bg-neutral-100 rounded-full mb-6">
                        <i className="fas fa-folder-open text-neutral-400 text-3xl"></i>
                    </div>
                    <h3 className="text-xl font-semibold text-neutral-900 mb-2">No projects assigned</h3>
                    <p className="text-neutral-500 max-w-md mx-auto">
                        There are no projects currently assigned to any members of your team.
                    </p>
                </div>
            ) : (
                <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
                    {projects.map((project) => (
                        <div
                            key={project.id}
                            onClick={() => handleProjectClick(project)}
                            className="bg-white rounded-2xl shadow-lg border border-neutral-100 cursor-pointer hover:shadow-xl transition-all duration-300 overflow-hidden flex flex-col md:flex-row group"
                        >
                            <div className="w-full md:w-48 bg-neutral-50 flex items-center justify-center border-b md:border-b-0 md:border-r border-neutral-100 shrink-0 relative overflow-hidden">
                                {project.logo_url ? (
                                    <img src={project.logo_url} alt={project.name} className="w-full h-full object-contain p-4 group-hover:scale-110 transition-transform duration-500" />
                                ) : (
                                    <div className="p-8">
                                        <i className="fas fa-warehouse text-primary/30 text-5xl"></i>
                                    </div>
                                )}
                                <div className="absolute top-0 left-0 w-1 h-full bg-primary opacity-0 group-hover:opacity-100 transition-opacity"></div>
                            </div>
                            <div className="flex-1 p-6 flex flex-col justify-between">
                                <div>
                                    <h3 className="text-2xl font-bold text-neutral-800 mb-2 group-hover:text-primary transition-colors line-clamp-1">{project.name}</h3>
                                    <p className="text-sm text-neutral-500 flex items-center gap-2 mb-4">
                                        <i className="fas fa-map-marker-alt text-primary/70"></i>
                                        <span className="line-clamp-1">{project.address || 'No address provided'}</span>
                                    </p>
                                    <div className="flex items-center gap-4">
                                        <div className="px-3 py-1 bg-primary/5 text-primary text-xs font-bold rounded-full border border-primary/10">
                                            {project.number_of_plots} TOTAL UNITS
                                        </div>
                                    </div>
                                </div>
                                <div className="mt-6 flex items-center justify-between text-primary font-bold text-sm">
                                    <span>Manage Units</span>
                                    <i className="fas fa-arrow-right group-hover:translate-x-1 transition-transform"></i>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    )
}


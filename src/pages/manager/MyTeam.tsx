import { useEffect, useState } from 'react'
import { supabase } from '../../../supabase/lib/supabase'
import { useProfile } from '../../hooks/useProfile'
import type { CrmUserProfile } from '../../types/user'
import Swal from 'sweetalert2'

function StatCard({ title, value, icon }: {
    title: string
    value: string
    icon: string
}) {
    return (
        <div className="bg-white p-6 rounded-lg shadow-lg border">
            <div className="flex items-center">
                <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center mr-4">
                    <i className={`${icon} text-xl text-primary`}></i>
                </div>
                <div>
                    <p className="text-sm font-medium text-neutral-600">{title}</p>
                    <p className="text-2xl font-bold text-neutral-900">{value}</p>
                </div>
            </div>
        </div>
    )
}

export default function MyTeam() {
  const { data: profile } = useProfile()
  const [agents, setAgents] = useState<CrmUserProfile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [agentLeadCounts, setAgentLeadCounts] = useState<Record<string, number>>({})
  const [teamStats, setTeamStats] = useState({
    totalLeads: 0,
    qualifiedLeads: 0,
    conversionRate: 0
  })

  useEffect(() => {
    let isMounted = true

    async function loadAgents() {
      try {
        if (!profile?.id) return

        // Get all agents under this manager
        const { data: agentData, error: agentError } = await supabase
          .from('users')
          .select('*')
          .eq('parent_id', profile.id)
          .eq('role', 'agent')
          .order('created_at', { ascending: false })

        if (agentError) throw agentError

        if (isMounted) {
          setAgents(agentData as CrmUserProfile[] ?? [])
          setError(null)

          // Fetch lead counts for each agent
          if (agentData && agentData.length > 0) {
            const agentIds = agentData.map(agent => agent.id)
            const { data: leadsData, error: leadsError } = await supabase
              .from('leads')
              .select('assigned_to')
              .in('assigned_to', agentIds)

            if (!leadsError && leadsData) {
              // Count leads per agent
              const counts: Record<string, number> = {}
              leadsData.forEach(lead => {
                if (lead.assigned_to) {
                  counts[lead.assigned_to] = (counts[lead.assigned_to] || 0) + 1
                }
              })
              setAgentLeadCounts(counts)
            }
          }
        }
      } catch (e) {
        if (isMounted) {
          console.error('Error loading agents:', e)
          setError(e instanceof Error ? e.message : 'Failed to load agents')
        }
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    async function loadTeamStats() {
      try {
        if (!profile?.id) return

        // Get all agent IDs under this manager
        const { data: agentData, error: agentError } = await supabase
          .from('users')
          .select('id')
          .eq('parent_id', profile.id)
          .eq('role', 'agent')

        if (agentError) throw agentError

        if (!agentData || agentData.length === 0) {
          if (isMounted) {
            setTeamStats({ totalLeads: 0, qualifiedLeads: 0, conversionRate: 0 })
          }
          return
        }

        const agentIds = agentData.map(agent => agent.id)

        // Get total leads assigned to these agents
        const { data: totalLeadsData, error: totalLeadsError } = await supabase
          .from('leads')
          .select('id')
          .in('assigned_to', agentIds)

        if (totalLeadsError) throw totalLeadsError

        // Get qualified leads (status = 'Qualified') assigned to these agents
        const { data: qualifiedLeadsData, error: qualifiedLeadsError } = await supabase
          .from('leads')
          .select('id')
          .in('assigned_to', agentIds)
          .eq('status', 'Qualified')

        if (qualifiedLeadsError) throw qualifiedLeadsError

        const totalLeads = totalLeadsData?.length || 0
        const qualifiedLeads = qualifiedLeadsData?.length || 0
        const conversionRate = totalLeads > 0 ? Math.round((qualifiedLeads / totalLeads) * 100) : 0

        if (isMounted) {
          setTeamStats({
            totalLeads,
            qualifiedLeads,
            conversionRate
          })
        }
      } catch (e) {
        if (isMounted) {
          console.error('Error loading team stats:', e)
        }
      }
    }

    loadAgents()
    loadTeamStats()

    return () => {
      isMounted = false
    }
  }, [profile?.id])

    const handleEditAgent = (agent: CrmUserProfile) => {
        Swal.fire({
            title: 'Edit Agent',
            html: `
        <div class="text-left">
          <div class="mb-4">
            <label class="block text-sm font-medium text-neutral-700 mb-2">Agent Name</label>
            <input id="agentName" class="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary" value="${agent.name}" />
          </div>
          <div class="mb-4">
            <label class="block text-sm font-medium text-neutral-700 mb-2">Email</label>
            <input id="agentEmail" class="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary" value="${agent.email}" />
          </div>
          <div class="mb-4">
            <label class="block text-sm font-medium text-neutral-700 mb-2">Status</label>
            <select id="agentStatus" class="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary">
              <option value="active" ${agent.status === 'active' ? 'selected' : ''}>Active</option>
              <option value="inactive" ${agent.status === 'inactive' ? 'selected' : ''}>Inactive</option>
            </select>
          </div>
        </div>
      `,
            showCancelButton: true,
            confirmButtonText: 'Save Changes',
            cancelButtonText: 'Cancel',
            confirmButtonColor: '#3b82f6',
            cancelButtonColor: '#6b7280',
            preConfirm: async () => {
                const name = (document.getElementById('agentName') as HTMLInputElement)?.value
                const email = (document.getElementById('agentEmail') as HTMLInputElement)?.value
                const status = (document.getElementById('agentStatus') as HTMLSelectElement)?.value

                if (!name || !email) {
                    Swal.showValidationMessage('Please fill in all required fields')
                    return false
                }

                try {
                    const { error } = await supabase
                        .from('users')
                        .update({ name, email, status })
                        .eq('id', agent.id)

                    if (error) throw error

                    // Update local state
                    setAgents(prev => prev.map(a => a.id === agent.id ? { ...a, name, email, status: status as "active" | "inactive" | "suspended" } : a))

                    Swal.fire({
                        title: 'Success!',
                        text: 'Agent updated successfully',
                        icon: 'success',
                        confirmButtonColor: '#3b82f6'
                    })
                } catch (error) {
                    Swal.showValidationMessage('Failed to update agent')
                    console.error('Error updating agent:', error)
                }
            }
        })
    }

    const handleAssignLead = (agent: CrmUserProfile) => {
        Swal.fire({
            title: 'Assign Lead',
            text: `Assign a lead to ${agent.name}?`,
            icon: 'question',
            showCancelButton: true,
            confirmButtonText: 'Yes, Assign',
            cancelButtonText: 'Cancel',
            confirmButtonColor: '#3b82f6',
            cancelButtonColor: '#6b7280'
        }).then(async (result) => {
            if (result.isConfirmed) {
                // Here you would implement lead assignment logic
                Swal.fire({
                    title: 'Lead Assignment',
                    text: 'Lead assignment feature will be implemented soon',
                    icon: 'info',
                    confirmButtonColor: '#3b82f6'
                })
            }
        })
    }

    const handleDeleteAgent = (agent: CrmUserProfile) => {
        Swal.fire({
            title: 'Delete Agent',
            text: `Are you sure you want to delete ${agent.name}? This action cannot be undone.`,
            icon: 'warning',
            showCancelButton: true,
            confirmButtonText: 'Yes, Delete',
            cancelButtonText: 'Cancel',
            confirmButtonColor: '#ef4444',
            cancelButtonColor: '#6b7280'
        }).then(async (result) => {
            if (result.isConfirmed) {
                try {
                    const { error } = await supabase
                        .from('users')
                        .delete()
                        .eq('id', agent.id)

                    if (error) throw error

                    // Update local state
                    setAgents(prev => prev.filter(a => a.id !== agent.id))

                    Swal.fire({
                        title: 'Deleted!',
                        text: 'Agent has been deleted successfully',
                        icon: 'success',
                        confirmButtonColor: '#3b82f6'
                    })
                } catch (error) {
                    Swal.fire({
                        title: 'Error!',
                        text: 'Failed to delete agent',
                        icon: 'error',
                        confirmButtonColor: '#3b82f6'
                    })
                    console.error('Error deleting agent:', error)
                }
            }
        })
    }

    if (loading) {
        return (
            <div className="mx-auto w-full max-w-7xl">
                <div className="animate-pulse">
                    {/* Header Skeleton */}
                    <div className="mb-8">
                        <div className="bg-neutral-200 rounded-lg p-6 h-24"></div>
                    </div>

          {/* Metrics Cards Skeleton */}
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 mb-8">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="bg-white rounded-lg shadow-lg border">
                <div className="bg-neutral-200 p-6 h-32"></div>
              </div>
            ))}
          </div>

                    {/* Agents Grid Skeleton */}
                    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                        {[...Array(6)].map((_, i) => (
                            <div key={i} className="bg-white rounded-lg shadow-lg border p-6">
                                <div className="flex items-center mb-4">
                                    <div className="w-12 h-12 bg-neutral-200 rounded-full"></div>
                                    <div className="ml-4">
                                        <div className="h-4 bg-neutral-200 rounded w-24 mb-2"></div>
                                        <div className="h-3 bg-neutral-200 rounded w-32"></div>
                                    </div>
                                </div>
                                <div className="h-16 bg-neutral-200 rounded mb-4"></div>
                                <div className="flex space-x-2">
                                    <div className="h-8 bg-neutral-200 rounded w-16"></div>
                                    <div className="h-8 bg-neutral-200 rounded w-20"></div>
                                    <div className="h-8 bg-neutral-200 rounded w-8"></div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        )
    }

    if (error) {
        return (
            <div className="mx-auto w-full max-w-7xl">
                <div className="mt-4 rounded-lg bg-error-light p-4">
                    <div className="flex">
                        <div className="flex-shrink-0">
                            <i className="fas fa-exclamation-triangle text-error"></i>
                        </div>
                        <div className="ml-3">
                            <h3 className="text-sm font-medium text-error">Error loading agents</h3>
                            <div className="mt-2 text-sm text-error">
                                {error}
                            </div>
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
                <div className="flex items-center mb-4">
                    <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                        <i className="fas fa-users text-white text-xl"></i>
                    </div>
                    <div>
                        <h1 className="text-4xl font-bold text-neutral-800 mb-2">My Team</h1>
                        <p className="text-neutral-600 text-lg">
                            Welcome back, <span className="font-medium">{profile?.name}</span> - Manager
                        </p>
                    </div>
                </div>
            </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 mb-8">
        <StatCard 
          title="Team Size" 
          value={agents.length.toString()} 
          icon="fas fa-users"
        />
        <StatCard 
          title="Active Leads" 
          value={teamStats.totalLeads.toString()} 
          icon="fas fa-chart-bar"
        />
        <StatCard 
          title="Conversion Rate" 
          value={`${teamStats.conversionRate}%`} 
          icon="fas fa-percentage"
        />
      </div>

            {/* Agents Grid */}
            {agents.length === 0 ? (
                <div className="bg-white p-12 rounded-lg shadow-lg border text-center">
                    <i className="fas fa-users text-6xl text-neutral-300 mb-4"></i>
                    <h3 className="text-lg font-medium text-neutral-900 mb-2">No agents found</h3>
                    <p className="text-neutral-500">You don't have any agents assigned to your team yet.</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                    {agents.map((agent) => (
                        <div key={agent.id} className="bg-white rounded-lg shadow-lg border overflow-hidden">
                            {/* Agent Header */}
                            <div className="p-6">
                                <div className="flex items-center justify-between mb-4">
                                    <div className="flex items-center">
                                        <div className="w-12 h-12 bg-success-light rounded-full flex items-center justify-center">
                                            <i className="fas fa-user text-success text-lg"></i>
                                        </div>
                                        <div className="ml-4">
                                            <h3 className="text-lg font-semibold text-neutral-900">{agent.name}</h3>
                                            <p className="text-sm text-neutral-600">{agent.email}</p>
                                        </div>
                                    </div>
                                    <span className={`px-3 py-1 text-xs font-medium rounded-full ${agent.status === 'active'
                                            ? 'bg-success-light text-success'
                                            : 'bg-error-light text-error'
                                        }`}>
                                        {agent.status}
                                    </span>
                                </div>

                                {/* Agent Stats */}
                                <div className="bg-neutral-100 rounded-lg p-4 mb-4">
                                    <div className="text-center">
                                        <div className="text-2xl font-bold text-neutral-900">{agentLeadCounts[agent.id] || 0}</div>
                                        <div className="text-sm text-neutral-600">Leads</div>
                                    </div>
                                </div>

                                {/* Action Buttons */}
                                <div className="flex space-x-2">
                                    <button
                                        onClick={() => handleEditAgent(agent)}
                                        className="flex-1 bg-primary-100 text-primary px-3 py-2 rounded-md text-sm font-medium hover:bg-primary-200 transition-colors duration-200 flex items-center justify-center"
                                    >
                                        <i className="fas fa-pen-to-square mr-2"></i>
                                        Edit
                                    </button>
                                    <button
                                        onClick={() => handleAssignLead(agent)}
                                        className="flex-1 bg-warning-light text-warning px-3 py-2 rounded-md text-sm font-medium hover:bg-warning-light/80 transition-colors duration-200 flex items-center justify-center"
                                    >
                                        <i className="fas fa-list-check mr-2"></i>
                                        Assign Lead
                                    </button>
                                    <button
                                        onClick={() => handleDeleteAgent(agent)}
                                        className="text-error px-3 py-2 rounded-md text-sm font-medium hover:bg-error-light transition-colors duration-200 flex items-center justify-center"
                                    >
                                        <i className="fas fa-trash-can"></i>
                                    </button>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    )
}

import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Swal from 'sweetalert2'
import { UserService } from '../../services/userService'
import { useProfile } from '../../hooks/useProfile'
import { mapToCrmUserProfile, type CrmUserProfile } from '../../types/user'
import { usePermissions } from '../../components/layout/permissions-context'
import { hasTeamAddPermission, hasTeamTransferPermission } from '../../utils/teamAccess'
import { getRoleBasedRoute } from '../../utils/roleBasedRoutes'
import { formatRoleLabel } from '../../utils/permissions'
import TransferAgentsModal from '../../components/TransferAgentsModal'
import { supabase } from '../../lib/supabase'
import TaskWidget from '../../components/TaskWidget'

export default function MyTeam() {
    const { data: profile } = useProfile()
    const { hasPermission } = usePermissions()
    const navigate = useNavigate()

    const [agents, setAgents] = useState<CrmUserProfile[]>([])
    const [managers, setManagers] = useState<CrmUserProfile[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [agentLeadCounts, setAgentLeadCounts] = useState<Record<string, number>>({})

    const [showTransferModal, setShowTransferModal] = useState(false)
    const [selectedAgentForTransfer, setSelectedAgentForTransfer] = useState<CrmUserProfile | null>(null)

    const canAddUser = hasTeamAddPermission(hasPermission)
    const canTransferAgents = hasTeamTransferPermission(hasPermission)

    const loadAgents = useCallback(async () => {
        if (!profile?.id) {
            return
        }

        try {
            setLoading(true)
            setError(null)

            const agentData = await UserService.listUsers({
                role: 'agent',
                reporting_manager_id: profile.id,
            })

            setAgents((agentData as unknown as CrmUserProfile[]) ?? [])
            setAgentLeadCounts({})
        } catch (e) {
            console.error('Error loading agents:', e)
            setError(e instanceof Error ? e.message : 'Failed to load agents')
        } finally {
            setLoading(false)
        }
    }, [profile?.id])

    const loadManagers = useCallback(async () => {
        if (!profile?.organization_id || !canTransferAgents) {
            return
        }

        try {
            const { data, error: managersError } = await supabase
                .from('users')
                .select('*')
                .eq('organization_id', profile.organization_id)
                .eq('role', 'manager')
                .eq('status', 'active')

            if (managersError) {
                throw managersError
            }

            const mapped = (data ?? [])
                .map((row) => mapToCrmUserProfile(row))
                .filter((row): row is CrmUserProfile => row !== null)

            setManagers(mapped)
        } catch (e) {
            console.error('Error loading managers for transfer:', e)
        }
    }, [profile?.organization_id, canTransferAgents])

    useEffect(() => {
        void loadAgents()
    }, [loadAgents])

    useEffect(() => {
        void loadManagers()
    }, [loadManagers])

    const handleViewLeads = (agent: CrmUserProfile) => {
        navigate(`/leads/agent/${agent.id}`)
    }

    const handleAddUser = () => {
        if (!profile?.id) {
            return
        }

        const createRoute = getRoleBasedRoute('/team/create', profile.role)
        navigate(`${createRoute}?role=agent&managerId=${profile.id}`)
    }

    const handleOpenTransfer = (agent: CrmUserProfile, event: React.MouseEvent) => {
        event.stopPropagation()
        setSelectedAgentForTransfer(agent)
        setShowTransferModal(true)
    }

    const handleTransferAgents = async (selectedAgentIds: string[], newManagerId: string) => {
        const sourceManagerId =
            profile?.role === 'manager' ? profile.id : selectedAgentForTransfer?.parent_id

        if (!sourceManagerId || !profile) {
            return
        }

        try {
            Swal.fire({
                title: 'Transferring...',
                text: 'Please wait while we transfer agents.',
                allowOutsideClick: false,
                didOpen: () => {
                    Swal.showLoading()
                },
            })

            const { data: newManagerData, error: managerError } = await supabase
                .from('users')
                .select('id, organization_id')
                .eq('id', newManagerId)
                .eq('role', 'manager')
                .single()

            if (managerError || !newManagerData) {
                throw new Error('Failed to fetch new manager details')
            }

            const { data: agentsData, error: agentsError } = await supabase
                .from('users')
                .select('id, parent_id')
                .in('id', selectedAgentIds)
                .eq('parent_id', sourceManagerId)
                .eq('role', 'agent')

            if (agentsError) {
                throw new Error(`Failed to verify agents: ${agentsError.message}`)
            }

            if (!agentsData || agentsData.length !== selectedAgentIds.length) {
                throw new Error('Some agents were not found or do not belong to this manager')
            }

            const { error: updateError } = await supabase
                .from('users')
                .update({
                    parent_id: newManagerId,
                    reporting_manager_id: newManagerId,
                    updated_at: new Date().toISOString(),
                })
                .in('id', selectedAgentIds)

            if (updateError) {
                throw new Error(`Failed to transfer agents: ${updateError.message}`)
            }

            setShowTransferModal(false)
            setSelectedAgentForTransfer(null)
            await loadAgents()

            await Swal.fire({
                title: 'Success!',
                text: `${selectedAgentIds.length} agent(s) transferred successfully.`,
                icon: 'success',
                confirmButtonText: 'OK',
            })
        } catch (err) {
            console.error('Error transferring agents:', err)
            await Swal.fire({
                title: 'Error!',
                text: err instanceof Error ? err.message : 'Failed to transfer agents',
                icon: 'error',
                confirmButtonText: 'OK',
            })
        }
    }

    const handleEditAgent = (agent: CrmUserProfile, event?: React.MouseEvent) => {
        event?.stopPropagation()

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
          <div class="mb-4">
            <label class="block text-sm font-medium text-neutral-700 mb-2">Member ID (CallerDesk)</label>
            <input id="agentCallerDeskId" class="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary" value="${agent.callerdesk_member_id || ''}" placeholder="Enter CallerDesk Member ID" />
          </div>
          <div class="mb-4">
             <label class="flex items-center space-x-2">
              <input type="checkbox" id="agentCallerDesk" class="rounded border-neutral-300 text-primary focus:ring-primary" ${agent.preferences?.is_available_for_callerdesk ? 'checked' : ''} />
              <span class="text-sm font-medium text-neutral-700">Available for CallerDesk</span>
            </label>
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
                const callerdesk_member_id = (document.getElementById('agentCallerDeskId') as HTMLInputElement)?.value
                const is_available_for_callerdesk = (document.getElementById('agentCallerDesk') as HTMLInputElement)?.checked

                if (!name || !email) {
                    Swal.showValidationMessage('Please fill in all required fields')
                    return false
                }

                try {
                    const parsedCallerdeskMemberId = callerdesk_member_id
                        ? Number.parseInt(callerdesk_member_id, 10)
                        : null
                    const finalCallerdeskMemberId = Number.isNaN(parsedCallerdeskMemberId as number) ? null : parsedCallerdeskMemberId
                    const preferences = {
                        ...(agent.preferences as Record<string, unknown> || {}),
                        is_available_for_callerdesk,
                    }

                    const updateData = {
                        name,
                        email,
                        status: status as 'active' | 'inactive' | 'suspended',
                        callerdesk_member_id: finalCallerdeskMemberId,
                        preferences,
                    }

                    await UserService.updateEmployeeProfile(agent.id, updateData)

                    setAgents((prev) => prev.map((a) => (a.id === agent.id ? ({
                        ...a,
                        ...updateData,
                    } as unknown as CrmUserProfile) : a)))

                    Swal.fire({
                        title: 'Success!',
                        text: 'Agent updated successfully',
                        icon: 'success',
                        confirmButtonColor: '#3b82f6',
                    })
                } catch (updateError) {
                    Swal.showValidationMessage('Failed to update agent')
                    console.error('Error updating agent:', updateError)
                }
            },
        })
    }

    const handleAssignLead = (agent: CrmUserProfile, event: React.MouseEvent) => {
        event.stopPropagation()

        Swal.fire({
            title: 'Assign Lead',
            text: `Assign a lead to ${agent.name}?`,
            icon: 'question',
            showCancelButton: true,
            confirmButtonText: 'Yes, Assign',
            cancelButtonText: 'Cancel',
            confirmButtonColor: '#3b82f6',
            cancelButtonColor: '#6b7280',
        }).then(async (result) => {
            if (result.isConfirmed) {
                Swal.fire({
                    title: 'Lead Assignment',
                    text: 'Lead assignment feature will be implemented soon',
                    icon: 'info',
                    confirmButtonColor: '#3b82f6',
                })
            }
        })
    }

    const roleLabel = formatRoleLabel(profile?.role ?? null)
    const transferManager =
        profile?.role === 'manager'
            ? profile
            : managers.find((manager) => manager.id === selectedAgentForTransfer?.parent_id) ?? null

    if (loading) {
        return (
            <div className="mx-auto w-full max-w-7xl">
                <div className="animate-pulse">
                    <div className="mb-8">
                        <div className="bg-neutral-200 rounded-lg p-6 h-24"></div>
                    </div>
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
                            <div className="mt-2 text-sm text-error">{error}</div>
                        </div>
                    </div>
                </div>
            </div>
        )
    }

    return (
        <div className="mx-auto w-full max-w-7xl">
            <div className="mb-8">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center">
                        <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                            <i className="fas fa-users text-white text-xl"></i>
                        </div>
                        <div>
                            <h1 className="text-4xl font-bold text-neutral-800 mb-2">My Team</h1>
                            <p className="text-neutral-600 text-lg">
                                Welcome back, <span className="font-medium">{profile?.name}</span> — {roleLabel}
                            </p>
                        </div>
                    </div>
                    {canAddUser && (
                        <button
                            type="button"
                            onClick={handleAddUser}
                            className="inline-flex items-center justify-center rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-white shadow hover:bg-primary-dark transition-colors"
                        >
                            <i className="fas fa-user-plus mr-2" aria-hidden></i>
                            Add User
                        </button>
                    )}
                </div>
            </div>

            {agents.length === 0 ? (
                <div className="bg-white p-12 rounded-lg shadow-lg border text-center">
                    <i className="fas fa-users text-6xl text-neutral-300 mb-4"></i>
                    <h3 className="text-lg font-medium text-neutral-900 mb-2">No agents found</h3>
                    <p className="text-neutral-500 mb-6">
                        You don&apos;t have any agents assigned to your team yet.
                    </p>
                    {canAddUser && (
                        <button
                            type="button"
                            onClick={handleAddUser}
                            className="inline-flex items-center justify-center rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-white shadow hover:bg-primary-dark transition-colors"
                        >
                            <i className="fas fa-user-plus mr-2" aria-hidden></i>
                            Add User
                        </button>
                    )}
                </div>
            ) : (
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                    {agents.map((agent) => (
                        <div
                            key={agent.id}
                            onClick={() => handleViewLeads(agent)}
                            className="bg-white rounded-lg shadow-lg border overflow-hidden cursor-pointer hover:shadow-xl transition"
                        >
                            <div className="p-6">
                                <div className="flex items-center justify-between mb-4">
                                    <div className="flex items-center">
                                        <div className="w-12 h-12 bg-success-light rounded-full flex items-center justify-center">
                                            {agent.profile_image ? (
                                                <img src={agent.profile_image} alt={agent.name} className="w-12 h-12 rounded-full" />
                                            ) : (
                                                <i className="fas fa-user text-success text-lg"></i>
                                            )}
                                        </div>
                                        <div className="ml-4">
                                            <h3 className="text-lg font-semibold text-neutral-900">{agent.name}</h3>
                                            <p className="text-sm text-neutral-600">{agent.email}</p>
                                        </div>
                                    </div>
                                    <span
                                        className={`px-3 py-1 text-xs font-medium rounded-full ${
                                            agent.status === 'active'
                                                ? 'bg-success-light text-success'
                                                : 'bg-error-light text-error'
                                        }`}
                                    >
                                        {agent.status}
                                    </span>
                                </div>

                                <div className="bg-neutral-100 rounded-lg p-4">
                                    <div className="text-center">
                                        <div className="text-2xl font-bold text-neutral-900">
                                            {agentLeadCounts[agent.id] || 0}
                                        </div>
                                        <div className="text-sm text-neutral-600">Leads</div>
                                    </div>
                                </div>

                                <div className="flex flex-col">
                                    <div
                                        onClick={(e) => {
                                            e.stopPropagation()
                                            handleViewLeads(agent)
                                        }}
                                        className="inline-flex items-center justify-center py-3 text-sm text-primary group-hover:text-primary-dark transition-colors duration-200"
                                    >
                                        <i className="fas fa-eye mr-2"></i>
                                        <span className="font-medium">Click to view leads</span>
                                        <i className="fas fa-arrow-right ml-2"></i>
                                    </div>

                                    <div className="flex flex-wrap gap-2">
                                        <button
                                            type="button"
                                            onClick={(e) => handleEditAgent(agent, e)}
                                            className="flex-1 min-w-[7rem] bg-primary-100 text-primary px-3 py-2 rounded-md text-sm font-medium hover:bg-primary-200 transition-colors duration-200 flex items-center justify-center"
                                        >
                                            <i className="fas fa-pen-to-square mr-2"></i>
                                            Edit
                                        </button>
                                        {canTransferAgents && (
                                            <button
                                                type="button"
                                                onClick={(e) => handleOpenTransfer(agent, e)}
                                                className="flex-1 min-w-[7rem] bg-info-light text-info px-3 py-2 rounded-md text-sm font-medium hover:bg-info-light/80 transition-colors duration-200 flex items-center justify-center"
                                            >
                                                <i className="fas fa-exchange-alt mr-2"></i>
                                                Transfer
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            onClick={(e) => handleAssignLead(agent, e)}
                                            className="flex-1 min-w-[7rem] bg-warning-light text-warning px-3 py-2 rounded-md text-sm font-medium hover:bg-warning-light/80 transition-colors duration-200 flex items-center justify-center"
                                        >
                                            <i className="fas fa-list-check mr-2"></i>
                                            Assign Lead
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {showTransferModal && selectedAgentForTransfer && (
                <TransferAgentsModal
                    show={showTransferModal}
                    onClose={() => {
                        setShowTransferModal(false)
                        setSelectedAgentForTransfer(null)
                    }}
                    manager={transferManager}
                    agents={[selectedAgentForTransfer]}
                    allManagers={managers}
                    onTransferAgents={handleTransferAgents}
                />
            )}

            <TaskWidget user={profile ?? null} />
        </div>
    )
}

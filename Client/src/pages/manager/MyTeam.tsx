import { useCallback, useEffect, useState, useMemo } from 'react'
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

interface TreeNode {
    member: CrmUserProfile
    children: TreeNode[]
}

interface TeamNodeProps {
    node: TreeNode
    depth: number
    onEdit: (agent: CrmUserProfile, event: React.MouseEvent) => void
    onTransfer: (agent: CrmUserProfile, event: React.MouseEvent) => void
    onAssignLead: (agent: CrmUserProfile, event: React.MouseEvent) => void
    onViewLeads: (agent: CrmUserProfile) => void
    canTransfer: boolean
    currentUserId?: string
    leadCount: number
    renderTreeNodes: (nodes: TreeNode[], depth: number) => React.ReactNode
}

function TeamNode({
    node,
    depth,
    onEdit,
    onTransfer,
    onAssignLead,
    onViewLeads,
    canTransfer,
    currentUserId,
    leadCount,
    renderTreeNodes
}: TeamNodeProps) {
    const [isExpanded, setIsExpanded] = useState(true)
    const { member, children } = node
    const hasReports = children.length > 0
    const totalReports = useMemo(() => {
        let count = children.length
        const countAll = (n: TreeNode): number => {
            let c = n.children.length
            n.children.forEach(child => c += countAll(child))
            return c
        }
        children.forEach(child => count += countAll(child))
        return count
    }, [children])

    const getRoleBadgeColor = (role: string) => {
        switch (role) {
            case 'manager':
                return 'bg-primary/10 text-primary'
            case 'hr':
                return 'bg-warning/10 text-warning'
            case 'agent':
                return 'bg-success/10 text-success'
            default:
                return 'bg-neutral-100 text-neutral-600'
        }
    }

    return (
        <div className="relative group/node">
            {/* Horizontal line connector for child nodes */}
            {depth > 0 && (
                <div className="absolute top-8 -left-8 w-8 h-px bg-neutral-200" />
            )}

            <div className="bg-background-secondary p-5 rounded-lg shadow border border-neutral-200 hover:shadow-md transition duration-200">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-center flex-1 min-w-0" onClick={() => onViewLeads(member)}>
                        <div className="cursor-pointer w-10 h-10 bg-success-light rounded-full flex items-center justify-center flex-shrink-0">
                            {member.profile_image ? (
                                <img src={member.profile_image} alt={member.name} className="w-10 h-10 rounded-full" />
                            ) : (
                                <i className="fas fa-user text-success text-base"></i>
                            )}
                        </div>
                        <div className="ml-3 min-w-0 cursor-pointer">
                            <div className="flex items-center gap-2">
                                <span className="font-semibold text-neutral-900 truncate">{member.name}</span>
                                <span className={`px-2 py-0.5 text-[10px] font-medium rounded-full ${getRoleBadgeColor(member.role)}`}>
                                    {member.role}
                                </span>
                            </div>
                            <p className="text-xs text-neutral-600 truncate">{member.email}</p>
                        </div>
                    </div>

                    <div className="flex items-center gap-6 flex-wrap md:flex-nowrap">
                        <div className="flex items-center gap-4 text-center">
                            <div>
                                <div className="text-sm font-bold text-neutral-900">{leadCount}</div>
                                <div className="text-[10px] uppercase tracking-wider text-neutral-600">Leads</div>
                            </div>
                            {hasReports && (
                                <div className="border-l border-neutral-200 pl-4">
                                    <div className="text-sm font-bold text-neutral-900">{totalReports}</div>
                                    <div className="text-[10px] uppercase tracking-wider text-neutral-600">Team</div>
                                </div>
                            )}
                        </div>

                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={(e) => onEdit(member, e)}
                                className="p-2 bg-neutral-50 hover:bg-neutral-100 border border-neutral-200 text-neutral-600 rounded-md text-xs font-medium transition cursor-pointer"
                                title="Edit"
                            >
                                <i className="fas fa-pen-to-square"></i>
                            </button>
                            {canTransfer && (
                                <button
                                    type="button"
                                    onClick={(e) => onTransfer(member, e)}
                                    className="p-2 bg-neutral-50 hover:bg-neutral-100 border border-neutral-200 text-neutral-600 rounded-md text-xs font-medium transition cursor-pointer"
                                    title="Transfer"
                                >
                                    <i className="fas fa-exchange-alt"></i>
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={(e) => onAssignLead(member, e)}
                                className="p-2 bg-neutral-50 hover:bg-neutral-100 border border-neutral-200 text-neutral-600 rounded-md text-xs font-medium transition cursor-pointer"
                                title="Assign Lead"
                            >
                                <i className="fas fa-list-check"></i>
                            </button>
                            {hasReports && (
                                <button
                                    type="button"
                                    onClick={() => setIsExpanded(!isExpanded)}
                                    className="p-2 bg-neutral-50 hover:bg-neutral-100 border border-neutral-200 text-neutral-600 rounded-md text-xs font-medium transition flex items-center justify-center min-w-[32px] cursor-pointer"
                                    title={isExpanded ? 'Collapse' : 'Expand'}
                                >
                                    <i className={`fas fa-chevron-down transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`}></i>
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {hasReports && isExpanded && renderTreeNodes(children, depth + 1)}
        </div>
    )
}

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

            // Fetch the full transitive team — all descendants at any depth, any role.
            // The backend uses reporting_closure so a→b→c means a gets b and c.
            const teamData = (await UserService.listMyTeam()) as unknown as CrmUserProfile[]
            const teamList = teamData ?? []
            setAgents(teamList)

            // Fetch lead counts dynamically from supabase for all team members
            const memberIds = teamList.map(m => m.id)
            if (memberIds.length > 0) {
                const { data: leadsData, error: leadsError } = await supabase
                    .from('leads')
                    .select('assigned_to')
                    .in('assigned_to', memberIds)

                if (!leadsError && leadsData) {
                    const counts: Record<string, number> = {}
                    memberIds.forEach(id => counts[id] = 0)
                    leadsData.forEach(lead => {
                        if (lead.assigned_to) {
                            counts[lead.assigned_to] = (counts[lead.assigned_to] || 0) + 1
                        }
                    })
                    setAgentLeadCounts(counts)
                } else {
                    setAgentLeadCounts({})
                }
            } else {
                setAgentLeadCounts({})
            }
        } catch (e) {
            console.error('Error loading agents:', e)
            setError(e instanceof Error ? e.message : 'Failed to load team')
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
                .single()

            if (managerError || !newManagerData) {
                throw new Error('Failed to fetch new manager details')
            }

            const { data: agentsData, error: agentsError } = await supabase
                .from('users')
                .select('id, parent_id')
                .in('id', selectedAgentIds)
                .eq('parent_id', sourceManagerId)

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

    const treeRoots = useMemo(() => {
        const memberMap = new Map<string, TreeNode>()
        agents.forEach(m => memberMap.set(m.id, { member: m, children: [] }))
        const roots: TreeNode[] = []
        agents.forEach(m => {
            const node = memberMap.get(m.id)!
            const parentId = m.parent_id || m.reporting_manager_id
            if (parentId && parentId !== profile?.id && memberMap.has(parentId)) {
                memberMap.get(parentId)!.children.push(node)
            } else {
                roots.push(node)
            }
        })
        return roots
    }, [agents, profile?.id])

    const renderTreeNodes = (nodes: TreeNode[], depth: number = 0): React.ReactNode => {
        return (
            <div className={`space-y-6 ${depth > 0 ? 'border-l border-neutral-200 ml-8 pl-8 mt-6' : ''}`}>
                {nodes.map((node) => (
                    <TeamNode
                        key={node.member.id}
                        node={node}
                        depth={depth}
                        onEdit={handleEditAgent}
                        onTransfer={handleOpenTransfer}
                        onAssignLead={handleAssignLead}
                        onViewLeads={handleViewLeads}
                        canTransfer={canTransferAgents}
                        currentUserId={profile?.id}
                        leadCount={agentLeadCounts[node.member.id] || 0}
                        renderTreeNodes={renderTreeNodes}
                    />
                ))}
            </div>
        )
    }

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
                <div className="space-y-6">
                    {renderTreeNodes(treeRoots)}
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

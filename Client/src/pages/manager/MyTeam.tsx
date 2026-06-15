import { useCallback, useEffect, useState, useMemo, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import Swal from 'sweetalert2'
import { UserService } from '../../services/userService'
import { useProfile } from '../../hooks/useProfile'
import { mapToCrmUserProfile, type CrmUserProfile } from '../../types/user'
import { usePermissions } from '../../components/layout/permissions-context'
import { hasTeamAddPermission, hasTeamTransferPermission } from '../../utils/teamAccess'
import { formatRoleLabel } from '../../utils/permissions'
import TransferAgentsModal from '../../components/TransferAgentsModal'
import { supabase } from '../../lib/supabase'
import TaskWidget from '../../components/TaskWidget'
import AddAgentModal from '../../components/organizations/AddAgentModal'
import AddManagerModal from '../../components/organizations/AddManagerModal'
import AddHrOtherModal from '../../components/organizations/AddHrOtherModal'

interface TeamMemberCardProps {
  member: CrmUserProfile
  leadCount: number
  canTransfer: boolean
  onEdit: (agent: CrmUserProfile, event: React.MouseEvent) => void
  onTransfer: (agent: CrmUserProfile, event: React.MouseEvent) => void
  onAssignLead: (agent: CrmUserProfile, event: React.MouseEvent) => void
  onViewLeads: (agent: CrmUserProfile) => void
}

function getStatusBadge(status: string | null | undefined) {
  const normalized = (status ?? 'active').toLowerCase()
  if (normalized === 'suspended') {
    return (
      <span className="rounded-full bg-error-light px-2.5 py-0.5 text-xs font-semibold capitalize text-error">
        suspended
      </span>
    )
  }
  if (normalized === 'inactive' || normalized === 'pending') {
    return (
      <span className="rounded-full bg-neutral-100 px-2.5 py-0.5 text-xs font-semibold capitalize text-neutral-600">
        {normalized}
      </span>
    )
  }
  return (
    <span className="rounded-full bg-success-light px-2.5 py-0.5 text-xs font-semibold capitalize text-success">
      active
    </span>
  )
}

function TeamMemberCard({
  member,
  leadCount,
  canTransfer,
  onEdit,
  onTransfer,
  onAssignLead,
  onViewLeads,
}: TeamMemberCardProps) {
  return (
    <div className="flex flex-col rounded-xl border border-neutral-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-success-light">
            {member.profile_image ? (
              <img
                src={member.profile_image}
                alt={member.name}
                className="h-11 w-11 rounded-full object-cover"
              />
            ) : (
              <i className="fas fa-user text-lg text-success" aria-hidden></i>
            )}
          </div>
          <div className="min-w-0">
            <p className="truncate font-semibold text-neutral-900">{member.name}</p>
            <p className="truncate text-sm text-neutral-500">{member.email}</p>
          </div>
        </div>
        {getStatusBadge(member.status)}
      </div>

      <button
        type="button"
        onClick={() => onViewLeads(member)}
        className="mb-3 w-full rounded-lg bg-neutral-100 px-4 py-5 text-center transition-colors hover:bg-neutral-200/80 cursor-pointer"
      >
        <span className="text-2xl font-bold text-neutral-900">{leadCount}</span>
        <span className="mt-0.5 block text-sm font-medium text-neutral-600">Leads</span>
      </button>

      <button
        type="button"
        onClick={() => onViewLeads(member)}
        className="mb-4 text-left text-sm font-medium text-primary hover:text-primary-dark cursor-pointer"
      >
        Click to view leads →
      </button>

      <div className="mt-auto flex gap-2">
        <button
          type="button"
          onClick={(e) => onEdit(member, e)}
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-primary px-3 py-2.5 text-sm font-medium text-white transition-colors hover:bg-primary-dark cursor-pointer"
        >
          <i className="fas fa-pen-to-square text-xs" aria-hidden></i>
          Edit
        </button>
        {canTransfer && (
          <button
            type="button"
            onClick={(e) => onTransfer(member, e)}
            className="inline-flex items-center justify-center rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2.5 text-sm font-medium text-neutral-600 transition-colors hover:bg-neutral-100 cursor-pointer"
            title="Transfer"
          >
            <i className="fas fa-exchange-alt text-xs" aria-hidden></i>
          </button>
        )}
        <button
          type="button"
          onClick={(e) => onAssignLead(member, e)}
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-warning/15 px-3 py-2.5 text-sm font-medium text-warning-dark transition-colors hover:bg-warning/25 cursor-pointer"
        >
          <i className="fas fa-list-check text-xs" aria-hidden></i>
          Assign Lead
        </button>
      </div>
    </div>
  )
}

function isDirectReport(member: CrmUserProfile, managerId: string): boolean {
  return member.parent_id === managerId || member.reporting_manager_id === managerId
}

export default function MyTeam() {
  const { data: profile } = useProfile()
  const { hasPermission } = usePermissions()
  const navigate = useNavigate()

  const [isAddUserDropdownOpen, setIsAddUserDropdownOpen] = useState(false)
  const addUserDropdownRef = useRef<HTMLDivElement>(null)

  const canAddManager = profile?.role === 'administrator' || profile?.role === 'organization' || hasPermission('add_managers')
  const canAddAgent = profile?.role === 'administrator' || profile?.role === 'organization' || hasPermission('add_agents')
  const canAddHr = profile?.role === 'administrator' || profile?.role === 'organization' || hasPermission('create_employees')
  const canAddOther = profile?.role === 'administrator' || profile?.role === 'organization' || hasPermission('create_employees')
  const canAddAny = canAddManager || canAddAgent || canAddHr || canAddOther

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (addUserDropdownRef.current && !addUserDropdownRef.current.contains(event.target as Node)) {
        setIsAddUserDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [])

  const [teamMembers, setTeamMembers] = useState<CrmUserProfile[]>([])
  const [managers, setManagers] = useState<CrmUserProfile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [agentLeadCounts, setAgentLeadCounts] = useState<Record<string, number>>({})

  const [showTransferModal, setShowTransferModal] = useState(false)
  const [selectedAgentForTransfer, setSelectedAgentForTransfer] = useState<CrmUserProfile | null>(null)

  const [showAddAgentModal, setShowAddAgentModal] = useState(false)
  const [showAddManagerModal, setShowAddManagerModal] = useState(false)
  const [showAddHrOtherModal, setShowAddHrOtherModal] = useState<'hr' | 'other' | null>(null)

  const canAddUser = hasTeamAddPermission(hasPermission)
  const canTransferAgents = hasTeamTransferPermission(hasPermission)

  const loadTeam = useCallback(async () => {
    if (!profile?.id) {
      return
    }

    try {
      setLoading(true)
      setError(null)

      const teamData = (await UserService.listMyTeam()) as unknown as CrmUserProfile[]
      const directReports = (teamData ?? []).filter((member) => isDirectReport(member, profile.id))
      setTeamMembers(directReports)

      const memberIds = directReports.map((m) => m.id)
      if (memberIds.length > 0) {
        const { data: leadsData, error: leadsError } = await supabase
          .from('leads')
          .select('assigned_to')
          .in('assigned_to', memberIds)

        if (!leadsError && leadsData) {
          const counts: Record<string, number> = {}
          memberIds.forEach((id) => {
            counts[id] = 0
          })
          leadsData.forEach((lead) => {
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
      console.error('Error loading team:', e)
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
    void loadTeam()
  }, [loadTeam])

  useEffect(() => {
    void loadManagers()
  }, [loadManagers])

  const handleViewLeads = (agent: CrmUserProfile) => {
    navigate(`/leads/agent/${agent.id}`)
  }

  const handleCreateAgent = async (agentData: any) => {
    if (!profile?.organization_id || !profile?.id) return
    try {
      const result = await UserService.createAgent({
        name: agentData.name.trim(),
        email: agentData.email.trim(),
        password: agentData.password,
        phone: agentData.phone?.trim(),
        managerId: profile.id,
        organizationId: profile.organization_id,
        profileImage: agentData.profileImage ?? undefined,
        can_call: agentData.can_call,
        callerdesk_member_id: agentData.callerdesk_member_id || null,
        callerdesk_extension: agentData.callerdesk_extension || null,
        agent_type: agentData.agent_type || 'human'
      })
      if (result.success) {
        Swal.fire({
          title: 'Success!',
          text: result.tempPassword
            ? `Agent created successfully! Temporary password: ${result.tempPassword}`
            : 'Agent has been created successfully.',
          icon: 'success',
          confirmButtonColor: 'var(--color-primary)'
        })
        setShowAddAgentModal(false)
        void loadTeam()
      }
    } catch (e: any) {
      Swal.fire({
        title: 'Error!',
        text: e.message || 'Failed to create agent',
        icon: 'error',
        confirmButtonColor: 'var(--color-error)'
      })
    }
  }

  const handleCreateManager = async (managerData: any) => {
    if (!profile?.organization_id) return
    try {
      const result = await UserService.createManager({
        name: managerData.name.trim(),
        email: managerData.email.trim(),
        password: managerData.password,
        phone: managerData.phone.trim(),
        organizationId: profile.organization_id,
        profileImage: managerData.profileImage ?? undefined,
        initialAgents: managerData.agents.map((agent: any) => ({
          name: agent.name.trim(),
          email: agent.email.trim(),
          password: agent.password,
          phone: agent.phone.trim(),
          profileImage: agent.profileImage
        }))
      })
      if (result.success) {
        Swal.fire({
          title: 'Success!',
          text: 'Manager and their agent(s) created successfully.',
          icon: 'success',
          confirmButtonColor: 'var(--color-primary)'
        })
        setShowAddManagerModal(false)
        void loadTeam()
      }
    } catch (e: any) {
      Swal.fire({
        title: 'Error!',
        text: e.message || 'Failed to create manager',
        icon: 'error',
        confirmButtonColor: 'var(--color-error)'
      })
    }
  }

  const handleCreateHrOther = async (userData: any) => {
    if (!profile?.organization_id || !showAddHrOtherModal) return
    try {
      const result = await UserService.createUser({
        name: userData.name.trim(),
        email: userData.email.trim(),
        password: userData.password,
        phone: userData.phone?.trim() || undefined,
        role: showAddHrOtherModal,
        organization_id: profile.organization_id,
        designation: userData.designation?.trim() || null
      })
      if (result.success) {
        Swal.fire({
          title: 'Success!',
          text: `${showAddHrOtherModal === 'hr' ? 'HR' : 'Other'} user created successfully.`,
          icon: 'success',
          confirmButtonColor: 'var(--color-primary)'
        })
        setShowAddHrOtherModal(null)
        void loadTeam()
      }
    } catch (e: any) {
      Swal.fire({
        title: 'Error!',
        text: e.message || 'Failed to create user',
        icon: 'error',
        confirmButtonColor: 'var(--color-error)'
      })
    }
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
      await loadTeam()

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
          const finalCallerdeskMemberId = Number.isNaN(parsedCallerdeskMemberId as number)
            ? null
            : parsedCallerdeskMemberId
          const preferences = {
            ...((agent.preferences as Record<string, unknown>) || {}),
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

          setTeamMembers((prev) =>
            prev.map((a) =>
              a.id === agent.id
                ? ({
                    ...a,
                    ...updateData,
                  } as unknown as CrmUserProfile)
                : a
            )
          )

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
  const transferManager = useMemo(
    () =>
      profile?.role === 'manager'
        ? profile
        : managers.find((manager) => manager.id === selectedAgentForTransfer?.parent_id) ?? null,
    [profile, managers, selectedAgentForTransfer?.parent_id]
  )

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <div className="animate-pulse">
          <div className="mb-8">
            <div className="h-24 rounded-lg bg-neutral-200 p-6"></div>
          </div>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="rounded-xl border bg-white p-6 shadow-sm">
                <div className="mb-4 flex items-center">
                  <div className="h-11 w-11 rounded-full bg-neutral-200"></div>
                  <div className="ml-4 flex-1">
                    <div className="mb-2 h-4 w-24 rounded bg-neutral-200"></div>
                    <div className="h-3 w-32 rounded bg-neutral-200"></div>
                  </div>
                </div>
                <div className="mb-4 h-16 rounded-lg bg-neutral-200"></div>
                <div className="flex gap-2">
                  <div className="h-10 flex-1 rounded-lg bg-neutral-200"></div>
                  <div className="h-10 flex-1 rounded-lg bg-neutral-200"></div>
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
            <div className="shrink-0">
              <i className="fas fa-exclamation-triangle text-error" aria-hidden></i>
            </div>
            <div className="ml-3">
              <h3 className="text-sm font-medium text-error">Error loading team</h3>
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
            <div className="mr-4 flex h-12 w-12 items-center justify-center rounded-xl bg-primary shadow-lg">
              <i className="fas fa-users text-xl text-white" aria-hidden></i>
            </div>
            <div>
              <h1 className="mb-2 text-4xl font-bold text-neutral-800">My Team</h1>
              <p className="text-lg text-neutral-600">
                Welcome back, <span className="font-medium">{profile?.name}</span> — {roleLabel}
              </p>
            </div>
          </div>
          {canAddUser && (
            <div className="relative inline-block text-left" ref={addUserDropdownRef}>
              <button
                type="button"
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg transition-all duration-200 shadow-sm ${
                  canAddAny
                    ? 'bg-primary text-white hover:bg-primary-dark cursor-pointer'
                    : 'bg-neutral-200 text-neutral-400 cursor-not-allowed opacity-60'
                }`}
                onClick={() => setIsAddUserDropdownOpen(!isAddUserDropdownOpen)}
                disabled={!canAddAny}
              >
                <i className="fas fa-plus" aria-hidden="true"></i>
                Add User
                <i className="fas fa-chevron-down text-xs ml-1" aria-hidden="true"></i>
              </button>

              {isAddUserDropdownOpen && (
                <div className="absolute right-0 mt-2 w-48 rounded-md shadow-lg bg-background-secondary border border-neutral-200 z-50 divide-y divide-neutral-100 focus:outline-none">
                  <div className="py-1">
                    {canAddManager && (
                      <button
                        onClick={() => {
                          setIsAddUserDropdownOpen(false)
                          setShowAddManagerModal(true)
                        }}
                        className="flex items-center w-full px-4 py-2 text-sm text-neutral-700 hover:bg-primary-100 hover:text-primary transition-colors text-left font-medium"
                      >
                        <i className="fas fa-user-tie w-4 mr-2 text-neutral-500"></i>
                        Manager
                      </button>
                    )}
                    {canAddAgent && (
                      <button
                        onClick={() => {
                          setIsAddUserDropdownOpen(false)
                          setShowAddAgentModal(true)
                        }}
                        className="flex items-center w-full px-4 py-2 text-sm text-neutral-700 hover:bg-primary-100 hover:text-primary transition-colors text-left font-medium"
                      >
                        <i className="fas fa-user w-4 mr-2 text-neutral-500"></i>
                        Agent
                      </button>
                    )}
                    {canAddHr && (
                      <button
                        onClick={() => {
                          setIsAddUserDropdownOpen(false)
                          setShowAddHrOtherModal('hr')
                        }}
                        className="flex items-center w-full px-4 py-2 text-sm text-neutral-700 hover:bg-primary-100 hover:text-primary transition-colors text-left font-medium"
                      >
                        <i className="fas fa-user-shield w-4 mr-2 text-neutral-500"></i>
                        HR
                      </button>
                    )}
                    {canAddOther && (
                      <button
                        onClick={() => {
                          setIsAddUserDropdownOpen(false)
                          setShowAddHrOtherModal('other')
                        }}
                        className="flex items-center w-full px-4 py-2 text-sm text-neutral-700 hover:bg-primary-100 hover:text-primary transition-colors text-left font-medium"
                      >
                        <i className="fas fa-users w-4 mr-2 text-neutral-500"></i>
                        Other
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {teamMembers.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-neutral-200 bg-white px-6 py-16 text-center shadow-sm">
          <div className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-neutral-50">
            <i className="fas fa-users text-3xl text-neutral-300" aria-hidden></i>
          </div>
          <h3 className="text-xl font-semibold text-neutral-800">No User available</h3>
          <p className="mx-auto mt-2 max-w-md text-sm text-neutral-500">
            You don&apos;t have any team members reporting to you yet. Add a user to get started.
          </p>
          {canAddUser && (
            <div className="relative inline-block text-left mt-6" ref={addUserDropdownRef}>
              <button
                type="button"
                className={`inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg transition-all duration-200 shadow-sm ${
                  canAddAny
                    ? 'bg-primary text-white hover:bg-primary-dark cursor-pointer'
                    : 'bg-neutral-200 text-neutral-400 cursor-not-allowed opacity-60'
                }`}
                onClick={() => setIsAddUserDropdownOpen(!isAddUserDropdownOpen)}
                disabled={!canAddAny}
              >
                <i className="fas fa-plus" aria-hidden="true"></i>
                Add User
                <i className="fas fa-chevron-down text-xs ml-1" aria-hidden="true"></i>
              </button>

              {isAddUserDropdownOpen && (
                <div className="absolute left-1/2 transform -translate-x-1/2 mt-2 w-48 rounded-md shadow-lg bg-background-secondary border border-neutral-200 z-50 divide-y divide-neutral-100 focus:outline-none">
                  <div className="py-1">
                    {canAddManager && (
                      <button
                        onClick={() => {
                          setIsAddUserDropdownOpen(false)
                          setShowAddManagerModal(true)
                        }}
                        className="flex items-center w-full px-4 py-2 text-sm text-neutral-700 hover:bg-primary-100 hover:text-primary transition-colors text-left font-medium"
                      >
                        <i className="fas fa-user-tie w-4 mr-2 text-neutral-500"></i>
                        Manager
                      </button>
                    )}
                    {canAddAgent && (
                      <button
                        onClick={() => {
                          setIsAddUserDropdownOpen(false)
                          setShowAddAgentModal(true)
                        }}
                        className="flex items-center w-full px-4 py-2 text-sm text-neutral-700 hover:bg-primary-100 hover:text-primary transition-colors text-left font-medium"
                      >
                        <i className="fas fa-user w-4 mr-2 text-neutral-500"></i>
                        Agent
                      </button>
                    )}
                    {canAddHr && (
                      <button
                        onClick={() => {
                          setIsAddUserDropdownOpen(false)
                          setShowAddHrOtherModal('hr')
                        }}
                        className="flex items-center w-full px-4 py-2 text-sm text-neutral-700 hover:bg-primary-100 hover:text-primary transition-colors text-left font-medium"
                      >
                        <i className="fas fa-user-shield w-4 mr-2 text-neutral-500"></i>
                        HR
                      </button>
                    )}
                    {canAddOther && (
                      <button
                        onClick={() => {
                          setIsAddUserDropdownOpen(false)
                          setShowAddHrOtherModal('other')
                        }}
                        className="flex items-center w-full px-4 py-2 text-sm text-neutral-700 hover:bg-primary-100 hover:text-primary transition-colors text-left font-medium"
                      >
                        <i className="fas fa-users w-4 mr-2 text-neutral-500"></i>
                        Other
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {teamMembers.map((member) => (
            <TeamMemberCard
              key={member.id}
              member={member}
              leadCount={agentLeadCounts[member.id] ?? 0}
              canTransfer={canTransferAgents}
              onEdit={handleEditAgent}
              onTransfer={handleOpenTransfer}
              onAssignLead={handleAssignLead}
              onViewLeads={handleViewLeads}
            />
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

      {showAddAgentModal && profile && (
        <AddAgentModal
          manager={profile}
          onClose={() => setShowAddAgentModal(false)}
          onCreateAgent={handleCreateAgent}
        />
      )}
      {showAddManagerModal && (
        <AddManagerModal
          onClose={() => setShowAddManagerModal(false)}
          onCreateManager={handleCreateManager}
        />
      )}
      {showAddHrOtherModal && (
        <AddHrOtherModal
          role={showAddHrOtherModal}
          onClose={() => setShowAddHrOtherModal(null)}
          onCreateUser={handleCreateHrOther}
        />
      )}

      <TaskWidget user={profile ?? null} />
    </div>
  )
}

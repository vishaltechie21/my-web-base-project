import { useCallback, useEffect, useState, useMemo, useRef } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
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
import EditAgentModal from '../../components/organizations/EditAgentModal'
import TeamHierarchyView from '../../components/team/TeamHierarchyView'
import { getHierarchyRoots, paginateList } from '../../utils/teamHierarchy'
import {
  resolveTeamItemsPerPage,
  TEAM_ITEMS_PER_PAGE_OPTIONS,
  TEAM_ITEMS_PER_PAGE_STORAGE_KEY,
  withTeamItemsPerPageInSearchParams,
} from '../../utils/pagination'
import StatCard from '../../components/StatCards'
import '../organizations/MyOrganization.css'

type CreateAgentFormData = {
  name: string
  email: string
  password: string
  phone?: string
  profileImage?: string | null
  can_call?: boolean
  callerdesk_member_id?: string | number | null
  callerdesk_extension?: string | null
  agent_type?: 'human' | 'ai'
}

type CreateManagerFormData = {
  name: string
  email: string
  password: string
  phone: string
  profileImage?: string | null
  agents: Array<{ name: string; email: string; password: string; phone: string; profileImage: string | null }>
}

type CreateHrOtherFormData = {
  name: string
  email: string
  password: string
  phone?: string
  designation?: string
}

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback
}

type TeamViewMode = 'hierarchy' | 'top-level'

function getTeamShowingLabel(
  viewMode: TeamViewMode,
  start: number,
  end: number,
  pageTotal: number,
  memberTotal: number
): string {
  if (pageTotal === 0) {
    return 'Showing 0 of 0 members'
  }

  const rangeEnd = Math.min(end, pageTotal)
  const rangeStart = start + 1

  if (viewMode === 'hierarchy') {
    return `Showing ${rangeStart}-${rangeEnd} of ${pageTotal} teams (${memberTotal} members in hierarchy)`
  }

  return `Showing ${rangeStart}-${rangeEnd} of ${pageTotal} members`
}

export default function MyTeam() {
  const { data: profile } = useProfile()
  const { hasPermission } = usePermissions()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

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

  const [allTeamMembers, setAllTeamMembers] = useState<CrmUserProfile[]>([])
  const [managers, setManagers] = useState<CrmUserProfile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [agentLeadCounts, setAgentLeadCounts] = useState<Record<string, number>>({})
  const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({})

  const [showTransferModal, setShowTransferModal] = useState(false)
  const [selectedAgentForTransfer, setSelectedAgentForTransfer] = useState<CrmUserProfile | null>(null)

  const [showAddAgentModal, setShowAddAgentModal] = useState(false)
  const [showAddManagerModal, setShowAddManagerModal] = useState(false)
  const [showAddHrOtherModal, setShowAddHrOtherModal] = useState<'hr' | 'other' | null>(null)
  const [selectedManagerForAddAgent, setSelectedManagerForAddAgent] = useState<CrmUserProfile | null>(null)
  const [activeRoleFilter, setActiveRoleFilter] = useState<'all' | 'manager' | 'agent' | 'hr' | 'other'>('all')
  const [showEditAgentModal, setShowEditAgentModal] = useState(false)
  const [selectedAgentForEdit, setSelectedAgentForEdit] = useState<CrmUserProfile | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [teamCurrentPage, setTeamCurrentPage] = useState(1)
  const [teamItemsPerPage, setTeamItemsPerPage] = useState(() => resolveTeamItemsPerPage(searchParams))
  const [teamViewMode, setTeamViewMode] = useState<TeamViewMode>('hierarchy')

  const canAddUser = hasTeamAddPermission(hasPermission)
  const canTransferAgents = hasTeamTransferPermission(hasPermission)

  useEffect(() => {
    const resolved = resolveTeamItemsPerPage(searchParams)
    setTeamItemsPerPage((current) => (current === resolved ? current : resolved))
  }, [searchParams])

  const handleTeamItemsPerPageChange = (nextValue: number) => {
    setTeamItemsPerPage(nextValue)
    setTeamCurrentPage(1)
    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem(TEAM_ITEMS_PER_PAGE_STORAGE_KEY, String(nextValue))
      }
    } catch {
      // ignore storage errors
    }
    const nextSearchParams = withTeamItemsPerPageInSearchParams(searchParams, nextValue)
    if (nextSearchParams.toString() !== searchParams.toString()) {
      setSearchParams(nextSearchParams, { replace: true })
    }
  }

  const loadTeam = useCallback(async () => {
    if (!profile?.id) {
      return
    }

    try {
      setLoading(true)
      setError(null)

      const teamData = (await UserService.listMyTeam()) as unknown as CrmUserProfile[]
      const descendants = (teamData ?? []).filter((member) => member.id !== profile.id)

      setAllTeamMembers(descendants)

      const memberIds = descendants.map((m) => m.id)
      if (memberIds.length > 0) {
        const countResults = await Promise.all(
          memberIds.map(async (memberId) => {
            const { count, error: countError } = await supabase
              .from('leads')
              .select('id', { count: 'exact', head: true })
              .eq('assigned_to', memberId)
              .or('is_deal.is.null,is_deal.eq.false')

            if (countError) {
              console.error(`Error fetching lead count for member ${memberId}:`, countError)
              return { memberId, count: 0 }
            }

            return { memberId, count: count ?? 0 }
          })
        )

        const counts: Record<string, number> = {}
        countResults.forEach(({ memberId, count }) => {
          counts[memberId] = count
        })
        setAgentLeadCounts(counts)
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

  const handleCreateAgent = async (agentData: CreateAgentFormData) => {
    const managerToAssign = selectedManagerForAddAgent || profile
    if (!profile?.organization_id || !managerToAssign?.id) return
    try {
      const trimmedMemberId =
        (typeof agentData.callerdesk_member_id === 'string'
          ? agentData.callerdesk_member_id.trim()
          : agentData.callerdesk_member_id?.toString().trim()) || null
      const trimmedExtension = agentData.callerdesk_extension?.trim() || null

      const result = await UserService.createAgent({
        name: agentData.name.trim(),
        email: agentData.email.trim(),
        password: agentData.password,
        phone: agentData.phone?.trim(),
        managerId: managerToAssign.id,
        organizationId: profile.organization_id,
        profileImage: agentData.profileImage ?? undefined,
        can_call: agentData.can_call,
        callerdesk_member_id: trimmedMemberId,
        callerdesk_extension: trimmedExtension,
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
        setSelectedManagerForAddAgent(null)
        void loadTeam()
      }
    } catch (e: unknown) {
      Swal.fire({
        title: 'Error!',
        text: getErrorMessage(e, 'Failed to create agent'),
        icon: 'error',
        confirmButtonColor: 'var(--color-error)'
      })
    }
  }

  const handleCreateManager = async (managerData: CreateManagerFormData) => {
    if (!profile?.organization_id) return
    try {
      const result = await UserService.createManager({
        name: managerData.name.trim(),
        email: managerData.email.trim(),
        password: managerData.password,
        phone: managerData.phone.trim(),
        organizationId: profile.organization_id,
        profileImage: managerData.profileImage ?? undefined,
        initialAgents: managerData.agents.map((agent) => ({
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
    } catch (e: unknown) {
      Swal.fire({
        title: 'Error!',
        text: getErrorMessage(e, 'Failed to create manager'),
        icon: 'error',
        confirmButtonColor: 'var(--color-error)'
      })
    }
  }

  const handleCreateHrOther = async (userData: CreateHrOtherFormData) => {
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
    } catch (e: unknown) {
      Swal.fire({
        title: 'Error!',
        text: getErrorMessage(e, 'Failed to create user'),
        icon: 'error',
        confirmButtonColor: 'var(--color-error)'
      })
    }
  }

  const _handleOpenTransfer = (agent: CrmUserProfile, event: React.MouseEvent) => {
    event.stopPropagation()
    setSelectedAgentForTransfer(agent)
    setShowTransferModal(true)
  }

  const handleOpenAddAgentForManager = (manager: CrmUserProfile, event: React.MouseEvent) => {
    event.stopPropagation()
    setSelectedManagerForAddAgent(manager)
    setShowAddAgentModal(true)
  }

  const handleOpenDeleteUser = async (member: CrmUserProfile, event: React.MouseEvent) => {
    event.stopPropagation()

    // Find all active team members/recipients in the organization, excluding the member themselves
    // And including the logged-in user (profile)
    const otherActiveUsers = allTeamMembers.filter(
      (u) => u.id !== member.id && u.status === 'active'
    )

    if (profile && profile.id !== member.id && profile.status === 'active') {
      if (!otherActiveUsers.find(u => u.id === profile.id)) {
        otherActiveUsers.push(profile)
      }
    }

    if (otherActiveUsers.length === 0) {
      await Swal.fire({
        title: 'Cannot Deactivate User',
        text: 'There are no other active users in the organization to transfer data/leads to.',
        icon: 'warning',
        confirmButtonColor: 'var(--color-primary)'
      })
      return
    }

    // Build SweetAlert2 dropdown select options
    const options: Record<string, string> = {}
    otherActiveUsers.forEach((u) => {
      const roleStr = formatRoleLabel(u.role)
      options[u.id] = `${u.name} (${roleStr})`
    })

    const { value: recipientId } = await Swal.fire({
      title: 'Deactivate User & Transfer Data',
      text: `Please select an active user to transfer all of ${member.name}'s leads, active tasks, and reporting hierarchy to:`,
      input: 'select',
      inputOptions: options,
      inputPlaceholder: 'Select recipient user',
      showCancelButton: true,
      confirmButtonText: 'Deactivate & Transfer',
      cancelButtonText: 'Cancel',
      confirmButtonColor: 'var(--color-error)',
      cancelButtonColor: 'var(--color-primary)',
      inputValidator: (value) => {
        if (!value) {
          return 'You need to select a recipient user!'
        }
      }
    })

    if (recipientId) {
      const recipient = otherActiveUsers.find(u => u.id === recipientId)
      const recipientName = recipient ? recipient.name : 'selected user'

      const confirmResult = await Swal.fire({
        title: 'Are you sure?',
        text: `This will transfer all active leads, tasks, and team members from ${member.name} to ${recipientName}, and mark ${member.name} as inactive.`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Yes, deactivate and transfer',
        cancelButtonText: 'No, cancel',
        confirmButtonColor: 'var(--color-error)',
        cancelButtonColor: 'var(--color-primary)'
      })

      if (confirmResult.isConfirmed) {
        try {
          Swal.fire({
            title: 'Deactivating and Transferring...',
            text: 'Please wait while we update user status and reassign data.',
            allowOutsideClick: false,
            didOpen: () => {
              Swal.showLoading()
            }
          })

          const result = await UserService.deleteAndTransferUser(member.id, recipientId)
          if (result.success) {
            await Swal.fire({
              title: 'Success!',
              text: `${member.name} has been deactivated and all data has been successfully transferred to ${recipientName}.`,
              icon: 'success',
              confirmButtonColor: 'var(--color-primary)'
            })
            void loadTeam()
          }
        } catch (error) {
          Swal.fire({
            title: 'Error!',
            text: error instanceof Error ? error.message : 'Failed to deactivate user.',
            icon: 'error',
            confirmButtonColor: 'var(--color-error)'
          })
        }
      }
    }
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
    setSelectedAgentForEdit(agent)
    setShowEditAgentModal(true)
  }

  const handleUpdateAgent = async (updateData: {
    name: string
    email: string
    status: CrmUserProfile['status']
    phone?: string
    is_available_for_calls?: boolean
    preferences?: Record<string, unknown>
    callerdesk_member_id?: string | number | null
    callerdesk_extension?: string | null
    reporting_manager_id?: string | null
  }) => {
    if (!selectedAgentForEdit) return
    try {
      Swal.fire({
        title: 'Updating...',
        text: 'Please wait while we save changes.',
        allowOutsideClick: false,
        didOpen: () => {
          Swal.showLoading()
        }
      })
      
      const parsedCallerdeskMemberId = updateData.callerdesk_member_id
        ? (typeof updateData.callerdesk_member_id === 'string'
            ? Number.parseInt(updateData.callerdesk_member_id, 10)
            : updateData.callerdesk_member_id)
        : null
      const finalCallerdeskMemberId = Number.isNaN(parsedCallerdeskMemberId as number)
        ? null
        : parsedCallerdeskMemberId

      const payload = {
        ...updateData,
        callerdesk_member_id: finalCallerdeskMemberId
      }

      await UserService.updateEmployeeProfile(selectedAgentForEdit.id, payload)
      
      await Swal.fire({
        title: 'Success!',
        text: 'User profile updated successfully.',
        icon: 'success',
        confirmButtonColor: 'var(--color-primary)'
      })
      
      setShowEditAgentModal(false)
      setSelectedAgentForEdit(null)
      void loadTeam()
    } catch (e: unknown) {
      Swal.fire({
        title: 'Error!',
        text: getErrorMessage(e, 'Failed to update user profile'),
        icon: 'error',
        confirmButtonColor: 'var(--color-error)'
      })
    }
  }

  const _handleAssignLead = (agent: CrmUserProfile, event: React.MouseEvent) => {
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

  const filteredMembers = useMemo(() => {
    let result = allTeamMembers
    
    // Apply role filter
    if (activeRoleFilter !== 'all') {
      if (activeRoleFilter === 'other') {
        result = result.filter((m) => !['manager', 'agent', 'hr'].includes(m.role))
      } else {
        result = result.filter((m) => m.role === activeRoleFilter)
      }
    }
    
    // Apply search term filter
    if (searchTerm.trim() !== '') {
      const term = searchTerm.toLowerCase().trim()
      result = result.filter(
        (m) =>
          m.name.toLowerCase().includes(term) ||
          m.email.toLowerCase().includes(term) ||
          (m.phone && m.phone.toLowerCase().includes(term))
      )
    }
    
    return result
  }, [allTeamMembers, activeRoleFilter, searchTerm])

  const hierarchyRoots = useMemo(
    () => (profile?.id ? getHierarchyRoots(profile.id, filteredMembers) : []),
    [profile?.id, filteredMembers]
  )

  const teamPagination = useMemo(
    () => paginateList(hierarchyRoots, teamCurrentPage, teamItemsPerPage),
    [hierarchyRoots, teamCurrentPage, teamItemsPerPage]
  )

  useEffect(() => {
    setTeamCurrentPage(1)
  }, [filteredMembers, searchTerm, activeRoleFilter, teamItemsPerPage, teamViewMode])

  useEffect(() => {
    if (teamCurrentPage > teamPagination.totalPages) {
      setTeamCurrentPage(teamPagination.totalPages)
    }
  }, [teamCurrentPage, teamPagination.totalPages])

  const cards = useMemo(() => {
    const list: Array<{
      id: 'all' | 'manager' | 'agent' | 'hr' | 'other'
      title: string
      value: number
      icon: string
      variant: string
    }> = [
      {
        id: 'all',
        title: 'All',
        value: allTeamMembers.length,
        icon: 'fas fa-users',
        variant: 'primary'
      }
    ]

    if (canAddManager) {
      list.push({
        id: 'manager' as const,
        title: 'Managers',
        value: allTeamMembers.filter((m) => m.role === 'manager').length,
        icon: 'fas fa-user-tie',
        variant: 'success'
      })
    }

    if (canAddAgent) {
      list.push({
        id: 'agent' as const,
        title: 'Agents',
        value: allTeamMembers.filter((m) => m.role === 'agent').length,
        icon: 'fas fa-user',
        variant: 'info'
      })
    }

    if (canAddHr) {
      list.push({
        id: 'hr' as const,
        title: 'HR',
        value: allTeamMembers.filter((m) => m.role === 'hr').length,
        icon: 'fas fa-user-shield',
        variant: 'warning'
      })
    }

    if (canAddOther) {
      list.push({
        id: 'other' as const,
        title: 'Others',
        value: allTeamMembers.filter((m) => !['manager', 'agent', 'hr'].includes(m.role)).length,
        icon: 'fas fa-users-cog',
        variant: 'error'
      })
    }

    // Fallback: If no permissions are set or available, show all cards to avoid empty state
    if (list.length === 1) {
      return [
        ...list,
        {
          id: 'manager' as const,
          title: 'Managers',
          value: allTeamMembers.filter((m) => m.role === 'manager').length,
          icon: 'fas fa-user-tie',
          variant: 'success'
        },
        {
          id: 'agent' as const,
          title: 'Agents',
          value: allTeamMembers.filter((m) => m.role === 'agent').length,
          icon: 'fas fa-user',
          variant: 'info'
        },
        {
          id: 'hr' as const,
          title: 'HR',
          value: allTeamMembers.filter((m) => m.role === 'hr').length,
          icon: 'fas fa-user-shield',
          variant: 'warning'
        },
        {
          id: 'other' as const,
          title: 'Others',
          value: allTeamMembers.filter((m) => !['manager', 'agent', 'hr'].includes(m.role)).length,
          icon: 'fas fa-users-cog',
          variant: 'error'
        }
      ]
    }

    return list
  }, [allTeamMembers, canAddManager, canAddAgent, canAddHr, canAddOther])

  const gridColsClass = useMemo(() => {
    const count = cards.length
    if (count === 1) return 'grid-cols-1'
    if (count === 2) return 'grid-cols-2'
    if (count === 3) return 'grid-cols-1 sm:grid-cols-3'
    if (count === 4) return 'grid-cols-2 lg:grid-cols-4'
    return 'grid-cols-2 md:grid-cols-3 lg:grid-cols-5'
  }, [cards.length])

  const toggleNodeExpand = (nodeId: string) => {
    setExpandedNodes((prev) => ({
      ...prev,
      [nodeId]: prev[nodeId] === false,
    }))
  }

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
          <div className="rounded-lg border border-neutral-200 bg-white shadow-sm">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="flex items-center gap-3 border-b border-neutral-100 px-6 py-4 last:border-b-0">
                <div className="h-5 w-5 rounded bg-neutral-200"></div>
                <div className="h-9 w-9 rounded-full bg-neutral-200"></div>
                <div className="flex-1">
                  <div className="mb-2 h-4 w-32 rounded bg-neutral-200"></div>
                  <div className="h-3 w-48 rounded bg-neutral-200"></div>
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
          <div className="flex items-center gap-3 flex-wrap">
            {/* Search */}
            <div className="relative">
              <i className="fas fa-search absolute left-3 top-1/2 transform -translate-y-1/2 text-neutral-400"></i>
              <input
                type="text"
                placeholder="Search by name, email…"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10 pr-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary w-56 shadow-sm text-sm text-neutral-800"
              />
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
      </div>

      {/* ── Stats Cards ─────────────────────────────────── */}
      <div className={`grid ${gridColsClass} gap-4 mb-8`}>
        {cards.map((card) => (
          <StatCard
            key={card.id}
            title={card.title}
            value={card.value}
            icon={card.icon}
            isActive={activeRoleFilter === card.id}
            onClick={() => setActiveRoleFilter(card.id)}
            variant={card.variant}
          />
        ))}
      </div>

      {hierarchyRoots.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-neutral-200 bg-white px-6 py-16 text-center shadow-sm">
          <div className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-neutral-50">
            <i className="fas fa-users text-3xl text-neutral-300" aria-hidden></i>
          </div>
          <h3 className="text-xl font-semibold text-neutral-800">
            {allTeamMembers.length > 0 ? 'No matching users' : 'No User available'}
          </h3>
          <p className="mx-auto mt-2 max-w-md text-sm text-neutral-500">
            {allTeamMembers.length > 0
              ? 'No team members match the selected role filter. Try clicking another card above.'
              : "You don't have any team members reporting to you yet. Add a user to get started."}
          </p>
          {canAddUser && allTeamMembers.length === 0 && (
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
        <div className="rounded-lg border border-neutral-200 bg-white shadow-sm">
          <div className="border-b border-neutral-200 px-6 py-4">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-neutral-900">
              <i className="fas fa-sitemap text-neutral-600" aria-hidden="true"></i>
              Team Members
              <span className="ml-1 rounded-full bg-neutral-100 px-2 py-0.5 text-sm font-medium text-neutral-500">
                {filteredMembers.length} listed
              </span>
            </h2>
            <p className="mt-0.5 text-sm text-neutral-500">Your reporting hierarchy</p>
          </div>

          <div className="border-b border-neutral-200 bg-neutral-50 px-6 py-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-sm font-medium text-neutral-600">
              {getTeamShowingLabel(
                teamViewMode,
                teamPagination.startIndex,
                teamPagination.endIndex,
                teamPagination.totalItems,
                filteredMembers.length
              )}
            </span>
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <label
                  htmlFor="team-view-mode"
                  className="text-sm font-semibold text-neutral-700 flex items-center gap-2 whitespace-nowrap"
                >
                  <i className="fas fa-sitemap text-primary" aria-hidden="true"></i>
                  View:
                </label>
                <select
                  id="team-view-mode"
                  value={teamViewMode}
                  onChange={(e) => setTeamViewMode(e.target.value as TeamViewMode)}
                  className="px-3 py-1.5 bg-white border border-primary/30 rounded-lg text-sm font-medium text-neutral-800 shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all duration-200 hover:bg-primary/5 hover:border-primary/50 cursor-pointer"
                >
                  <option value="hierarchy">With hierarchy ({filteredMembers.length} members)</option>
                  <option value="top-level">Top level only ({hierarchyRoots.length} members)</option>
                </select>
              </div>
              <div className="flex items-center gap-2 bg-primary/5 px-3 py-1.5 rounded-lg">
                <label
                  htmlFor="team-items-per-page"
                  className="text-sm font-semibold text-neutral-700 flex items-center gap-2 whitespace-nowrap"
                >
                  <i className="fas fa-list-ul text-primary" aria-hidden="true"></i>
                  Show:
                </label>
                <select
                  id="team-items-per-page"
                  value={teamItemsPerPage}
                  onChange={(e) => handleTeamItemsPerPageChange(Number(e.target.value))}
                  className="px-3 py-1.5 bg-white border border-primary/30 rounded-lg text-sm font-medium text-neutral-800 shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all duration-200 hover:bg-primary/5 hover:border-primary/50 cursor-pointer"
                >
                  {TEAM_ITEMS_PER_PAGE_OPTIONS.map((size) => (
                    <option key={size} value={size}>
                      {size} per page
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="max-h-[calc(100vh-360px)] overflow-y-auto">
            {profile?.id && (
              <TeamHierarchyView
                members={filteredMembers}
                roots={teamPagination.pageItems}
                viewerId={profile.id}
                showNested={teamViewMode === 'hierarchy'}
                canAddAgents={canAddAgent}
                expandedNodes={expandedNodes}
                onToggleExpand={toggleNodeExpand}
                leadCounts={agentLeadCounts}
                onEdit={handleEditAgent}
                onAddAgent={handleOpenAddAgentForManager}
                onDeleteUser={handleOpenDeleteUser}
                onViewLeads={handleViewLeads}
              />
            )}
          </div>

          {teamPagination.totalItems > 0 && (
            <div className="border-t border-neutral-200 px-6 py-4 bg-white">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setTeamCurrentPage(1)}
                    disabled={teamPagination.currentPage === 1}
                    className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <i className="fas fa-angle-double-left mr-1" aria-hidden="true"></i>
                    First
                  </button>
                  <button
                    type="button"
                    onClick={() => setTeamCurrentPage(Math.max(teamPagination.currentPage - 1, 1))}
                    disabled={teamPagination.currentPage === 1}
                    className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <i className="fas fa-angle-left mr-1" aria-hidden="true"></i>
                    Previous
                  </button>
                </div>

                <span className="text-sm text-neutral-600 text-center">
                  Page {teamPagination.currentPage} of {teamPagination.totalPages}
                </span>

                <div className="flex items-center gap-2 sm:justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      setTeamCurrentPage(Math.min(teamPagination.currentPage + 1, teamPagination.totalPages))
                    }
                    disabled={teamPagination.currentPage === teamPagination.totalPages}
                    className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Next
                    <i className="fas fa-angle-right ml-1" aria-hidden="true"></i>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTeamCurrentPage(teamPagination.totalPages)}
                    disabled={teamPagination.currentPage === teamPagination.totalPages}
                    className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Last
                    <i className="fas fa-angle-double-right ml-1" aria-hidden="true"></i>
                  </button>
                </div>
              </div>
            </div>
          )}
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
          manager={selectedManagerForAddAgent || profile}
          onClose={() => {
            setShowAddAgentModal(false)
            setSelectedManagerForAddAgent(null)
          }}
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
      {showEditAgentModal && selectedAgentForEdit && (
        <EditAgentModal
          agent={selectedAgentForEdit}
          onClose={() => {
            setShowEditAgentModal(false)
            setSelectedAgentForEdit(null)
          }}
          onUpdate={handleUpdateAgent}
        />
      )}

      <TaskWidget user={profile ?? null} />
    </div>
  )
}

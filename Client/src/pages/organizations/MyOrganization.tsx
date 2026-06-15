import React, { useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useProfile } from '../../hooks/useProfile'
import Swal from 'sweetalert2'
import { mapToCrmUserProfile, type CrmUserProfile } from '../../types/user'
import { sendLeadAssignmentNotifications, sendUserCreationNotification } from '../../utils/notifications'
import { UserService } from '../../services/userService'
import { hasPermission } from '../../utils/permissions'
import { usePermissions } from '../../components/layout/permissions-context'
import { useFilterClearGuard, useUnsavedChangesPrompt } from '../../hooks/useUnsavedChangesPrompt'
import { validatePasswordLength } from '../../utils/inputSanitizers'
import ZohoStyleFilterPanel from '../../components/filters/FilterSlidebar'
import type { ZohoFilterData } from '../../components/filters/FilterSlidebar'
import TransferAgentsModal from '../../components/TransferAgentsModal'
import EditManagerModal from '../../components/organizations/EditManagerModal'
import EditAgentModal from '../../components/organizations/EditAgentModal'
import AddAgentModal from '../../components/organizations/AddAgentModal'
import AddManagerModal from '../../components/organizations/AddManagerModal'
import LeadAssignmentModal from '../../components/organizations/LeadAssignmentModal'
import ReassignManagerAgentsModal from '../../components/organizations/ReassignManagerAgentsModal'
import ReassignAgentLeadsModal from '../../components/organizations/ReassignAgentLeadsModal'
import './MyOrganization.css'
import StatCard from '../../components/StatCards'

// Simple Lead type definition (replace with proper Database type when available)
type Lead = {
  id: string
  full_name?: string | null
  first_name?: string | null
  last_name?: string | null
  email?: string | null
  phone?: string | null
  mobile?: string | null
  company?: string | null
  [key: string]: unknown
}

import TaskWidget from '../../components/TaskWidget'

const toCrmUserProfiles = (
  users: unknown[] | null | undefined
): CrmUserProfile[] =>
  (users || [])
    .map((user) => mapToCrmUserProfile(user))
    .filter((user): user is CrmUserProfile => user !== null)


export default function MyOrganization() {
  const navigate = useNavigate()
  const { data: profile } = useProfile()
  const { hasPermission: hasPermissionSync } = usePermissions()

  const [isAddUserDropdownOpen, setIsAddUserDropdownOpen] = useState(false)
  const addUserDropdownRef = useRef<HTMLDivElement>(null)

  const canAddManager = profile?.role === 'administrator' || profile?.role === 'organization' || hasPermissionSync('add_managers')
  const canAddAgent = profile?.role === 'administrator' || profile?.role === 'organization' || hasPermissionSync('add_agents')
  const canAddHr = profile?.role === 'administrator' || profile?.role === 'organization' || hasPermissionSync('create_employees')
  const canAddOther = profile?.role === 'administrator' || profile?.role === 'organization' || hasPermissionSync('create_employees')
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

  const [organization, setOrganization] = useState<CrmUserProfile | null>(null)
  const [managers, setManagers] = useState<CrmUserProfile[]>([])
  const [agents, setAgents] = useState<CrmUserProfile[]>([])
  const [allOrganizationAgents, setAllOrganizationAgents] = useState<CrmUserProfile[]>([])
  const [hrs, setHrs] = useState<CrmUserProfile[]>([])
  const [others, setOthers] = useState<CrmUserProfile[]>([])

  const [viewMode, setViewMode] = useState<'hierarchy' | 'flat'>('hierarchy')
  const [expandedManagers, setExpandedManagers] = useState<Record<string, boolean>>({})
  const [selectedMember, setSelectedMember] = useState<CrmUserProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedManager, setSelectedManager] = useState<CrmUserProfile | null>(null)
  const [pendingUsers, setPendingUsers] = useState<CrmUserProfile[]>([])
  const [showAgents, setShowAgents] = useState(false)
  const [showAddManagerModal, setShowAddManagerModal] = useState(false)
  const [showAddAgentModal, setShowAddAgentModal] = useState(false)
  const [showEditManagerModal, setShowEditManagerModal] = useState(false)
  const [showEditAgentModal, setShowEditAgentModal] = useState(false)
  const [showLeadAssignmentModal, setShowLeadAssignmentModal] = useState(false)
  const [selectedAgent, setSelectedAgent] = useState<CrmUserProfile | null>(null)
  const [selectedManagerForAgent, setSelectedManagerForAgent] = useState<CrmUserProfile | null>(null)
  const [selectedManagerForEdit, setSelectedManagerForEdit] = useState<CrmUserProfile | null>(null)
  const [selectedAgentForEdit, setSelectedAgentForEdit] = useState<CrmUserProfile | null>(null)
  const [leads, setLeads] = useState<Lead[]>([])
  const [agentLeadCounts, setAgentLeadCounts] = useState<Record<string, number>>({})
  const [showReassignManagerModal, setShowReassignManagerModal] = useState(false)
  const [managerToDelete, setManagerToDelete] = useState<CrmUserProfile | null>(null)
  const [agentsToReassign, setAgentsToReassign] = useState<CrmUserProfile[]>([])
  const [selectedManagerForReassign, setSelectedManagerForReassign] = useState<string>('')
  const [showReassignAgentLeadsModal, setShowReassignAgentLeadsModal] = useState(false)
  const [agentToDelete, setAgentToDelete] = useState<CrmUserProfile | null>(null)
  const [showTransferAgentsModal, setShowTransferAgentsModal] = useState(false)
  const [selectedManagerForTransfer, setSelectedManagerForTransfer] = useState<CrmUserProfile | null>(null)
  const [agentLeadsToReassign, setAgentLeadsToReassign] = useState<Lead[]>([])
  const [selectedManagerForLeadReassign, setSelectedManagerForLeadReassign] = useState<string>('')
  const [assignmentMethod, setAssignmentMethod] = useState<'random' | 'round_robin'>('round_robin')
  const [assignmentType, setAssignmentType] = useState<'all' | 'specific'>('all')
  const [selectedAgentsForReassign, setSelectedAgentsForReassign] = useState<string[]>([])
  const [availableAgentsForReassign, setAvailableAgentsForReassign] = useState<CrmUserProfile[]>([])

  const [selectedAgentForTransfer, setSelectedAgentForTransfer] = useState<CrmUserProfile | null>(null)

  // Drag and drop states for metrics cards
  const [cardOrder, setCardOrder] = useState<string[]>(['managers', 'agents', 'hrs', 'others'])
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null)
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)

  // Load card order from localStorage or default on user role load
  useEffect(() => {
    if (profile?.role) {
      const savedOrder = localStorage.getItem(`my_organization_metrics_order_${profile.role}`)
      if (savedOrder) {
        try {
          const parsed = JSON.parse(savedOrder)
          const defaultOrder = ['managers', 'agents', 'hrs', 'others']
          if (Array.isArray(parsed) && parsed.length === defaultOrder.length) {
            const hasSameKeys = parsed.every(key => defaultOrder.includes(key))
            if (hasSameKeys) {
              setCardOrder(parsed)
              return
            }
          }
        } catch (e) {
          console.error('Error loading organization metrics card order:', e)
        }
      }
      setCardOrder(['managers', 'agents', 'hrs', 'others'])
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
      localStorage.setItem(`my_organization_metrics_order_${profile.role}`, JSON.stringify(newOrder))
    }

    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  const handleDragEnd = () => {
    setDraggedIndex(null)
    setDragOverIndex(null)
  }


  const [searchTerm, setSearchTerm] = useState('');
  const savedManagerSearchTermRef = useRef('');
  const [showZohoFilters, setShowZohoFilters] = useState(false)
  const [activeZohoFiltersCount, setActiveZohoFiltersCount] = useState(0)
  const [zohoFilters, setZohoFilters] = useState<ZohoFilterData>({ fieldFilters: [] })
  const hasActiveFilters = Boolean(searchTerm.trim()) || activeZohoFiltersCount > 0

  const [currentPage, setCurrentPage] = useState(1)
  const itemsPerPage = 10
  const [isPaginating, setIsPaginating] = useState(false)

  const handlePageChange = (newPage: number) => {
    if (newPage === currentPage) return
    setIsPaginating(true)
    setTimeout(() => {
      setCurrentPage(newPage)
      setIsPaginating(false)
    }, 150)
  }

  useEffect(() => {
    setCurrentPage(1)
  }, [searchTerm, zohoFilters])

  const handleApplyZohoFilters = (filters: ZohoFilterData) => {
    console.log('Applying filters:', filters)
    setZohoFilters(filters)
    const activeCount = filters.fieldFilters.filter(f => f.active).length
    setActiveZohoFiltersCount(activeCount)



  }

  const handleClearZohoFilters = () => {
    setZohoFilters({ fieldFilters: [] })
    setActiveZohoFiltersCount(0)
  }

  const handleClearAllFilters = () => {
    setSearchTerm('')
    handleClearZohoFilters()
  }

  const checkFilterMatch = (item: CrmUserProfile, filters: ZohoFilterData) => {
    if (!filters.fieldFilters || filters.fieldFilters.length === 0) return true

    return filters.fieldFilters.every(filter => {
      if (!filter.active) return true

      if (filter.id === 'manager_id' && filter.type === 'multiselect' && Array.isArray(filter.value) && filter.value.length > 0) {
        const selected = filter.value.map(v => String(v))

        if (item.role === 'manager') {
          const isMatch =
            selected.includes(item.id) ||
            (item.name ? selected.some(v => v.toLowerCase() === String(item.name).toLowerCase()) : false)
          return filter.operator === 'exclude' ? !isMatch : isMatch
        }

        if (item.role === 'agent') {
          const parentId = String((item as unknown as { parent_id?: string | null }).parent_id || '')
          const isMatch = selected.includes(parentId)
          return filter.operator === 'exclude' ? !isMatch : isMatch
        }

        return true
      }

      if (filter.id === 'agent_id' && filter.type === 'multiselect' && Array.isArray(filter.value) && filter.value.length > 0) {
        const selected = filter.value.map(v => String(v))

        if (item.role === 'manager') {
          return true
        }

        if (item.role === 'agent') {
          const isMatch = selected.includes(item.id)
          return filter.operator === 'exclude' ? !isMatch : isMatch
        }

        return true
      }

      const itemValue = item[filter.field as keyof CrmUserProfile]
      const stringValue = String(itemValue || '').toLowerCase()

      if (filter.type === 'text') {
        const filterValue = String(filter.value || '').toLowerCase()
        const isMatch = stringValue.includes(filterValue)

        return filter.operator === 'exclude' ? !isMatch : isMatch
      }

      if (filter.type === 'multiselect') {
        if (Array.isArray(filter.value) && filter.value.length > 0) {
          // For multiselect, we treat it as an exact match or 'is one of'
          const isMatch = filter.value.some(v => String(v).toLowerCase() === stringValue)
          return filter.operator === 'exclude' ? !isMatch : isMatch
        }
      }
      return true
    })
  }

  const organizationGuardMessage = 'Please finish or close the organization management modal before leaving this page.'

  const hasModalOpen =
    showAddManagerModal ||
    showAddAgentModal ||
    showEditManagerModal ||
    showEditAgentModal ||
    showLeadAssignmentModal ||
    showReassignManagerModal ||
    showReassignAgentLeadsModal ||
    showTransferAgentsModal

  useUnsavedChangesPrompt({
    active: hasModalOpen,
    message: organizationGuardMessage,
    icon: 'info',
    confirmText: undefined,
    cancelText: 'OK',
    onConfirm: null,
    beforeUnload: hasModalOpen,
    source: 'org-modal-guard'
  })

  useFilterClearGuard({
    active: !hasModalOpen && hasActiveFilters,
    onClear: handleClearAllFilters,
    beforeUnload: false,
    source: 'org-filter-guard'
  })

  const fetchOrganizationDetails = useCallback(async () => {
    if (!profile) return

    try {
      setLoading(true)
      setError(null)

      setOrganization(profile)

      // Fetch org members via API (service role) — direct Supabase reads fail under RLS
      const userData = await UserService.listUsers({ organization_id: profile.id })
      const mappedUsers = toCrmUserProfiles(userData)

      // Separate pending users (awaiting permission grant) from active members
      const pendingUserList = mappedUsers.filter((u) => u.status === 'pending')
      setPendingUsers(pendingUserList)

      // Only show active members in the role buckets
      const activeUsers = mappedUsers.filter((u) => u.status !== 'pending')

      // Filter by role
      const managerUsers = activeUsers.filter((u) => u.role === 'manager')
      const agentUsers = activeUsers.filter((u) => u.role === 'agent')
      const hrUsers = activeUsers.filter((u) => u.role === 'hr')
      const otherUsers = activeUsers.filter((u) => u.role === 'other')

      setManagers(managerUsers)
      setHrs(hrUsers)
      setOthers(otherUsers)
      setAllOrganizationAgents(agentUsers)
      setAgents([]) // Reset specific manager's agents view

    } catch (err) {
      console.error('Error fetching organization details:', err)
      setError(err instanceof Error ? err.message : 'Failed to fetch organization details')
    } finally {
      setLoading(false)
    }
  }, [profile])

  useEffect(() => {
    if (profile?.role === 'organization') {
      void fetchOrganizationDetails()
    }
  }, [profile, fetchOrganizationDetails])

  const handleViewAgents = async (manager: CrmUserProfile) => {
    setSelectedManager(manager)
    setShowAgents(true)
    savedManagerSearchTermRef.current = searchTerm
    setSearchTerm('')


    try {
      // Fetch agents for this specific manager
      const { data: agentData, error: agentError } = await supabase
        .from('users')
        .select('*')
        .eq('parent_id', manager.id)
        .eq('role', 'agent')

      if (agentError) throw agentError
      const mappedAgents = toCrmUserProfiles(agentData)
      setAgents(mappedAgents)

      // Fetch lead counts for each agent
      await fetchAgentLeadCounts(mappedAgents)
    } catch (err) {
      console.error('Error fetching agents:', err)
      setError(err instanceof Error ? err.message : 'Failed to fetch agents')
    }
  }

  // Fetch lead counts for agents
  const fetchAgentLeadCounts = async (agentList: CrmUserProfile[]) => {
    try {
      const agentIds = agentList.map(agent => agent.id)
      if (agentIds.length === 0) return

      // Use count queries for each agent to bypass 1000 limit
      const countPromises = agentIds.map(async (agentId) => {
        const { count, error } = await supabase
          .from('leads')
          .select('id', { count: 'exact', head: true })
          .eq('assigned_to', agentId)

        if (error) {
          console.error(`Error fetching leads count for agent ${agentId}:`, error)
          return { agentId, count: 0 }
        }

        return { agentId, count: count || 0 }
      })

      const results = await Promise.all(countPromises)
      const counts: Record<string, number> = {}
      results.forEach(result => {
        counts[result.agentId] = result.count
      })

      setAgentLeadCounts(counts)
    } catch (err) {
      console.error('Error fetching lead counts:', err)
    }
  }

  // Transfer agents to another manager
  const handleTransferAgents = async (selectedAgentIds: string[], newManagerId: string) => {
    const sourceManagerId =
      selectedManagerForTransfer?.id ||
      selectedAgentForTransfer?.parent_id

    if (!sourceManagerId || !profile) return

    try {
      // Show loading
      Swal.fire({
        title: 'Transferring...',
        text: 'Please wait while we transfer agents.',
        allowOutsideClick: false,
        didOpen: () => {
          Swal.showLoading()
        }
      })

      // Verify the new manager exists and belongs to the same organization
      const { data: newManagerData, error: managerError } = await supabase
        .from('users')
        .select('id, organization_id')
        .eq('id', newManagerId)
        .single()

      if (managerError || !newManagerData) {
        throw new Error('Failed to fetch new manager details')
      }

      // Verify agents belong to the current manager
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

      // Update all agents' parent_id and reporting_manager_id to the new manager
      const { error: updateError } = await supabase
        .from('users')
        .update({
          parent_id: newManagerId,
          reporting_manager_id: newManagerId,
          updated_at: new Date().toISOString()
        })
        .in('id', selectedAgentIds)

      if (updateError) {
        console.error('Error transferring agents:', updateError)
        throw new Error(`Failed to transfer agents: ${updateError.message}`)
      }

      // Close modal and refresh data
      setShowTransferAgentsModal(false)
      setSelectedManagerForTransfer(null)
      await fetchOrganizationDetails()

      await Swal.fire({
        title: 'Success!',
        text: `${selectedAgentIds.length} agent(s) transferred successfully.`,
        icon: 'success',
        confirmButtonText: 'OK'
      })
    } catch (err) {
      console.error('Error transferring agents:', err)
      await Swal.fire({
        title: 'Error!',
        text: err instanceof Error ? err.message : 'Failed to transfer agents',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  const handleCloseAgents = () => {
    setShowAgents(false)
    setSelectedManager(null)
    setAgents([]) // Clear agents when closing the view
    setAgentLeadCounts({})
    setSearchTerm(savedManagerSearchTermRef.current)
  }

  /** Select a member to show in the right-side profile detail panel.
   *  Clicking the already-selected member deselects them. */
  const handleSelectMember = (member: CrmUserProfile) => {
    setSelectedMember((prev) => (prev?.id === member.id ? null : member))
  }

  // Create Manager - Using Backend API (secure password hashing on backend)
  const handleCreateManager = async (managerData: {
    name: string
    email: string
    password: string
    phone: string
    profileImage?: string | null
    agents: Array<{ name: string; email: string; password: string; phone: string; profileImage?: string | null; employeeId?: string }>
    employeeId?: string
  }) => {
    if (!organization) return

    try {
      const sanitizedAgents = managerData.agents
        .map(agent => ({
          name: agent.name.trim(),
          email: agent.email.trim(),
          password: agent.password.trim(),
          phone: agent.phone.trim(),
          profileImage: agent.profileImage ?? undefined,
        }))
        .filter(agent => agent.name && agent.email && agent.phone)

      if (sanitizedAgents.length === 0) {
        await Swal.fire({
          title: 'Add Agents',
          text: 'Please add at least one agent when creating a manager.',
          icon: 'warning',
          confirmButtonText: 'OK'
        })
        return
      }

      const invalidPassword = sanitizedAgents.find(agent => validatePasswordLength(agent.password) !== null)
      if (invalidPassword) {
        await Swal.fire({
          title: 'Add Agent Password',
          text: validatePasswordLength(invalidPassword.password) ?? 'Agent passwords must be between 8 and 16 characters.',
          icon: 'warning',
          confirmButtonText: 'OK'
        })
        return
      }

      // Check if user has permission to add managers
      if (profile && profile.role !== 'administrator') {
        if (!hasPermissionSync('add_managers')) {
          await Swal.fire({
            title: 'Permission Denied',
            text: 'You do not have permission to add managers to this organization.',
            icon: 'error',
            confirmButtonText: 'OK'
          })
          return
        }
      }

      // Use backend API - password hashing happens on backend
      const result = await UserService.createManager({
        name: managerData.name,
        email: managerData.email,
        password: managerData.password,
        phone: managerData.phone,
        organizationId: organization.id,
        profileImage: managerData.profileImage ?? undefined,
        initialAgents: sanitizedAgents.map(agent => ({
          name: agent.name,
          email: agent.email,
          password: agent.password,
          phone: agent.phone,
          profileImage: agent.profileImage
        }))
      })

      if (!result.success || !result.manager) {
        throw new Error(result.error || 'Failed to create manager')
      }

      // Refresh managers list
      await fetchOrganizationDetails()

      // Success message (show temp password if auto-generated)
      const managerMessage = result.tempPassword
        ? `Manager created successfully! Temporary password: ${result.tempPassword}`
        : 'Manager has been created successfully.'

      const agentMessages = (result.agents ?? []).map(createdAgent => {
        if (createdAgent.tempPassword) {
          return `Agent "${createdAgent.name}" created with temporary password: ${createdAgent.tempPassword}`
        }
        return `Agent "${createdAgent.name}" has been created successfully.`
      })

      const successMessage = agentMessages.length > 0
        ? [managerMessage, ...agentMessages].join('\n')
        : managerMessage

      await Swal.fire({
        title: 'Success!',
        text: successMessage,
        icon: 'success',
        confirmButtonText: 'OK'
      })

      setShowAddManagerModal(false)
    } catch (err) {
      console.error('Error creating manager:', err)
      await Swal.fire({
        title: 'Error!',
        text: err instanceof Error ? err.message : 'Failed to create manager',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  // Handle Lead Assignment
  const handleAssignLead = async (agent: CrmUserProfile) => {
    setSelectedAgent(agent)
    setShowLeadAssignmentModal(true)

    try {
      if (!organization?.id) {
        throw new Error('Organization context is missing')
      }

      console.log('Fetching leads for organization:', organization.id)

      // Fetch available leads scoped to this organization
      const { data: leadsData, error: leadsError } = await supabase
        .from('leads')
        .select('*')
        .is('assigned_to', null) // Only unassigned leads
        .eq('organization_id', organization.id)
        .limit(20)

      console.log('Unassigned leads:', leadsData)
      console.log('Leads error:', leadsError)

      if (leadsError) throw leadsError
      setLeads(leadsData || [])
    } catch (err) {
      console.error('Error fetching leads:', err)
      setError(err instanceof Error ? err.message : 'Failed to fetch leads')
    }
  }

  const handleAssignLeadToAgent = async (leadId: string) => {
    if (!selectedAgent) return

    try {
      // Find the lead in the current list for immediate UI update
      const leadToAssign = leads.find(lead => lead.id === leadId)

      // Optimize: Update the database immediately without fetching first
      const { data: updatedLead, error } = await supabase
        .from('leads')
        .update({ assigned_to: selectedAgent.id })
        .eq('id', leadId)
        .select('id, assigned_to, full_name, first_name, last_name')
        .single()

      if (error) {
        // Check if it's a duplicate assignment error
        if (error.code === '23505' || error.message.includes('duplicate')) {
          setShowLeadAssignmentModal(false)
          setSelectedAgent(null)
          await Swal.fire({
            title: 'Already Assigned',
            text: `This lead is already assigned to ${selectedAgent.name}`,
            icon: 'info',
            confirmButtonText: 'OK'
          })
          return
        }
        throw error
      }

      // Immediately update UI for better UX (optimistic update)
      // Remove the assigned lead from the list
      setLeads(prevLeads => prevLeads.filter(lead => lead.id !== leadId))

      // Update the lead count for this agent
      setAgentLeadCounts(prev => ({
        ...prev,
        [selectedAgent.id]: (prev[selectedAgent.id] || 0) + 1
      }))

      // Close modal immediately for better UX (before showing success)
      setShowLeadAssignmentModal(false)
      setSelectedAgent(null)

      // Show success message (don't wait for notifications)
      await Swal.fire({
        title: 'Success!',
        text: 'Lead has been assigned successfully.',
        icon: 'success',
        confirmButtonText: 'OK',
        timer: 2000,
        timerProgressBar: true
      })

      // Send notifications asynchronously (non-blocking) after UI update
      if (updatedLead && profile) {
        const leadName: string = (leadToAssign?.full_name ||
          leadToAssign?.first_name ||
          leadToAssign?.last_name ||
          updatedLead.full_name ||
          `${updatedLead.first_name || ''} ${updatedLead.last_name || ''}`.trim() ||
          'Unknown Lead') as string

        // Fire and forget - don't await to avoid blocking
        sendLeadAssignmentNotifications({
          leadId: leadId,
          leadName: leadName,
          assignedToUserId: selectedAgent.id,
          assignedToUserName: selectedAgent.name,
          assignedToUserRole: selectedAgent.role,
          assignedByUserId: profile.id,
          assignedByUserName: profile.name,
          organizationId: organization?.id
        }).catch(err => {
          // Log error but don't show to user since assignment already succeeded
          console.error('Failed to send notification (assignment succeeded):', err)
        })
      }
    } catch (err) {
      console.error('Error assigning lead:', err)
      await Swal.fire({
        title: 'Error!',
        text: err instanceof Error ? err.message : 'Failed to assign lead',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  // Create Agent - Using Backend API (secure password hashing on backend)
  const handleCreateAgent = async (agentData: { name: string; email: string; password: string; phone?: string; profileImage?: string | null; can_call?: boolean; callerdesk_member_id?: string | number | null; callerdesk_extension?: string | null; agent_type?: 'human' | 'ai' }) => {
    if (!selectedManagerForAgent || !organization) return

    try {
      if (profile && profile.role !== 'administrator') {
        const hasAddAgentPermission = await hasPermission(organization, 'add_agents')
        if (!hasAddAgentPermission) {
          await Swal.fire({
            title: 'Permission Denied',
            text: 'You do not have permission to add agents to this organization.',
            icon: 'error',
            confirmButtonText: 'OK'
          })
          return
        }
      }

      const trimmedName = agentData.name.trim()
      const trimmedEmail = agentData.email.trim()
      const trimmedPhone = agentData.phone?.trim()
      const trimmedMemberId = (typeof agentData.callerdesk_member_id === 'string' 
        ? agentData.callerdesk_member_id.trim() 
        : agentData.callerdesk_member_id?.toString().trim()) || null
      const trimmedExtension = agentData.callerdesk_extension?.trim() || null

      // Use backend API - password hashing happens on backend
      const result = await UserService.createAgent({
        name: trimmedName,
        email: trimmedEmail,
        password: agentData.password,
        phone: trimmedPhone,
        managerId: selectedManagerForAgent.id,
        organizationId: organization.id,
        profileImage: agentData.profileImage ?? undefined,
        can_call: agentData.can_call,
        callerdesk_member_id: trimmedMemberId,
        callerdesk_extension: trimmedExtension,
        agent_type: agentData.agent_type || 'human'
      })

      if (!result.success || !result.agent) {
        throw new Error(result.error || 'Failed to create agent')
      }

      const insertedAgent = result.agent

      // Success message (show temp password if auto-generated)
      const successMessage = result.tempPassword
        ? `Agent created successfully! Temporary password: ${result.tempPassword}`
        : 'Agent has been created successfully.'

      // Close modal immediately
      setShowAddAgentModal(false)
      setSelectedManagerForAgent(null)

      // Start background tasks (Notifications & Data Refresh)
      const backgroundTasksPromise = (async () => {
        // 1. Send notification
        if (insertedAgent && profile && organization) {
          try {
            await sendUserCreationNotification({
              userId: insertedAgent.id,
              userName: trimmedName,
              userEmail: trimmedEmail,
              userRole: 'agent',
              organizationId: organization.id,
              organizationName: organization.name,
              createdByUserId: profile.id,
              createdByUserName: profile.name,
              parentId: selectedManagerForAgent.id,
              parentName: selectedManagerForAgent.name
            })
          } catch (notificationError) {
            console.error('Notification failed but agent creation succeeded:', notificationError)
          }
        }

        // 2. Refresh data
        try {
          // Refresh agents list if we're currently viewing agents
          if (showAgents && selectedManager) {
            await handleViewAgents(selectedManager)
          }
          // Refresh the complete organization agents list
          await fetchOrganizationDetails()
        } catch (refreshError) {
          console.error('Error refreshing data in background:', refreshError);
        }
      })();

      // Show success popup immediately (don't wait for background tasks)
      await Swal.fire({
        title: 'Success!',
        text: successMessage,
        icon: 'success',
        confirmButtonText: 'OK'
      })

      // Ensure background tasks complete (optional, just to keep function scope alive if needed by framework)
      await backgroundTasksPromise

    } catch (err) {
      console.error('Error creating user:', err)
      await Swal.fire({
        title: 'Error!',
        text: err instanceof Error ? err.message : 'Failed to create agent',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  // Delete Manager
  const handleDeleteManager = async (manager: CrmUserProfile) => {
    try {
      // Check if this manager has agents
      const { data: agentsData, error: agentsError } = await supabase
        .from('users')
        .select('*')
        .eq('parent_id', manager.id)
        .eq('role', 'agent')

      if (agentsError) {
        throw new Error(`Failed to check for agents: ${agentsError.message}`)
      }

      const hasAgents = agentsData && agentsData.length > 0

      // If manager has agents, show reassignment modal
      if (hasAgents) {
        setManagerToDelete(manager)
        setAgentsToReassign(toCrmUserProfiles(agentsData))
        setShowReassignManagerModal(true)
        return
      }

      // If no agents, proceed with deletion
      const result = await Swal.fire({
        title: 'Are you sure?',
        text: `Do you want to delete ${manager.name}? This action cannot be undone.`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: 'var(--color-error)',
        cancelButtonColor: 'var(--color-primary)',
        confirmButtonText: 'Yes, delete it!',
        cancelButtonText: 'Cancel'
      })

      if (result.isConfirmed) {
        await executeDeleteManager(manager)
      }
    } catch (err) {
      console.error('Error deleting manager:', err)
      await Swal.fire({
        title: 'Error!',
        text: err instanceof Error ? err.message : 'Failed to delete manager',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  // Execute manager deletion after reassignment
  const executeDeleteManager = async (manager: CrmUserProfile) => {
    try {
      // Show loading
      Swal.fire({
        title: 'Deleting...',
        text: 'Please wait while we delete the manager.',
        allowOutsideClick: false,
        didOpen: () => {
          Swal.showLoading()
        }
      })

      // Delete the manager
      const { error: managerError } = await supabase
        .from('users')
        .delete()
        .eq('id', manager.id)

      if (managerError) {
        console.error('Error deleting manager:', managerError)
        throw new Error(`Failed to delete manager: ${managerError.message}`)
      }

      // Success message
      await Swal.fire({
        title: 'Success!',
        text: `Manager "${manager.name}" has been deleted successfully.`,
        icon: 'success',
        confirmButtonText: 'OK'
      })

      // Refresh the organization details
      await fetchOrganizationDetails()
    } catch (err) {
      console.error('Error deleting manager:', err)
      await Swal.fire({
        title: 'Error!',
        text: err instanceof Error ? err.message : 'Failed to delete manager',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  // Reassign agents to another manager
  const handleReassignAgents = async () => {
    if (!managerToDelete || !selectedManagerForReassign) return

    try {
      // Show loading
      Swal.fire({
        title: 'Reassigning...',
        text: 'Please wait while we reassign agents.',
        allowOutsideClick: false,
        didOpen: () => {
          Swal.showLoading()
        }
      })

      // Get organization_id from the new manager
      const { data: newManagerData, error: managerError } = await supabase
        .from('users')
        .select('organization_id')
        .eq('id', selectedManagerForReassign)
        .single()

      if (managerError || !newManagerData) {
        throw new Error('Failed to fetch new manager details')
      }

      // Update all agents' parent_id and reporting_manager_id to the new manager
      const agentIds = agentsToReassign.map(agent => agent.id)
      const { error: updateError } = await supabase
        .from('users')
        .update({
          parent_id: selectedManagerForReassign,
          reporting_manager_id: selectedManagerForReassign
        })
        .in('id', agentIds)

      if (updateError) {
        console.error('Error reassigning agents:', updateError)
        throw new Error(`Failed to reassign agents: ${updateError.message}`)
      }

      // Now delete the old manager
      await executeDeleteManager(managerToDelete)

      // Close modal and reset state
      setShowReassignManagerModal(false)
      setManagerToDelete(null)
      setAgentsToReassign([])
      setSelectedManagerForReassign('')
    } catch (err) {
      console.error('Error reassigning agents:', err)
      await Swal.fire({
        title: 'Error!',
        text: err instanceof Error ? err.message : 'Failed to reassign agents',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  // Delete Agent
  const handleDeleteAgent = async (agent: CrmUserProfile) => {
    try {
      // Prevent managers from deleting their own agents
      if (profile?.role === 'manager' && agent.parent_id === profile.id) {
        await Swal.fire({
          title: 'Permission Denied',
          text: 'Managers cannot delete their own agents. Please contact an administrator or organization user.',
          icon: 'error',
          confirmButtonText: 'OK'
        })
        return
      }

      // Ensure the manager retains at least one agent
      if (agent.parent_id) {
        const { count: managerAgentCount, error: managerAgentError } = await supabase
          .from('users')
          .select('id', { count: 'exact', head: true })
          .eq('parent_id', agent.parent_id)
          .eq('role', 'agent')

        if (managerAgentError) {
          throw new Error(`Failed to verify manager's agents: ${managerAgentError.message}`)
        }

        if ((managerAgentCount ?? 0) <= 1) {
          const createAgentPrompt = await Swal.fire({
            title: 'Create New Agent',
            text: 'Each manager must have at least one agent. Please create a new agent before deleting the existing one.',
            icon: 'info',
            showCancelButton: true,
            confirmButtonColor: 'var(--color-primary)',
            cancelButtonColor: 'var(--color-gray-500)',
            confirmButtonText: 'Create Agent',
            cancelButtonText: 'Cancel',
            reverseButtons: true,
            focusConfirm: true
          })

          if (createAgentPrompt.isConfirmed) {
            navigate(`/organization/team/create?role=agent&managerId=${agent.parent_id}`)
          }

          return
        }
      }

      // Check if this agent has leads
      const { data: leadsData, error: leadsError } = await supabase
        .from('leads')
        .select('*')
        .eq('assigned_to', agent.id)

      if (leadsError) {
        throw new Error(`Failed to check for leads: ${leadsError.message}`)
      }

      const hasLeads = leadsData && leadsData.length > 0

      // If agent has leads, show reassignment modal
      if (hasLeads) {
        setAgentToDelete(agent)
        setAgentLeadsToReassign(leadsData)
        setShowReassignAgentLeadsModal(true)
        return
      }

      // If no leads, proceed with deletion
      const result = await Swal.fire({
        title: 'Are you sure?',
        text: `Do you want to delete ${agent.name}? This action cannot be undone.`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: 'var(--color-error)',
        cancelButtonColor: 'var(--color-primary)',
        confirmButtonText: 'Yes, delete it!',
        cancelButtonText: 'Cancel'
      })

      if (result.isConfirmed) {
        await executeDeleteAgent(agent)
      }
    } catch (err) {
      console.error('Error deleting agent:', err)
      await Swal.fire({
        title: 'Error!',
        text: err instanceof Error ? err.message : 'Failed to delete agent',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  // Execute agent deletion
  const executeDeleteAgent = async (agent: CrmUserProfile) => {
    try {
      // Show loading
      Swal.fire({
        title: 'Deleting...',
        text: 'Please wait while we delete the agent.',
        allowOutsideClick: false,
        didOpen: () => {
          Swal.showLoading()
        }
      })

      // Delete the agent
      const { error } = await supabase
        .from('users')
        .delete()
        .eq('id', agent.id)

      if (error) {
        console.error('Error deleting agent:', error)
        throw new Error(`Failed to delete agent: ${error.message}`)
      }

      await Swal.fire({
        title: 'Success!',
        text: `Agent "${agent.name}" has been deleted successfully.`,
        icon: 'success',
        confirmButtonText: 'OK'
      })

      // Refresh users list if we're currently viewing users
      if (showAgents && selectedManager) {
        await handleViewAgents(selectedManager)
      } else if (showAgents) {
        // Viewing all agents — remove the deleted agent from the local state
        setAgents(prev => prev.filter(a => a.id !== agent.id))
        setAllOrganizationAgents(prev => prev.filter(a => a.id !== agent.id))
      }

      // Refresh the complete organization agents list
      await fetchOrganizationDetails()
    } catch (err) {
      console.error('Error deleting agent:', err)
      await Swal.fire({
        title: 'Error!',
        text: err instanceof Error ? err.message : 'Failed to delete agent',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  // Load agents for selected manager
  useEffect(() => {
    const loadManagerAgents = async () => {
      if (!selectedManagerForLeadReassign) {
        setAvailableAgentsForReassign([])
        return
      }

      try {
        const { data: agentsData, error } = await supabase
          .from('users')
          .select('*')
          .eq('parent_id', selectedManagerForLeadReassign)
          .contains('permissions', ['assign_lead'])
          .eq('status', 'active')

        if (error) throw error
        // Filter out the agent being deleted to prevent reassigning leads to the same agent
        const filteredAgents = toCrmUserProfiles(agentsData).filter(
          (agent) => agent.id !== agentToDelete?.id
        )
        setAvailableAgentsForReassign(filteredAgents)
      } catch (err) {
        console.error('Error loading manager agents:', err)
        setAvailableAgentsForReassign([])
      }
    }

    loadManagerAgents()
  }, [selectedManagerForLeadReassign, agentToDelete])

  // Reassign agent leads to other agents
  const handleReassignAgentLeads = async () => {
    if (!agentToDelete || !selectedManagerForLeadReassign) return

    try {
      // Show loading
      Swal.fire({
        title: 'Reassigning...',
        text: 'Please wait while we reassign leads to agents.',
        allowOutsideClick: false,
        didOpen: () => {
          Swal.showLoading()
        }
      })

      let agentIds: string[] = []

      // Check if assigning to all agents or specific agents
      if (assignmentType === 'specific') {
        if (selectedAgentsForReassign.length === 0) {
          throw new Error('Please select at least one agent')
        }
        agentIds = selectedAgentsForReassign
      } else {
        // Get all agents under the selected manager
        agentIds = availableAgentsForReassign.map(agent => agent.id)

        if (agentIds.length === 0) {
          throw new Error('No active agents found under the selected manager')
        }
      }

      // Distribute leads to agents based on selected method
      // Filter out closed deals (Closed Won or Closed Lost)
      const leadsToReassign = agentLeadsToReassign.filter(lead =>
        !(lead.is_deal && (lead.deal_stage === 'Closed Won' || lead.deal_stage === 'Closed Lost'))
      )

      if (leadsToReassign.length === 0) {
        throw new Error('No assignable leads/deals found. Closed deals (Closed Won or Closed Lost) cannot be reassigned.')
      }

      const closedDealsCount = agentLeadsToReassign.length - leadsToReassign.length
      if (closedDealsCount > 0) {
        await Swal.fire({
          title: 'Notice',
          text: `${closedDealsCount} closed deal${closedDealsCount !== 1 ? 's' : ''} (Closed Won or Closed Lost) ${closedDealsCount !== 1 ? 'were' : 'was'} skipped. Closed deals cannot be reassigned.`,
          icon: 'info',
          timer: 4000,
          showConfirmButton: false
        })
      }

      const assignmentMap: Record<string, string> = {}

      if (assignmentType === 'specific' && selectedAgentsForReassign.length === 1) {
        // Assign all leads to single specific agent
        for (const lead of leadsToReassign) {
          assignmentMap[lead.id] = selectedAgentsForReassign[0]
        }
      } else if (assignmentMethod === 'random') {
        // Random assignment
        for (const lead of leadsToReassign) {
          const randomIndex = Math.floor(Math.random() * agentIds.length)
          assignmentMap[lead.id] = agentIds[randomIndex]
        }
      } else {
        // Round-robin assignment
        let currentIndex = 0
        for (const lead of leadsToReassign) {
          assignmentMap[lead.id] = agentIds[currentIndex]
          currentIndex = (currentIndex + 1) % agentIds.length
        }
      }

      // Update all leads
      const leadIds = Object.keys(assignmentMap)
      for (let i = 0; i < leadIds.length; i++) {
        const leadId = leadIds[i]
        const agentId = assignmentMap[leadId]

        const { error: updateError } = await supabase
          .from('leads')
          .update({ assigned_to: agentId })
          .eq('id', leadId)

        if (updateError) {
          console.error(`Error reassigning lead ${leadId}:`, updateError)
          throw new Error(`Failed to reassign leads: ${updateError.message}`)
        }
      }

      // Now delete the agent
      await executeDeleteAgent(agentToDelete)

      // Close modal and reset state
      setShowReassignAgentLeadsModal(false)
      setAgentToDelete(null)
      setAgentLeadsToReassign([])
      setSelectedManagerForLeadReassign('')
      setAssignmentMethod('round_robin')
      setAssignmentType('all')
      setSelectedAgentsForReassign([])
      setAvailableAgentsForReassign([])
    } catch (err) {
      console.error('Error reassigning agent leads:', err)
      await Swal.fire({
        title: 'Error!',
        text: err instanceof Error ? err.message : 'Failed to reassign leads',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  // Edit Manager
  const handleEditManager = (manager: CrmUserProfile) => {
    setSelectedManagerForEdit(manager)
    setShowEditManagerModal(true)
  }

  const handleUpdateManager = async (managerData: { name: string; email: string; status: CrmUserProfile['status'] }) => {
    if (!selectedManagerForEdit) return

    try {
      const { error } = await supabase
        .from('users')
        .update({
          name: managerData.name,
          email: managerData.email,
          status: managerData.status
        })
        .eq('id', selectedManagerForEdit.id)

      if (error) throw error

      await Swal.fire({
        title: 'Success!',
        text: 'Manager has been updated successfully.',
        icon: 'success',
        confirmButtonText: 'OK'
      })

      // Refresh the organization details
      await fetchOrganizationDetails()

      setShowEditManagerModal(false)
      setSelectedManagerForEdit(null)
    } catch (err) {
      console.error('Error updating manager:', err)
      await Swal.fire({
        title: 'Error!',
        text: err instanceof Error ? err.message : 'Failed to update manager',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
  }

  // Edit Agent
  const handleEditAgent = (agent: CrmUserProfile) => {
    setSelectedAgentForEdit(agent)
    setShowEditAgentModal(true)
  }
  const handleUpdateAgent = async (agentData: {
    name: string
    email: string
    status: CrmUserProfile['status']
    phone?: string
    is_available_for_calls?: boolean
    preferences?: Record<string, unknown>
    callerdesk_member_id?: string | number | null
    callerdesk_extension?: string | null
  }) => {
    if (!selectedAgentForEdit) return

    try {
      const updateData: Partial<{
        name: string
        email: string
        status: CrmUserProfile['status']
        phone?: string
        is_available_for_calls?: boolean
        preferences?: Record<string, unknown>
        callerdesk_member_id?: number | null
        callerdesk_extension?: string | null
      }> = {
        name: agentData.name,
        email: agentData.email,
        status: agentData.status,
        callerdesk_member_id: agentData.callerdesk_member_id ? Number(agentData.callerdesk_member_id) : null,
        callerdesk_extension: agentData.callerdesk_extension || null
      };

      // Add phone number if provided
      if (agentData.phone !== undefined) {
        updateData.phone = agentData.phone;
      }

      // Add call availability if provided
      if (agentData.is_available_for_calls !== undefined) {
        updateData.is_available_for_calls = agentData.is_available_for_calls;
      }

      // Add preferences if provided
      if (agentData.preferences !== undefined) {
        updateData.preferences = agentData.preferences;
      }

      const { error } = await supabase
        .from('users')
        .update(updateData as never)
        .eq('id', selectedAgentForEdit.id)

      if (error) throw error

      await Swal.fire({
        title: 'Success!',
        text: 'Agent has been updated successfully.',
        icon: 'success',
        confirmButtonText: 'OK'
      })

      // Refresh agents list if we're currently viewing agents
      if (showAgents && selectedManager) {
        await handleViewAgents(selectedManager)
      }

      // Refresh the complete organization agents list
      await fetchOrganizationDetails()

      setShowEditAgentModal(false)
      setSelectedAgentForEdit(null)
    } catch (err) {
      console.error('Error updating user:', err)
      await Swal.fire({
        title: 'Error!',
        text: err instanceof Error ? err.message : 'Failed to update agent',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    }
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

          {/* Managers Grid Skeleton */}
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

  if (error || !organization) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <div className="mt-4 rounded-lg bg-error-light p-4">
          <div className="flex">
            <div className="flex-shrink-0">
              <i className="fas fa-exclamation-triangle text-error"></i>
            </div>
            <div className="ml-3">
              <h3 className="text-sm font-medium text-error">Error loading organization</h3>
              <div className="mt-2 text-sm text-error">
                {error || 'Organization not found'}
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  const totalAgents = allOrganizationAgents.length
  const totalHrs = hrs.length
  const totalOthers = others.length

  const metricCardConfig: Record<
    string,
    { title: string; value: number; icon: string; subtext: string; variant: string }
  > = {
    managers: {
      title: 'Managers',
      value: managers.length,
      icon: 'fas fa-user-tie',
      subtext: 'Across all teams',
      variant: 'primary',
    },
    agents: {
      title: 'Total Agents',
      value: totalAgents,
      icon: 'fas fa-users',
      subtext: 'Active in org',
      variant: 'info',
    },
    hrs: {
      title: 'HR Members',
      value: totalHrs,
      icon: 'fas fa-id-badge',
      subtext: 'Human resources',
      variant: 'success',
    },
    others: {
      title: 'Other Members',
      value: totalOthers,
      icon: 'fas fa-user',
      subtext: 'Additional roles',
      variant: 'warning',
    },
  }

  // Helpers for avatars
  const getInitials = (name?: string | null): string => {
    if (!name) return '??'
    return name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2)
  }

  const getAvatarClass = (name?: string | null): string => {
    if (!name) return 'org-av-teal'
    const classes = ['org-av-teal', 'org-av-blue', 'org-av-purple', 'org-av-coral', 'org-av-amber']
    let sum = 0
    for (let i = 0; i < name.length; i++) {
      sum += name.charCodeAt(i)
    }
    return classes[sum % classes.length]
  }

  // Filter & sort configurations
  const filterAndSortUsers = (usersList: CrmUserProfile[]) => {
    return usersList
      .filter((user) => {
        const term = searchTerm.toLowerCase().trim()
        const matchesSearch =
          !term ||
          (user.name || '').toLowerCase().includes(term) ||
          (user.email || '').toLowerCase().includes(term) ||
          (user.phone || '').toLowerCase().includes(term) ||
          (user.role || '').toLowerCase().includes(term) ||
          (user.designation || '').toLowerCase().includes(term)

        const matchesFilters = checkFilterMatch(user, zohoFilters)
        return matchesSearch && matchesFilters
      })
      .sort((a, b) => {
        const nameA = (a.name || '').toLowerCase()
        const nameB = (b.name || '').toLowerCase()
        return nameA.localeCompare(nameB)
      })
  }

  const filteredManagers = filterAndSortUsers(managers)
  const filteredHrs = filterAndSortUsers(hrs)
  const filteredOthers = filterAndSortUsers(others)
  const filteredAgents = filterAndSortUsers(agents)

  const filteredAgentsList = filterAndSortUsers(allOrganizationAgents)
  const getReportingAgents = (managerId: string) => {
    return filteredAgentsList.filter(a => a.parent_id === managerId)
  }

  const managerIds = new Set(managers.map(m => m.id))
  const standaloneAgents = allOrganizationAgents.filter(a => !a.parent_id || !managerIds.has(a.parent_id))
  const filteredStandaloneAgents = filterAndSortUsers(standaloneAgents)

  const allOrgMembers = [...managers, ...hrs, ...others, ...allOrganizationAgents]
  const filteredFlatMembers = filterAndSortUsers(allOrgMembers)

  const totalItems = filteredFlatMembers.length
  const totalPages = Math.ceil(totalItems / itemsPerPage)
  const startIndex = (currentPage - 1) * itemsPerPage
  const endIndex = startIndex + itemsPerPage
  const paginatedFlatMembers = filteredFlatMembers.slice(startIndex, endIndex)

  const departmentsCount = Array.from(
    new Set(allOrgMembers.map((u) => u.department).filter(Boolean))
  ).length

  const activeCount = allOrgMembers.filter((u) => u.status === 'active').length

  const toggleManagerExpand = (mgrId: string) => {
    setExpandedManagers((prev) => ({
      ...prev,
      [mgrId]: prev[mgrId] === false ? true : false
    }))
  }

  return (
    <div className="flex-1 flex flex-col">
      <div className="flex-1">
        <div className="w-full flex flex-col p-6">

          {/* ──────────────────────────────────────────────────────────── */}
          <div className="mb-6 flex-shrink-0">
            <div className="flex items-center justify-between mb-4 flex-wrap gap-4">
              {/* Left: icon + title + subtitle */}
              <div className="flex items-center">
                <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                  <i className="fas fa-sitemap text-white text-xl" aria-hidden="true"></i>
                </div>
                <div>
                  <h1 className="text-4xl font-bold text-neutral-800 mb-2">
                    {organization.name}
                  </h1>
                  <p className="text-neutral-600 text-lg">
                    Manage your organization's team members and hierarchy
                  </p>
                </div>
              </div>

              {/* Right: search + action buttons */}
              <div className="flex items-center gap-3 flex-wrap">
                {/* Search */}
                <div className="relative">
                  <i className="fas fa-search absolute left-3 top-1/2 transform -translate-y-1/2 text-neutral-400"></i>
                  <input
                    type="text"
                    placeholder="Search by name, email…"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-10 pr-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary w-56 shadow-sm text-sm"
                  />
                </div>

                {/* Filters */}
                <button
                  data-filter-toggle="true"
                  onClick={() => setShowZohoFilters(!showZohoFilters)}
                  className="inline-flex items-center px-4 py-2 text-sm font-semibold rounded-lg transition-all duration-200 bg-white text-primary border-2 border-primary hover:bg-primary-50 relative"
                >
                  <i className="fas fa-filter mr-2 text-primary" aria-hidden="true"></i>
                  {showZohoFilters ? 'Hide Filters' : 'Show Filters'}
                  {activeZohoFiltersCount > 0 && (
                    <span className="ml-2 bg-primary text-white text-xs px-2 py-1 rounded-full font-bold">
                      {activeZohoFiltersCount}
                    </span>
                  )}
                </button>

                

              

                {/* Add User Dropdown */}
                <div className="relative inline-block text-left" ref={addUserDropdownRef}>
                  <button
                    type="button"
                    className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg transition-all duration-200 shadow-sm ${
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
                              navigate('/organization/team/create?role=manager')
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
                              navigate('/organization/team/create?role=agent')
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
                              navigate('/organization/team/create?role=hr')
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
                              navigate('/organization/team/create?role=other')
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
              </div>
            </div>
          </div>

          {/* ── Stats Cards (drag to reorder) ───────────────────── */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            {cardOrder.map((cardKey, index) => {
              const config = metricCardConfig[cardKey]
              if (!config) return null
              return (
                <StatCard
                  key={cardKey}
                  title={config.title}
                  value={config.value}
                  icon={config.icon}
                  subtext={config.subtext}
                  variant={config.variant}
                  draggable
                  onDragStart={(e) => handleDragStart(e, index)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDrop={(e) => handleDrop(e, index)}
                  onDragEnd={handleDragEnd}
                  isDragging={draggedIndex === index}
                  isDragOver={dragOverIndex === index}
                />
              )
            })}
          </div>
          <div className="mb-6 flex flex-wrap gap-4 text-sm text-neutral-600">
            <span>
              <i className="fas fa-chart-bar mr-1 text-success" aria-hidden="true"></i>
              {activeCount} active member{activeCount !== 1 ? 's' : ''}
            </span>
            <span>
              <i className="fas fa-building mr-1 text-warning" aria-hidden="true"></i>
              {departmentsCount} department{departmentsCount !== 1 ? 's' : ''}
            </span>
          </div>

          {/* ── Pending Users Section ─────────────────────────────── */}
          {pendingUsers.length > 0 && (
            <div className="mb-6">
              <div className="org-pending-container">
                {/* Section header */}
                <div className="org-pending-header">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg org-pending-avatar flex items-center justify-center flex-shrink-0">
                      <i className="fas fa-hourglass-half text-sm"></i>
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-neutral-900 flex items-center gap-2">
                        Pending Users
                        <span className="inline-flex items-center justify-center w-5 h-5 rounded-full org-pending-title-badge text-xs font-bold">
                          {pendingUsers.length}
                        </span>
                      </h2>
                      <p className="text-xs text-neutral-500 mt-0.5">
                        These users were created via onboarding and are awaiting permission grant. Click a row to review and activate.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Pending user rows */}
                <div className="divide-y divide-neutral-100">
                  {pendingUsers.map((user) => {
                    const initials = (user.name || user.email || '?')
                      .split(' ')
                      .map((w) => w[0])
                      .join('')
                      .toUpperCase()
                      .slice(0, 2)

                    const roleColors: Record<string, string> = {
                      manager: 'org-role-manager',
                      agent: 'org-role-agent',
                      hr: 'org-role-hr',
                      other: 'org-role-other',
                    }
                    const roleColor = roleColors[user.role] ?? 'org-role-other'

                    return (
                      <div
                        key={user.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => navigate(`/organization/team/create?userId=${user.id}`)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            navigate(`/organization/team/create?userId=${user.id}`)
                          }
                        }}
                        className="org-pending-row group"
                      >
                        {/* Avatar */}
                        <div className="w-9 h-9 rounded-full org-pending-avatar flex items-center justify-center flex-shrink-0 text-sm font-bold">
                          {user.profile_image ? (
                            <img src={user.profile_image} alt={user.name} className="w-9 h-9 rounded-full object-cover" />
                          ) : (
                            initials
                          )}
                        </div>

                        {/* Name + email */}
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-neutral-800 truncate">{user.name || '—'}</p>
                          <p className="text-xs text-neutral-500 truncate">{user.email}</p>
                        </div>

                        {/* Role badge */}
                        <span className={`hidden sm:inline-flex org-member-role-badge ${roleColor} mr-0`}>
                          {user.role}
                        </span>

                        {/* Pending badge */}
                        <span className="inline-flex items-center gap-1 org-pending-badge px-2 py-0.5 rounded-full text-xs font-bold">
                          <i className="fas fa-clock text-[10px]"></i>
                          Pending
                        </span>

                        {/* Created date */}
                        <span className="hidden md:block text-xs text-neutral-400 whitespace-nowrap">
                          {new Date(user.created_at).toLocaleDateString()}
                        </span>

                        {/* Arrow hint */}
                        <i className="fas fa-chevron-right text-xs text-neutral-300 group-hover:text-warning transition-colors"></i>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ── Table Section (filter + member list) ─────────────── */}
          <div className="flex min-h-0 gap-4">

            {/* Filter Sidebar – slides in next to the table, same as Employees page */}
            {showZohoFilters && (
              <div className="w-80 flex-shrink-0 overflow-hidden border border-neutral-200 shadow-lg rounded-lg transition-all duration-300">
                <ZohoStyleFilterPanel
                  entityType="teams"
                  userRole={profile?.role || 'organization'}
                  userId={profile?.id || ''}
                  organizationId={organization?.id}
                  onApplyFilters={handleApplyZohoFilters}
                  onClearFilters={handleClearZohoFilters}
                  activeFilterCount={activeZohoFiltersCount}
                  isCollapsed={false}
                  onClose={() => setShowZohoFilters(false)}
                />
              </div>
            )}

            {/* Main table card */}
            <div className="flex-1 bg-background-secondary rounded-lg shadow-lg border flex flex-col min-h-0">

              {/* Card header: title + count + tabs */}
              <div className="px-6 py-4 border-b border-neutral-200 flex-shrink-0">
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div>
                    <h2 className="text-lg font-semibold text-neutral-900 flex items-center gap-2">
                      <i className="fas fa-sitemap text-neutral-600"></i>
                      Members
                      <span className="ml-1 text-sm font-medium text-neutral-500 bg-neutral-100 rounded-full px-2 py-0.5">
                        {viewMode === 'hierarchy'
                          ? `${filteredManagers.length + filteredHrs.length + filteredOthers.length + filteredStandaloneAgents.length} listed`
                          : `${filteredFlatMembers.length} total`}
                      </span>
                    </h2>
                    <p className="text-sm text-neutral-500 mt-0.5">
                      {viewMode === 'hierarchy' ? (
                        'All team members'
                      ) : (
                        `View ${totalItems > 0 ? `${startIndex + 1}-${Math.min(endIndex, totalItems)}` : '0-0'} of total ${totalItems} items`
                      )}
                    </p>
                  </div>

                  {/* Hierarchy / All Members tabs */}
                  <div className="flex items-center gap-1 bg-neutral-100 p-1 rounded-lg">
                    <button
                      onClick={() => setViewMode('hierarchy')}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all duration-200 ${
                        viewMode === 'hierarchy' ? 'bg-white text-primary shadow-sm' : 'text-neutral-500 hover:text-neutral-700'
                      }`}
                    >
                      <i className="fas fa-sitemap mr-1"></i>Hierarchy
                    </button>
                    <button
                      onClick={() => setViewMode('flat')}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all duration-200 ${
                        viewMode === 'flat' ? 'bg-white text-primary shadow-sm' : 'text-neutral-500 hover:text-neutral-700'
                      }`}
                    >
                      <i className="fas fa-list mr-1"></i>All Members
                    </button>
                  </div>
                </div>
              </div>
            {/* Member List Content */}
            <div className="max-h-[600px] overflow-y-auto divide-y divide-gray-200">
              {viewMode === 'hierarchy' ? (
                <>
                  {/* Managers & Reporting Agents */}
                  {filteredManagers.map((mgr) => {
                    const isExp = expandedManagers[mgr.id] !== false
                    const isSel = selectedMember?.id === mgr.id
                    const repAgents = getReportingAgents(mgr.id)

                    return (
                      <div key={mgr.id} className="org-manager-row">
                        <div 
                          className="org-manager-header" 
                          style={{ backgroundColor: isSel ? 'var(--color-primary-50)' : 'transparent' }}
                          onClick={() => handleSelectMember(mgr)}
                        >
                          <button 
                            className={`org-expand-btn ${isExp ? 'open' : ''}`}
                            onClick={(e) => {
                              e.stopPropagation()
                              toggleManagerExpand(mgr.id)
                            }}
                            aria-label="expand"
                          >
                            <i className="fas fa-chevron-right" style={{ fontSize: '11px' }} aria-hidden="true"></i>
                          </button>
                          <div className={`org-avatar-circle ${getAvatarClass(mgr.name)}`}>
                            {getInitials(mgr.name)}
                          </div>
                          <div className="org-member-info">
                            <div className="org-member-name">{mgr.name}</div>
                            <div className="org-member-email">{mgr.email}</div>
                          </div>
                          <span className="org-member-role-badge org-role-manager mr-4">{mgr.designation || 'Manager'}</span>
                          <div className={`org-status-dot ${mgr.status === 'active' ? 'org-dot-active' : 'org-dot-inactive'} mr-4`} title={mgr.status}></div>
                          
                          <div className="org-actions-row">
                            <button
                              className="org-btn org-btn-sm"
                              onClick={(e) => {
                                e.stopPropagation()
                                void handleViewAgents(mgr)
                              }}
                              title="View agents"
                            >
                              <i className="fas fa-users" style={{ fontSize: '12px' }} aria-hidden="true"></i>
                            </button>
                            <button 
                              className="org-btn org-btn-sm" 
                              onClick={(e) => {
                                e.stopPropagation()
                                setSelectedManagerForAgent(mgr)
                                setShowAddAgentModal(true)
                              }}
                              title="Quick add agent"
                            >
                              <i className="fas fa-user-plus" style={{ fontSize: '12px' }} aria-hidden="true"></i>
                            </button>
                            <button 
                              className="org-btn org-btn-sm" 
                              onClick={(e) => {
                                e.stopPropagation()
                                handleEditManager(mgr)
                              }}
                              title="Quick edit"
                            >
                              <i className="fas fa-edit" style={{ fontSize: '12px' }} aria-hidden="true"></i>
                            </button>
                            {hasPermissionSync('delete_managers') && (
                              <button 
                                className="org-btn org-btn-sm org-btn-danger" 
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleDeleteManager(mgr)
                                }}
                                title="Remove"
                              >
                                <i className="fas fa-trash" style={{ fontSize: '12px' }} aria-hidden="true"></i>
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Collapsible Direct Reports */}
                        {isExp && (
                          <div className="org-agents-section">
                            {repAgents.length === 0 ? (
                              <div className="org-empty-agents">
                                <i className="fas fa-user-slash" style={{ fontSize: '13px' }} aria-hidden="true"></i> 
                                No agents assigned yet
                              </div>
                            ) : (
                              repAgents.map((ag) => {
                                const isAgentSel = selectedMember?.id === ag.id
                                return (
                                  <div 
                                    key={ag.id} 
                                    className="org-agent-row"
                                    style={{ backgroundColor: isAgentSel ? 'var(--color-primary-50)' : 'transparent' }}
                                    onClick={() => handleSelectMember(ag)}
                                  >
                                    <div className="org-tree-line"></div>
                                    <div className={`org-avatar-circle ${getAvatarClass(ag.name)}`} style={{ width: '28px', height: '28px', fontSize: '11px' }}>
                                      {getInitials(ag.name)}
                                    </div>
                                    <div className="org-member-info">
                                      <div className="org-member-name" style={{ fontSize: '12px' }}>{ag.name}</div>
                                      <div className="org-member-email">{ag.email}</div>
                                    </div>
                                    <span className="org-member-role-badge org-role-agent mr-4">{ag.designation || 'Agent'}</span>
                                    <div className={`org-status-dot ${ag.status === 'active' ? 'org-dot-active' : 'org-dot-inactive'} mr-4`} style={{ width: '6px', height: '6px' }} title={ag.status}></div>
                                    <div className="org-actions-row">
                                      <button 
                                        className="org-btn org-btn-sm" 
                                        onClick={(e) => {
                                          e.stopPropagation()
                                          handleEditAgent(ag)
                                        }}
                                        title="Quick edit"
                                      >
                                        <i className="fas fa-edit" style={{ fontSize: '12px' }} aria-hidden="true"></i>
                                      </button>
                                      {(profile?.role === 'organization' || hasPermissionSync('transfer_agents')) && (
                                        <button 
                                          className="org-btn org-btn-sm" 
                                          onClick={(e) => {
                                            e.stopPropagation()
                                            setSelectedAgentForTransfer(ag)
                                            setSelectedManagerForTransfer(managers.find(m => m.id === ag.parent_id) || null)
                                            setShowTransferAgentsModal(true)
                                          }}
                                          title="Transfer"
                                        >
                                          <i className="fas fa-exchange-alt" style={{ fontSize: '12px' }} aria-hidden="true"></i>
                                        </button>
                                      )}
                                      {hasPermissionSync('delete_agents') && (
                                        <button 
                                          className="org-btn org-btn-sm org-btn-danger" 
                                          onClick={(e) => {
                                            e.stopPropagation()
                                            handleDeleteAgent(ag)
                                          }}
                                          title="Remove"
                                        >
                                          <i className="fas fa-trash" style={{ fontSize: '12px' }} aria-hidden="true"></i>
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                )
                              })
                            )}
                          </div>
                        )}
                      </div>
                    )
                  })}

                  {/* HR Members (Standalone Top-Level) */}
                  {filteredHrs.map((hr) => {
                    const isSel = selectedMember?.id === hr.id
                    return (
                      <div 
                        key={hr.id} 
                        className="org-manager-header"
                        style={{ backgroundColor: isSel ? 'var(--color-primary-50)' : 'transparent', paddingLeft: '44px' }}
                        onClick={() => handleSelectMember(hr)}
                      >
                        <div className={`org-avatar-circle ${getAvatarClass(hr.name)}`}>
                          {getInitials(hr.name)}
                        </div>
                        <div className="org-member-info">
                          <div className="org-member-name">{hr.name}</div>
                          <div className="org-member-email">{hr.email}</div>
                        </div>
                        <span className="org-member-role-badge org-role-hr mr-4">{hr.designation || 'HR'}</span>
                        <div className={`org-status-dot ${hr.status === 'active' ? 'org-dot-active' : 'org-dot-inactive'} mr-4`} title={hr.status}></div>
                        <div className="org-actions-row">
                          <button 
                            className="org-btn org-btn-sm" 
                            onClick={(e) => {
                              e.stopPropagation()
                              navigate(`/organization/team/create?userId=${hr.id}`)
                            }}
                            title="Edit"
                          >
                            <i className="fas fa-edit" style={{ fontSize: '12px' }} aria-hidden="true"></i>
                          </button>
                          <button 
                            className="org-btn org-btn-sm org-btn-danger" 
                            onClick={(e) => {
                              e.stopPropagation()
                              handleDeleteManager(hr)
                            }}
                            title="Remove"
                          >
                            <i className="fas fa-trash" style={{ fontSize: '12px' }} aria-hidden="true"></i>
                          </button>
                        </div>
                      </div>
                    )
                  })}

                  {/* Other Members (Standalone Top-Level) */}
                  {filteredOthers.map((other) => {
                    const isSel = selectedMember?.id === other.id
                    return (
                      <div 
                        key={other.id} 
                        className="org-manager-header"
                        style={{ backgroundColor: isSel ? 'var(--color-primary-50)' : 'transparent', paddingLeft: '44px' }}
                        onClick={() => handleSelectMember(other)}
                      >
                        <div className={`org-avatar-circle ${getAvatarClass(other.name)}`}>
                          {getInitials(other.name)}
                        </div>
                        <div className="org-member-info">
                          <div className="org-member-name">{other.name}</div>
                          <div className="org-member-email">{other.email}</div>
                        </div>
                        <span className="org-member-role-badge org-role-other mr-4">{other.designation || 'Other'}</span>
                        <div className={`org-status-dot ${other.status === 'active' ? 'org-dot-active' : 'org-dot-inactive'} mr-4`} title={other.status}></div>
                        <div className="org-actions-row">
                          <button 
                            className="org-btn org-btn-sm" 
                            onClick={(e) => {
                              e.stopPropagation()
                              navigate(`/organization/team/create?userId=${other.id}`)
                            }}
                            title="Edit"
                          >
                            <i className="fas fa-edit" style={{ fontSize: '12px' }} aria-hidden="true"></i>
                          </button>
                          <button 
                            className="org-btn org-btn-sm org-btn-danger" 
                            onClick={(e) => {
                              e.stopPropagation()
                              handleDeleteManager(other)
                            }}
                            title="Remove"
                          >
                            <i className="fas fa-trash" style={{ fontSize: '12px' }} aria-hidden="true"></i>
                          </button>
                        </div>
                      </div>
                    )
                  })}

                  {/* Standalone Agents (with no valid manager parent) */}
                  {filteredStandaloneAgents.map((ag) => {
                    const isSel = selectedMember?.id === ag.id
                    return (
                      <div 
                        key={ag.id} 
                        className="org-manager-header"
                        style={{ backgroundColor: isSel ? 'var(--color-primary-50)' : 'transparent', paddingLeft: '44px' }}
                        onClick={() => handleSelectMember(ag)}
                      >
                        <div className={`org-avatar-circle ${getAvatarClass(ag.name)}`}>
                          {getInitials(ag.name)}
                        </div>
                        <div className="org-member-info">
                          <div className="org-member-name">{ag.name}</div>
                          <div className="org-member-email">{ag.email}</div>
                        </div>
                        <span className="org-member-role-badge org-role-agent mr-4">{ag.designation || 'Agent'}</span>
                        <div className={`org-status-dot ${ag.status === 'active' ? 'org-dot-active' : 'org-dot-inactive'} mr-4`} title={ag.status}></div>
                        <div className="org-actions-row">
                          <button 
                            className="org-btn org-btn-sm" 
                            onClick={(e) => {
                              e.stopPropagation()
                              navigate(`/organization/team/create?userId=${ag.id}`)
                            }}
                            title="Edit"
                          >
                            <i className="fas fa-edit" style={{ fontSize: '12px' }} aria-hidden="true"></i>
                          </button>
                          {(profile?.role === 'organization' || hasPermissionSync('transfer_agents')) && (
                            <button 
                              className="org-btn org-btn-sm" 
                              onClick={(e) => {
                                e.stopPropagation()
                                setSelectedAgentForTransfer(ag)
                                setSelectedManagerForTransfer(null)
                                setShowTransferAgentsModal(true)
                              }}
                              title="Transfer"
                            >
                              <i className="fas fa-exchange-alt" style={{ fontSize: '12px' }} aria-hidden="true"></i>
                            </button>
                          )}
                          {hasPermissionSync('delete_agents') && (
                            <button 
                              className="org-btn org-btn-sm org-btn-danger" 
                              onClick={(e) => {
                                e.stopPropagation()
                                handleDeleteAgent(ag)
                              }}
                              title="Remove"
                            >
                              <i className="fas fa-trash" style={{ fontSize: '12px' }} aria-hidden="true"></i>
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </>
              ) : isPaginating ? (
                <div className="py-20 text-center text-neutral-500">
                  <i className="fas fa-spinner animate-spin mr-2"></i>
                  Loading page...
                </div>
              ) : (
                /* Flat view of all filtered members */
                paginatedFlatMembers.map((member) => {
                  const isSel = selectedMember?.id === member.id
                  return (
                    <div 
                      key={member.id} 
                      className="org-manager-header"
                      style={{ backgroundColor: isSel ? 'var(--color-primary-50)' : 'transparent', paddingLeft: '24px' }}
                      onClick={() => handleSelectMember(member)}
                    >
                      <div className={`org-avatar-circle ${getAvatarClass(member.name)}`}>
                        {getInitials(member.name)}
                      </div>
                      <div className="org-member-info">
                        <div className="org-member-name">{member.name}</div>
                        <div className="org-member-email">{member.email}</div>
                      </div>
                      <span className={`org-member-role-badge ${
                        member.role === 'manager' 
                          ? 'org-role-manager' 
                          : member.role === 'agent' 
                            ? 'org-role-agent' 
                            : member.role === 'hr' 
                              ? 'org-role-hr' 
                              : 'org-role-other'
                      } mr-4 capitalize`}>
                        {member.designation || member.role || 'Member'}
                      </span>
                      <div className={`org-status-dot ${member.status === 'active' ? 'org-dot-active' : 'org-dot-inactive'} mr-4`} title={member.status}></div>
                      <div className="org-actions-row">
                        <button 
                          className="org-btn org-btn-sm" 
                          onClick={(e) => {
                            e.stopPropagation()
                            navigate(`/organization/team/create?userId=${member.id}`)
                          }}
                          title="Edit"
                        >
                          <i className="fas fa-edit" style={{ fontSize: '12px' }} aria-hidden="true"></i>
                        </button>
                        {member.role === 'agent' && (profile?.role === 'organization' || hasPermissionSync('transfer_agents')) && (
                          <button 
                            className="org-btn org-btn-sm" 
                            onClick={(e) => {
                              e.stopPropagation()
                              setSelectedAgentForTransfer(member)
                              setSelectedManagerForTransfer(managers.find(m => m.id === member.parent_id) || null)
                              setShowTransferAgentsModal(true)
                            }}
                            title="Transfer"
                          >
                            <i className="fas fa-exchange-alt" style={{ fontSize: '12px' }} aria-hidden="true"></i>
                          </button>
                        )}
                        {(member.role === 'manager' && hasPermissionSync('delete_managers')) && (
                          <button 
                            className="org-btn org-btn-sm org-btn-danger" 
                            onClick={(e) => {
                              e.stopPropagation()
                              handleDeleteManager(member)
                            }}
                            title="Remove"
                          >
                            <i className="fas fa-trash" style={{ fontSize: '12px' }} aria-hidden="true"></i>
                          </button>
                        )}
                        {(member.role === 'agent' && hasPermissionSync('delete_agents')) && (
                          <button 
                            className="org-btn org-btn-sm org-btn-danger" 
                            onClick={(e) => {
                              e.stopPropagation()
                              handleDeleteAgent(member)
                            }}
                            title="Remove"
                          >
                            <i className="fas fa-trash" style={{ fontSize: '12px' }} aria-hidden="true"></i>
                          </button>
                        )}
                        {(member.role === 'hr' || member.role === 'other') && (
                          <button 
                            className="org-btn org-btn-sm org-btn-danger" 
                            onClick={(e) => {
                              e.stopPropagation()
                              handleDeleteManager(member)
                            }}
                            title="Remove"
                          >
                            <i className="fas fa-trash" style={{ fontSize: '12px' }} aria-hidden="true"></i>
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })
              )}
            </div>

            {viewMode === 'flat' && totalItems > 0 && (
              <div className="px-6 py-4 border-t border-neutral-200 bg-background-secondary flex-shrink-0">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <button
                      onClick={() => handlePageChange(1)}
                      disabled={currentPage === 1 || isPaginating}
                      className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                      <i className="fas fa-angle-double-left mr-1"></i>
                      First
                    </button>
                    <button
                      onClick={() => handlePageChange(Math.max(currentPage - 1, 1))}
                      disabled={currentPage === 1 || isPaginating}
                      className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                      <i className="fas fa-angle-left mr-1"></i>
                      Previous
                    </button>
                  </div>

                  <div className="flex items-center space-x-2">
                    <span className="text-sm text-neutral-600">
                      Page {currentPage} of {totalPages}
                    </span>
                  </div>

                  <div className="flex items-center space-x-2">
                    <button
                      onClick={() => handlePageChange(Math.min(currentPage + 1, totalPages))}
                      disabled={currentPage === totalPages || isPaginating}
                      className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                      Next
                      <i className="fas fa-angle-right ml-1"></i>
                    </button>
                    <button
                      onClick={() => handlePageChange(totalPages)}
                      disabled={currentPage === totalPages || isPaginating}
                      className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                      Last
                      <i className="fas fa-angle-double-right ml-1"></i>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right Panel: Selected Member Preview Detail */}
          <div className="org-panel org-side-panel">
            <div className="org-panel-header">
              <div className="org-panel-title">
                <i className="fas fa-id-card" style={{ fontSize: '15px' }} aria-hidden="true"></i> 
                Profile Detail
              </div>
            </div>
            
            <div className="org-panel-body" style={{ padding: '20px' }}>
              {!selectedMember ? (
                <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--color-gray-500)' }}>
                  <i className="fas fa-mouse-pointer" style={{ fontSize: '36px', display: 'block', marginBottom: '12px' }} aria-hidden="true"></i>
                  <div style={{ fontSize: '13px' }}>Select a member to view their profile, reporting structure, and actions</div>
                </div>
              ) : (
                <>
                  <div className="org-profile-hero">
                    <div className={`org-profile-av ${getAvatarClass(selectedMember.name)}`}>
                      {getInitials(selectedMember.name)}
                    </div>
                    <div className="org-profile-name">{selectedMember.name}</div>
                    <div className="org-profile-title capitalize">{selectedMember.role} Â· {selectedMember.designation || 'Staff'}</div>
                    <div className="org-profile-badges">
                      <span className={`org-member-role-badge ${
                        selectedMember.role === 'manager' 
                          ? 'org-role-manager' 
                          : selectedMember.role === 'agent' 
                            ? 'org-role-agent' 
                            : selectedMember.role === 'hr' 
                              ? 'org-role-hr' 
                              : 'org-role-other'
                      } capitalize`}>
                        {selectedMember.designation || selectedMember.role || 'Member'}
                      </span>
                      <span style={{ 
                        fontSize: '11px', 
                        padding: '2px 8px', 
                        borderRadius: '20px', 
                        background: selectedMember.status === 'active' ? 'var(--color-success-light)' : 'var(--color-error-light)', 
                        color: selectedMember.status === 'active' ? 'var(--color-success)' : 'var(--color-error)', 
                        fontWeight: 500 
                      }}>
                        {selectedMember.status}
                      </span>
                    </div>
                  </div>

                  <div>
                    <div className="org-detail-row">
                      <div className="org-detail-icon"><i className="fas fa-envelope" aria-hidden="true"></i></div>
                      <div>
                        <div className="org-detail-label">Email</div>
                        <div className="org-detail-value select-all">{selectedMember.email}</div>
                      </div>
                    </div>
                    <div className="org-detail-row">
                      <div className="org-detail-icon"><i className="fas fa-phone" aria-hidden="true"></i></div>
                      <div>
                        <div className="org-detail-label">Phone</div>
                        <div className="org-detail-value">{selectedMember.phone || '—'}</div>
                      </div>
                    </div>
                    <div className="org-detail-row">
                      <div className="org-detail-icon"><i className="fas fa-building" aria-hidden="true"></i></div>
                      <div>
                        <div className="org-detail-label">Department</div>
                        <div className="org-detail-value">{selectedMember.department || '—'}</div>
                      </div>
                    </div>
                    <div className="org-detail-row">
                      <div className="org-detail-icon"><i className="fas fa-calendar-alt" aria-hidden="true"></i></div>
                      <div>
                        <div className="org-detail-label">Joined</div>
                        <div className="org-detail-value">
                          {selectedMember.date_of_joining 
                            ? new Date(selectedMember.date_of_joining).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) 
                            : '—'}
                        </div>
                      </div>
                    </div>
                    
                    {/* Role Specific Detail: Direct Reports (Managers) */}
                    {selectedMember.role === 'manager' && (
                      <div className="org-detail-row">
                        <div className="org-detail-icon"><i className="fas fa-users" aria-hidden="true"></i></div>
                        <div>
                          <div className="org-detail-label">Direct Reports</div>
                          <div className="org-detail-value">
                            {allOrganizationAgents.filter(a => a.parent_id === selectedMember.id).length} agents
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Role Specific Detail: Leads Count (Agents) */}
                    {selectedMember.role === 'agent' && (
                      <div className="org-detail-row">
                        <div className="org-detail-icon"><i className="fas fa-chart-bar" aria-hidden="true"></i></div>
                        <div>
                          <div className="org-detail-label">Leads Count</div>
                          <div className="org-detail-value hover:underline cursor-pointer" onClick={() => navigate(`/leads/agent/${selectedMember.id}`)}>
                            {agentLeadCounts[selectedMember.id] || 0} leads (View Leads)
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Reporting Manager Chip */}
                    {(selectedMember.role === 'agent' || selectedMember.role === 'hr' || selectedMember.role === 'other') && selectedMember.parent_id && (() => {
                      const supervisor = managers.find(m => m.id === selectedMember.parent_id)
                      return supervisor ? (
                        <div>
                          <div className="org-detail-label" style={{ marginTop: '12px', marginBottom: '6px', fontSize: '11px', color: 'var(--color-gray-500)', textTransform: 'uppercase', letterSpacing: '.05em' }}>
                            Reporting To
                          </div>
                          <div className="org-reporter-chip cursor-pointer" onClick={() => setSelectedMember(supervisor)}>
                            <div className={`org-avatar-circle ${getAvatarClass(supervisor.name)}`} style={{ width: '28px', height: '28px', fontSize: '10px' }}>
                              {getInitials(supervisor.name)}
                            </div>
                            <div>
                              <div style={{ fontSize: '12px', fontWeight: 500, color: 'var(--color-text-primary)' }}>{supervisor.name}</div>
                              <div style={{ fontSize: '11px', color: 'var(--color-gray-500)' }}>{supervisor.email}</div>
                            </div>
                          </div>
                        </div>
                      ) : null
                    })()}
                  </div>

                  {/* Actions Drawer */}
                  <div className="org-side-actions">
                    <button className="org-sa-btn" onClick={() => navigate(`/organization/team/create?userId=${selectedMember.id}`)}>
                      <i className="fas fa-edit" aria-hidden="true"></i> Edit Profile & Overrides
                    </button>
                    {(selectedMember.role === 'manager' || selectedMember.role === 'agent') && (
                      <button
                        className="org-sa-btn"
                        onClick={() => {
                          if (selectedMember.role === 'manager') {
                            handleEditManager(selectedMember)
                          } else {
                            handleEditAgent(selectedMember)
                          }
                        }}
                      >
                        <i className="fas fa-pen" aria-hidden="true"></i> Quick Edit
                      </button>
                    )}
                    {selectedMember.role === 'manager' && (
                      <button
                        className="org-sa-btn"
                        onClick={() => {
                          setSelectedManagerForAgent(selectedMember)
                          setShowAddAgentModal(true)
                        }}
                      >
                        <i className="fas fa-user-plus" aria-hidden="true"></i> Quick Add Agent
                      </button>
                    )}
                    {selectedMember.role === 'manager' && (
                      <button className="org-sa-btn" onClick={() => navigate(`/organization/team/create?role=agent&managerId=${selectedMember.id}`)}>
                        <i className="fas fa-user-plus" aria-hidden="true"></i> Add Agent (Full Form)
                      </button>
                    )}
                    {selectedMember.role === 'agent' && profile?.role !== 'administrator' && (
                      <button className="org-sa-btn" onClick={() => handleAssignLead(selectedMember)}>
                        <i className="fas fa-tasks" aria-hidden="true"></i> Assign Lead
                      </button>
                    )}
                    {selectedMember.role === 'agent' && (profile?.role === 'organization' || hasPermissionSync('transfer_agents')) && (
                      <button className="org-sa-btn" onClick={() => {
                        setSelectedAgentForTransfer(selectedMember)
                        setSelectedManagerForTransfer(managers.find(m => m.id === selectedMember.parent_id) || null)
                        setShowTransferAgentsModal(true)
                      }}>
                        <i className="fas fa-exchange-alt" aria-hidden="true"></i> Transfer Agent
                      </button>
                    )}
                    {selectedMember.role === 'manager' && (profile?.role === 'organization' || hasPermissionSync('transfer_agents')) && (
                      <button className="org-sa-btn" onClick={() => {
                        setSelectedAgentForTransfer(null)
                        setSelectedManagerForTransfer(selectedMember)
                        setShowTransferAgentsModal(true)
                      }}>
                        <i className="fas fa-exchange-alt" aria-hidden="true"></i> Transfer Direct Agents
                      </button>
                    )}
                    <button 
                      className="org-sa-btn org-sa-btn-danger" 
                      onClick={() => {
                        if (selectedMember.role === 'agent') {
                          handleDeleteAgent(selectedMember)
                        } else {
                          handleDeleteManager(selectedMember)
                        }
                      }}
                    >
                      <i className="fas fa-trash" aria-hidden="true"></i> Remove Member
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>



        {/* Manager agents panel */}
        {showAgents && selectedManager && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-2xl rounded-lg bg-white shadow-xl border border-neutral-200 max-h-[80vh] flex flex-col">
              <div className="flex items-center justify-between border-b border-neutral-200 px-6 py-4">
                <div>
                  <h3 className="text-lg font-semibold text-neutral-900">
                    Agents under {selectedManager.name}
                  </h3>
                  <p className="text-sm text-neutral-500">{filteredAgents.length} agent(s)</p>
                </div>
                <button
                  type="button"
                  onClick={handleCloseAgents}
                  className="text-neutral-500 hover:text-neutral-800"
                  aria-label="Close agents panel"
                >
                  <i className="fas fa-times" aria-hidden="true"></i>
                </button>
              </div>
              <div className="overflow-y-auto divide-y divide-neutral-100 px-6 py-2">
                {filteredAgents.length === 0 ? (
                  <p className="py-8 text-center text-sm text-neutral-500">No agents assigned yet.</p>
                ) : (
                  filteredAgents.map((agent) => (
                    <div key={agent.id} className="flex items-center justify-between py-3 gap-3">
                      <div>
                        <div className="font-medium text-neutral-900">{agent.name}</div>
                        <div className="text-sm text-neutral-500">{agent.email}</div>
                      </div>
                      <button
                        type="button"
                        className="org-btn org-btn-sm"
                        onClick={() => handleEditAgent(agent)}
                      >
                        <i className="fas fa-edit" aria-hidden="true"></i>
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* Modals rendering */}
        {showAddManagerModal && (
          <AddManagerModal
            onClose={() => setShowAddManagerModal(false)}
            onCreateManager={handleCreateManager}
          />
        )}

        {showAddAgentModal && selectedManagerForAgent && (
          <AddAgentModal
            manager={selectedManagerForAgent}
            onClose={() => {
              setShowAddAgentModal(false)
              setSelectedManagerForAgent(null)
            }}
            onCreateAgent={handleCreateAgent}
          />
        )}

        {showEditManagerModal && selectedManagerForEdit && (
          <EditManagerModal
            manager={selectedManagerForEdit}
            onClose={() => {
              setShowEditManagerModal(false)
              setSelectedManagerForEdit(null)
            }}
            onUpdate={handleUpdateManager}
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

        {showLeadAssignmentModal && selectedAgent && (
          <LeadAssignmentModal
            user={selectedAgent}
            leads={leads}
            onClose={() => {
              setShowLeadAssignmentModal(false)
              setSelectedAgent(null)
              setLeads([])
            }}
            onAssignLead={handleAssignLeadToAgent}
          />
        )}

        {showReassignManagerModal && managerToDelete && (
          <ReassignManagerAgentsModal
            manager={managerToDelete}
            agents={agentsToReassign}
            managers={managers.filter(m => m.id !== managerToDelete.id)}
            selectedManager={selectedManagerForReassign}
            onSelectManager={setSelectedManagerForReassign}
            onClose={() => {
              setShowReassignManagerModal(false)
              setManagerToDelete(null)
              setAgentsToReassign([])
              setSelectedManagerForReassign('')
            }}
            onReassign={handleReassignAgents}
          />
        )}

        {(() => {
          const potentialParents = [
            ...(organization ? [organization] : []),
            ...managers,
            ...allOrganizationAgents,
            ...hrs,
            ...others
          ].filter(m => m.system_role !== 'administrator' && m.role !== 'administrator')

          return (
            <>
              {showTransferAgentsModal && selectedAgentForTransfer && (
                <TransferAgentsModal
                  show={showTransferAgentsModal}
                  onClose={() => {
                    setShowTransferAgentsModal(false)
                    setSelectedAgentForTransfer(null)
                  }}
                  manager={
                    [...managers, ...allOrganizationAgents, ...hrs, ...others, ...(organization ? [organization] : [])].find(
                      m => m.id === selectedAgentForTransfer.parent_id
                    ) || null
                  }
                  agents={[selectedAgentForTransfer]}
                  allManagers={potentialParents}
                  onTransferAgents={handleTransferAgents}
                />
              )}

              {showTransferAgentsModal && selectedManagerForTransfer && (
                <TransferAgentsModal
                  show={showTransferAgentsModal}
                  onClose={() => {
                    setShowTransferAgentsModal(false)
                    setSelectedManagerForTransfer(null)
                  }}
                  manager={selectedManagerForTransfer}
                  agents={
                    [...managers, ...allOrganizationAgents, ...hrs, ...others].filter(
                      m => m.parent_id === selectedManagerForTransfer?.id
                    )
                  }
                  allManagers={potentialParents}
                  onTransferAgents={handleTransferAgents}
                />
              )}
            </>
          )
        })()}

        {showReassignAgentLeadsModal && agentToDelete && (
          <ReassignAgentLeadsModal
            agent={agentToDelete}
            leads={agentLeadsToReassign}
            managers={managers}
            selectedManager={selectedManagerForLeadReassign}
            onSelectManager={setSelectedManagerForLeadReassign}
            assignmentMethod={assignmentMethod}
            onSelectAssignmentMethod={setAssignmentMethod}
            assignmentType={assignmentType}
            onSelectAssignmentType={setAssignmentType}
            selectedAgents={selectedAgentsForReassign}
            onSelectAgents={setSelectedAgentsForReassign}
            availableAgents={availableAgentsForReassign}
            onClose={() => {
              setShowReassignAgentLeadsModal(false)
              setAgentToDelete(null)
              setAgentLeadsToReassign([])
              setSelectedManagerForLeadReassign('')
              setAssignmentMethod('round_robin')
              setAssignmentType('all')
              setSelectedAgentsForReassign([])
              setAvailableAgentsForReassign([])
            }}
            onReassign={handleReassignAgentLeads}
          />
        )}
      </div>
      <TaskWidget user={profile ?? null} />
        </div> {/* end w-full flex flex-col p-6 */}
      </div> 
  )
}


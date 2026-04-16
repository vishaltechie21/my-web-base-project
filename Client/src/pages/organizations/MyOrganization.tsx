import React, { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useProfile } from '../../hooks/useProfile'
import Swal from 'sweetalert2'
import { AI_AGENT_TYPE, getAgentType, mapToCrmUserProfile, type CrmUserProfile } from '../../types/user'
import type { Database } from '../../../supabase/types/database.types'
import { sendLeadAssignmentNotifications, sendUserCreationNotification } from '../../utils/notifications'
import { UserService } from '../../services/userService'
import { hasPermission } from '../../utils/permissions'
import { usePermissions } from '../../components/layout/permissions-context'
import { useFilterClearGuard, useUnsavedChangesPrompt } from '../../hooks/useUnsavedChangesPrompt'
import PasswordInput from '../../components/PasswordInput'
import { sanitizeAlphabeticInput, validateNameInput, validateInputLength, validatePasswordLength, validateEmailFormat, sanitizeEmailInput, MAX_NAME_LENGTH, MAX_EMAIL_LENGTH, MIN_PASSWORD_LENGTH, MAX_PASSWORD_LENGTH } from '../../utils/inputSanitizers'
import OrganizationPasswordReset from '../../components/organizations/OrganizationPasswordReset'
import ZohoStyleFilterPanel from '../../components/filters/FilterSlidebar'
import type { ZohoFilterData } from '../../components/filters/FilterSlidebar'
import TransferAgentsModal from '../../components/TransferAgentsModal'
import { StatCard } from '../../components/Statcard'
import TaskWidget from '../../components/TaskWidget'

type Lead = Database['public']['Tables']['leads']['Row']

const MAX_PROFILE_IMAGE_BYTES = 250 * 1024 // 250KB
const PROFILE_IMAGE_LIMIT_ERROR = 'Profile image must be 250KB or smaller.'

const readFileAsDataUrl = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result)
      } else {
        reject(new Error('Invalid file result'))
      }
    }
    reader.onerror = () => reject(reader.error ?? new Error('Unable to read file'))
    reader.readAsDataURL(file)
  })
}


export default function MyOrganization() {
  const navigate = useNavigate()
  const { data: profile } = useProfile()
  const { hasPermission: hasPermissionSync } = usePermissions()

  const [organization, setOrganization] = useState<CrmUserProfile | null>(null)
  const [managers, setManagers] = useState<CrmUserProfile[]>([])
  const [agents, setAgents] = useState<CrmUserProfile[]>([])
  const [allOrganizationAgents, setAllOrganizationAgents] = useState<CrmUserProfile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedManager, setSelectedManager] = useState<CrmUserProfile | null>(null)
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
  const [totalLeads, setTotalLeads] = useState<number>(0)

  const [selectedAgentForTransfer, setSelectedAgentForTransfer] = useState<CrmUserProfile | null>(null)
  const [showViewDetailsModal, setShowViewDetailsModal] = useState(false)

  const [searchTerm, setSearchTerm] = useState('');
  const [showZohoFilters, setShowZohoFilters] = useState(false)
  const [activeZohoFiltersCount, setActiveZohoFiltersCount] = useState(0)
  const [zohoFilters, setZohoFilters] = useState<ZohoFilterData>({ fieldFilters: [] })
  const hasActiveFilters = Boolean(searchTerm.trim()) || activeZohoFiltersCount > 0

  const handleApplyZohoFilters = (filters: ZohoFilterData) => {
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
          const parentId = String(item.parent_id || '')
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
    beforeUnload: hasModalOpen
  })

  useFilterClearGuard({
    active: !hasModalOpen && hasActiveFilters,
    onClear: handleClearAllFilters,
    beforeUnload: false
  })

  const fetchOrganizationDetails = useCallback(async () => {
    if (!profile) return

    try {
      setLoading(true)
      setError(null)

      // Set the current user as the organization
      setOrganization(profile)

      // Fetch managers under this organization
      const { data: managerData, error: managerError } = await supabase
        .from('users')
        .select('*')
        .eq('organization_id', profile.id)
        .eq('role', 'manager')

      if (managerError) throw managerError
      setManagers((managerData || [])
        .map(mapToCrmUserProfile)
        .filter((m): m is CrmUserProfile => m !== null))

      // Fetch all agents for this organization
      const managerIds = (managerData || []).map(m => m.id)
      if (managerIds.length > 0) {
        const { data: agentData, error: agentError } = await supabase
          .from('users')
          .select('*')
          .in('parent_id', managerIds)
          .eq('role', 'agent')

        if (agentError) throw agentError
        // Don't set agents here - agents should only be set when viewing a specific manager
        setAllOrganizationAgents((agentData || [])
          .map(mapToCrmUserProfile)
          .filter((a): a is CrmUserProfile => a !== null))
      } else {
        setAgents([])
        setAllOrganizationAgents([])
      }

      // Fetch total leads for this organization
      const { count: leadCount, error: leadError } = await supabase
        .from('leads')
        .select('*', { count: 'exact', head: true })
        .eq('organization_id', profile.id)

      if (leadError) throw leadError
      setTotalLeads(leadCount || 0)

    } catch (err) {
      console.error('Error fetching organization details:', err)
      setError(err instanceof Error ? err.message : 'Failed to fetch organization details')
    } finally {
      setLoading(false)
    }
  }, [profile])

  useEffect(() => {
    if (profile?.role === 'organization') {
      fetchOrganizationDetails()
    }
  }, [profile, fetchOrganizationDetails])

  const filteredManagers = managers.filter(manager => {
    const term = searchTerm.toLowerCase()
    const name = manager.name || ''
    const email = manager.email || ''
    const phone = manager.phone || ''

    const matchesSearch =
      name.toLowerCase().includes(term) ||
      email.toLowerCase().includes(term) ||
      phone.toLowerCase().includes(term)

    // Apply field filters
    const matchesFilters = checkFilterMatch(manager, zohoFilters)

    return matchesSearch && matchesFilters
  });

  const filteredAgents = agents.filter(agent => {
    const term = searchTerm.toLowerCase()
    const name = agent.name || ''
    const email = agent.email || ''
    const phone = agent.phone || ''

    const matchesSearch =
      name.toLowerCase().includes(term) ||
      email.toLowerCase().includes(term) ||
      phone.toLowerCase().includes(term)

    // Apply field filters
    const matchesFilters = checkFilterMatch(agent, zohoFilters)

    return matchesSearch && matchesFilters
  });

  const handleViewAgents = async (manager: CrmUserProfile) => {
    setSelectedManager(manager)
    setShowAgents(true)

    try {
      // Fetch agents for this specific manager
      const { data: agentData, error: agentError } = await supabase
        .from('users')
        .select('*')
        .eq('parent_id', manager.id)
        .eq('role', 'agent')

      if (agentError) throw agentError
      const mappedAgents = (agentData || [])
        .map(mapToCrmUserProfile)
        .filter((a): a is CrmUserProfile => a !== null)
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
        .eq('role', 'manager')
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
        .eq('role', 'agent')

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

      // Fetch available leads scoped to this organization
      const { data: leadsData, error: leadsError } = await supabase
        .from('leads')
        .select('*')
        .is('assigned_to', null) // Only unassigned leads
        .eq('organization_id', organization.id)
        .limit(20)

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
        [selectedAgent.id]: (prev?.[selectedAgent.id] || 0) + 1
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
        const leadName = leadToAssign?.full_name ||
          leadToAssign?.first_name ||
          leadToAssign?.last_name ||
          updatedLead.full_name ||
          `${updatedLead.first_name || ''} ${updatedLead.last_name || ''}`.trim() ||
          'Unknown Lead'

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
  const handleCreateAgent = async (agentData: { name: string; email: string; password: string; phone?: string; profileImage?: string | null; can_call?: boolean; callerdesk_member_id?: string | null; callerdesk_extension?: string | null; agent_type?: 'human' | 'ai' }) => {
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
      const trimmedMemberId = agentData.callerdesk_member_id?.trim() || null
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
            console.error('❌ Notification failed but agent creation succeeded:', notificationError)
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
        setAgentsToReassign((agentsData || []).map(mapToCrmUserProfile).filter((a): a is CrmUserProfile => a !== null))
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
            const managerRecord =
              selectedManager?.id === agent.parent_id
                ? selectedManager
                : managers.find(manager => manager.id === agent.parent_id)

            if (managerRecord) {
              setSelectedManagerForAgent(managerRecord)
              setShowAddAgentModal(true)
            }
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
      }

      // Refresh the complete organization agents list
      await fetchOrganizationDetails()

      // Clear agent lead counts for the deleted agent
      setAgentLeadCounts(prev => {
        const newCounts = { ...prev };
        delete newCounts[agent.id];
        return newCounts;
      });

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
          .eq('role', 'agent')
          .eq('status', 'active')

        if (error) throw error
        const filteredAgents = (agentsData || [])
          .map(mapToCrmUserProfile)
          .filter((agent): agent is CrmUserProfile => agent !== null && agent.id !== agentToDelete?.id)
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

  const handleUpdateManager = async (managerData: { name: string; email: string; status: 'active' | 'inactive' | 'suspended' }) => {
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

  const handleUpdateAgent = async (agentData: { name: string; email: string; status: 'active' | 'inactive' | 'suspended'; phone?: string; is_available_for_calls?: boolean; preferences?: Record<string, unknown>; callerdesk_member_id?: string | number | null; callerdesk_extension?: string | null }) => {
    if (!selectedAgentForEdit) return

    try {
      const updateData: Partial<{
        name: string
        email: string
        status: 'active' | 'inactive' | 'suspended'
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
        .update(updateData as Database['public']['Tables']['users']['Update'])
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
          <div className="mb-8">
            <div className="bg-neutral-200 rounded-lg p-6 h-24"></div>
          </div>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 mb-8">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="bg-background-secondary rounded-lg shadow-lg border">
                <div className="bg-neutral-200 p-6 h-32"></div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="bg-background-secondary rounded-lg shadow-lg border p-6">
                <div className="flex items-center mb-4">
                  <div className="w-12 h-12 bg-neutral-200 rounded-full"></div>
                  <div className="ml-4">
                    <div className="h-4 bg-neutral-200 rounded w-24 mb-2"></div>
                    <div className="h-3 bg-neutral-200 rounded w-32"></div>
                  </div>
                </div>
                <div className="h-16 bg-neutral-200 rounded mb-4"></div>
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

  return (
    <div className="flex w-full min-h-0 overflow-x-hidden">
      
      {showZohoFilters && (
        <div

          className="w-80 flex-shrink-0 overflow-hidden border-r border-neutral-200 shadow-lg rounded-lg mr-5 transition-all duration-300 relative"

        >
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

      
      <div className="flex-1 min-w-0">
        <div className="mx-auto w-full max-w-full px-6">
          
          {/* Page Header */}
          <div className="mb-8">
            <div className="flex items-center mb-2">
              <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                <i className="fas fa-crown text-white text-xl"></i>
              </div>
              <div className="flex-1">
                <h1 className="text-4xl font-bold text-neutral-800 mb-1">My Organization</h1>
                <p className="text-neutral-600 text-lg">Manage organization and administrative privileges</p>
              </div>
            </div>
          </div>

          {/* Main Organization Card */}
          <div className="bg-background-secondary p-8 md:p-10 rounded-2xl shadow-xl border border-neutral-100 mb-10 overflow-hidden relative">
            <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-8 mb-10">
              {/* Organization Profile */}
              <div className="flex flex-col md:flex-row items-center md:items-start text-center md:text-left">
                <div className="relative mb-6 md:mb-0 md:mr-8 group">
                  <div className="w-32 h-32 bg-primary-100 rounded-2xl flex items-center justify-center shadow-md overflow-hidden border-4 border-white">
                    {organization.profile_image ? (
                      <img src={organization.profile_image} alt={organization.name} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-primary to-primary-dark flex items-center justify-center text-white text-4xl font-bold">
                        {organization.name.substring(0, 2).toUpperCase()}
                      </div>
                    )}
                  </div>
                  <button
                    onClick={() => { if (organization) handleEditManager(organization) }}
                    className="absolute -bottom-2 -right-2 w-10 h-10 bg-white shadow-lg rounded-xl flex items-center justify-center text-primary hover:bg-primary hover:text-white transition-all border border-neutral-100"
                    title="Change Profile Image"
                  >
                    <i className="fas fa-camera"></i>
                  </button>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-center md:justify-start gap-3 mb-2">
                    <h2 className="text-4xl font-extrabold text-neutral-800 tracking-tight truncate">{organization.name}</h2>
                    <span className="px-2.5 py-1 bg-success-light text-success text-[10px] font-black uppercase tracking-widest rounded-lg border border-success/20">Verified</span>
                  </div>
                  <p className="text-neutral-500 font-medium text-lg mb-4 flex items-center justify-center md:justify-start gap-2">
                    <i className="fas fa-envelope text-primary-light"></i>
                    {organization.email}
                  </p>
                  <div className="flex flex-wrap justify-center md:justify-start gap-3">
                    <div className="px-4 py-2 bg-neutral-50 rounded-xl border border-neutral-100 flex items-center gap-2">
                      <i className="fas fa-calendar-alt text-neutral-400"></i>
                      <span className="text-neutral-600 text-sm font-bold">Joined April 2024</span>
                    </div>
                    <div className="px-4 py-2 bg-neutral-50 rounded-xl border border-neutral-100 flex items-center gap-2">
                      <i className="fas fa-id-badge text-neutral-400"></i>
                      <span className="text-neutral-600 text-sm font-bold">ID: {organization.id.substring(0, 8).toUpperCase()}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Stats Cards Integration */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full xl:w-auto">
                <div className="w-full xl:w-48">
                  <StatCard
                    title="Managers"
                    value={managers.length.toString()}
                    icon="fas fa-user-tie"
                    onClick={() => {
                      setShowAgents(false)
                      setSelectedManager(null)
                      setAgents([])
                    }}
                    variant='success'
                  />
                </div>
                <div className="w-full xl:w-48">
                  <StatCard
                    title="Total Agents"
                    value={totalAgents.toString()}
                    icon="fas fa-users"
                    onClick={async () => {
                      setSelectedManager(null)
                      setShowAgents(true)
                      setAgents(allOrganizationAgents)
                      await fetchAgentLeadCounts(allOrganizationAgents)
                    }}
                    variant='info'
                  />
                </div>
              </div>
            </div>

            {/* Permissions & Features Sections */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-10 border-t border-neutral-50 pt-10">
              {/* Permissions Section */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold text-neutral-800 flex items-center gap-2 uppercase tracking-wide">
                    <i className="fas fa-shield-halved text-primary"></i>
                    Core Permissions
                  </h3>
                  <span className="px-2 py-0.5 bg-neutral-100 text-neutral-500 text-[10px] font-black uppercase tracking-widest rounded">18 Active</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {["add_managers", "add_agents", "delete_managers", "delete_agents", "view_reports", "manage_billing"].map((perm) => (
                    <div key={perm} className="px-3 py-2 bg-neutral-50 text-neutral-600 rounded-lg text-xs font-bold border border-neutral-200 hover:bg-white hover:border-primary/30 transition-all cursor-default flex items-center gap-2 shadow-sm">
                      <i className="fas fa-check-circle text-success text-[10px]"></i>
                      {perm.replace('_', ' ')}
                    </div>
                  ))}
                </div>
              </div>

              {/* Features Section */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold text-neutral-800 flex items-center gap-2 uppercase tracking-wide">
                    <i className="fas fa-rocket text-success"></i>
                    Enabled Modules
                  </h3>
                  <span className="px-2 py-0.5 bg-success-light text-success text-[10px] font-black uppercase tracking-widest rounded">All Modules</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {["leads", "deals", "calling", "tasks", "analytics", "inventory"].map((feature) => (
                    <div key={feature} className="px-3 py-2 bg-success-light/30 text-success rounded-lg text-xs font-bold border border-success/10 hover:bg-white hover:border-success/30 transition-all cursor-default flex items-center gap-2 shadow-sm">
                      <i className="fas fa-toggle-on text-success text-[10px]"></i>
                      {feature}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Quick Action Buttons Row */}
            <div className="bg-neutral-50/50 -mx-8 -mb-8 p-6 border-t border-neutral-100 flex flex-wrap items-center justify-center gap-4">
              <button
                onClick={() => { if (organization) handleEditManager(organization) }}
                className="flex items-center gap-2 px-6 py-3 bg-white text-primary border border-primary/20 rounded-xl font-black text-xs uppercase tracking-widest hover:bg-primary hover:text-white transition-all shadow-sm shadow-primary/5 active:scale-95"
              >
                <i className="fas fa-edit"></i> Edit Profile
              </button>
              <button
                onClick={() => setShowViewDetailsModal(true)}
                className="flex items-center gap-2 px-6 py-3 bg-white text-primary border border-primary/20 rounded-xl font-black text-xs uppercase tracking-widest hover:bg-primary hover:text-white transition-all shadow-sm shadow-primary/5 active:scale-95"
              >
                <i className="fas fa-info-circle"></i> Organization Details
              </button>
              <button
                onClick={() => navigate('/inventory')}
                className="flex items-center gap-2 px-6 py-3 bg-white text-success border border-success/20 rounded-xl font-black text-xs uppercase tracking-widest hover:bg-success hover:text-white transition-all shadow-sm shadow-success/5 active:scale-95"
              >
                <i className="fas fa-boxes-stacked"></i> Inventory
              </button>
              <button
                onClick={() => navigate('/lead-management/lead-statuses')}
                className="flex items-center gap-2 px-6 py-3 bg-white text-info border border-info/20 rounded-xl font-black text-xs uppercase tracking-widest hover:bg-info hover:text-white transition-all shadow-sm shadow-info/5 active:scale-95"
              >
                <i className="fas fa-chart-simple"></i> Lead Status
              </button>
            </div>
          </div>

          {/* List Controls Row */}
          <div className="flex flex-col md:flex-row items-center justify-between gap-6 mb-8 bg-neutral-50/50 p-4 rounded-2xl border border-neutral-100">
            <h2 className="text-2xl font-bold text-neutral-800 flex items-center gap-3">
              <i className={`fas ${!showAgents ? 'fa-user-tie' : 'fa-users'} text-neutral-400`}></i>
              {!showAgents
                ? `Managers (${managers.length})`
                : selectedManager
                  ? `Agents under ${selectedManager?.name} (${agents.length})`
                  : `All Agents (${agents.length})`}
            </h2>

            <div className="flex items-center gap-3 w-full md:w-auto">
              <div className="relative flex-1 md:w-80">
                <i className="fas fa-search absolute left-4 top-1/2 transform -translate-y-1/2 text-neutral-400"></i>
                <input
                  type="text"
                  placeholder={!showAgents ? 'Search managers...' : 'Search agents...'}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-12 pr-4 py-3 border border-neutral-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary shadow-sm bg-white"
                />
              </div>
              <button
                data-filter-toggle="true"
                onClick={() => setShowZohoFilters(!showZohoFilters)}
                className={`flex items-center gap-2 px-5 py-3 rounded-xl font-bold transition-all shadow-sm ${showZohoFilters ? 'bg-primary text-white' : 'bg-white text-primary border-2 border-primary hover:bg-primary-50'}`}
              >
                <i className={`fas ${activeZohoFiltersCount > 0 ? 'fa-filter-circle-check' : 'fa-filter'}`}></i>
                Filters {activeZohoFiltersCount > 0 && `(${activeZohoFiltersCount})`}
              </button>
              <button
                onClick={() => !showAgents ? setShowAddManagerModal(true) : (selectedManager && (setSelectedManagerForAgent(selectedManager), setShowAddAgentModal(true)))}
                disabled={profile?.role !== 'administrator' && (!showAgents ? !hasPermissionSync('add_managers') : !hasPermissionSync('add_agents'))}
                className="flex items-center gap-2 px-6 py-3 bg-success text-white rounded-xl font-bold hover:bg-success-dark transition-all shadow-lg hover:shadow-success/20 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
              >
                <i className="fas fa-plus"></i>
                Add {!showAgents ? 'Manager' : 'Agent'}
              </button>
            </div>
          </div>

          {!showAgents && (
            <div className="mb-8">
              {managers.length === 0 ? (
                <div className="text-center py-16 bg-white rounded-2xl shadow-lg border border-neutral-100">
                  <div className="w-20 h-20 bg-neutral-50 rounded-full flex items-center justify-center mx-auto mb-4">
                    <i className="fas fa-users text-neutral-300 text-4xl"></i>
                  </div>
                  <p className="text-neutral-500 font-medium">No managers found at this time</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredManagers.map((manager) => (
                    <div key={manager.id} className="bg-white rounded-lg shadow-lg border hover:shadow-xl transition-shadow duration-200">
                      <div className="p-6">
                        
                        <div className="flex items-start justify-between gap-3 mb-4">
                          <div className="flex items-center space-x-3 min-w-0 flex-1">
                            <div className="w-12 h-12 bg-primary-100 rounded-full flex items-center justify-center flex-shrink-0">
                              {manager.profile_image ? <img src={manager.profile_image} alt={manager.name} className="w-12 h-12 rounded-full" /> : <i className="fas fa-user-tie text-primary text-lg"></i>}
                            </div>
                            <div className="flex-1 min-w-0">
                              <h3 className="font-semibold text-neutral-800 truncate" title={manager.name}>{manager.name}</h3>
                              <p className="text-sm text-neutral-500 truncate" title={manager.email}>{manager.email}</p>
                            </div>
                          </div>
                          <span className={`flex-shrink-0 self-start px-2 py-1 text-xs font-medium rounded-full ${manager.status === 'active'
                            ? 'bg-success-light text-success'
                            : 'bg-error-light text-error'
                            }`}>
                            {manager.status}
                          </span>
                        </div>

                        
                        <div className="mb-4">
                          <div
                            className="text-center p-3 bg-neutral-100 rounded-lg cursor-pointer hover:bg-neutral-200 transition-colors"
                            onClick={() => handleViewAgents(manager)}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault()
                                handleViewAgents(manager)
                              }
                            }}
                          >
                            <div className="text-lg font-bold text-neutral-800">
                              {allOrganizationAgents.filter(agent => agent.parent_id === manager.id).length}
                            </div>
                            <div className="text-sm text-neutral-500">Agents</div>
                          </div>
                        </div>

                        
                        <div className="flex flex-wrap gap-2">
                          <button
                            onClick={() => handleViewAgents(manager)}
                            className="flex-1 px-3 py-2 text-xs font-medium text-primary bg-primary-100 rounded-md hover:bg-primary-200 transition-colors cursor-pointer"
                          >
                            <i className="fas fa-eye mr-1"></i>
                            View Agents
                          </button>
                          <button
                            onClick={() => {
                              setSelectedManagerForAgent(manager)
                              setShowAddAgentModal(true)
                            }}
                            disabled={profile?.role !== 'administrator' && !hasPermissionSync('add_agents')}
                            className={`flex-1 px-3 py-2 text-xs font-medium rounded-md transition-colors ${profile?.role === 'administrator' || hasPermissionSync('add_agents')
                              ? 'text-success bg-success-light hover:bg-success-light/80 cursor-pointer'
                              : 'bg-neutral-200 text-neutral-400 cursor-not-allowed opacity-60'
                              }`}
                          >
                            <i className="fas fa-plus mr-1"></i>
                            Add Agent
                          </button>
                          <button
                            onClick={() => handleEditManager(manager)}
                            className="flex-1 px-3 py-2 text-xs font-medium text-primary bg-primary-100 rounded-md hover:bg-primary-200 transition-colors cursor-pointer"
                          >
                            <i className="fas fa-edit mr-1"></i>
                            Edit
                          </button>
                          {(profile?.role === 'organization' || hasPermissionSync('transfer_agents')) && (
                            <button
                              onClick={() => {
                                setSelectedManagerForTransfer(manager)
                                setShowTransferAgentsModal(true)
                              }}
                              className="flex-1 px-3 py-2 text-xs font-medium text-info bg-info-light rounded-md hover:bg-info-light/80 transition-colors cursor-pointer"
                            >
                              <i className="fas fa-exchange-alt mr-1"></i>
                              Transfer Agents
                            </button>
                          )}
                          {hasPermissionSync('delete_managers') && (
                            <button
                              onClick={() => handleDeleteManager(manager)}
                              className="px-3 py-2 text-error hover:bg-error-light rounded-md transition-colors cursor-pointer"
                            >
                              <i className="fas fa-trash"></i>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          
          {showAgents && (
            <div className="mb-8">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center space-x-4">
                  <button
                    onClick={handleCloseAgents}
                    className="p-2 text-neutral-400 hover:text-neutral-600 transition-colors cursor-pointer"
                  >
                    <i className="fas fa-arrow-left text-lg"></i>
                  </button>
                  <div>
                    <h2 className="text-lg font-semibold text-neutral-800">
                      {selectedManager
                        ? `Agents under ${selectedManager?.name} (${agents.length})`
                        : `All Agents (${agents.length})`
                      }
                    </h2>
                    {selectedManager && (
                      <p className="text-sm text-neutral-500">{selectedManager?.email}</p>
                    )}
                  </div>
                </div>
              </div>

              {agents.length === 0 ? (
                <div className="text-center py-12 bg-white rounded-lg shadow-lg border">
                  <i className="fas fa-user text-neutral-300 text-4xl mb-4"></i>
                  <p className="text-neutral-500">No agents found</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredAgents.map((agent) => (
                    (() => {
                      const resolvedAgentType = getAgentType(agent)
                      const isAIAgent = resolvedAgentType === AI_AGENT_TYPE
                      return (
                        <div
                          key={agent.id}
                          className={`relative overflow-hidden bg-white rounded-lg shadow-lg border hover:shadow-xl transition-shadow duration-200 cursor-pointer group ${isAIAgent ? 'border-primary/40 ring-2 ring-primary/10 bg-gradient-to-br from-primary/5 via-white to-info/5' : ''}`}
                          onClick={() => navigate(`/leads/agent/${agent.id}`)}
                        >
                          {isAIAgent && (
                            <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-primary via-info to-primary"></div>
                          )}
                          <div className="p-6">
                            {/* Header */}
                            <div className="flex items-start justify-between gap-3 mb-4">
                              <div className="flex items-center space-x-3 min-w-0">
                                <div className={`w-12 h-12 rounded-full flex items-center justify-center ${isAIAgent ? 'bg-gradient-to-br from-primary to-info text-white shadow-lg shadow-primary/20' : 'bg-success-light'}`}>
                                  {agent.profile_image ? <img src={agent.profile_image} alt={agent.name} className="w-12 h-12 rounded-full" /> : <i className={`fas ${isAIAgent ? 'fa-robot text-white' : 'fa-user text-success'} text-lg`}></i>}
                                </div>
                                <div className="min-w-0">
                                  <h3 className="font-semibold text-neutral-800 truncate" title={agent.name}>{agent.name}</h3>
                                  <p className="text-sm text-neutral-500 truncate" title={agent.email}>{agent.email}</p>
                                  <div className="mt-1">
                                    <span className={`inline-flex items-center px-2 py-1 rounded-full text-[11px] font-semibold ${isAIAgent
                                      ? 'bg-primary text-white shadow-sm'
                                      : 'bg-neutral-100 text-neutral-600'
                                      }`}>
                                      <i className={`fas ${isAIAgent ? 'fa-robot' : 'fa-user'} mr-1`}></i>
                                      {isAIAgent ? 'AI Agent' : 'Human Agent'}
                                    </span>
                                  </div>
                                  {agent.parent_id && (() => {
                                    const manager = managers.find(m => m.id === agent.parent_id);
                                    return manager ? (
                                      <p className="text-xs text-neutral-400 truncate" title={`Manager: ${manager.email}`}>
                                        <i className="fas fa-user-tie mr-1"></i>
                                        {manager.email}
                                      </p>
                                    ) : null;
                                  })()}
                                  {agent.department && (
                                    <p className="text-xs text-neutral-400 truncate" title={`Department: ${agent.department}`}>
                                      <i className="fas fa-building mr-1"></i>
                                      {agent.department}
                                    </p>
                                  )}
                                </div>

                              </div>
                              <span className={`flex-shrink-0 self-start px-2 py-1 text-xs font-medium rounded-full ${agent.status === 'active'
                                ? 'bg-success-light text-success'
                                : 'bg-error-light text-error'
                                }`}>
                                {agent.status}
                              </span>
                            </div>

                            {/* Stats */}
                            <div className="mb-4">
                              <div className={`text-center p-3 rounded-lg ${isAIAgent ? 'bg-primary/5 border border-primary/10' : 'bg-neutral-100'}`}>
                                <div className="text-lg font-bold text-neutral-800">{agentLeadCounts[agent.id] || 0}</div>
                                <div className="text-sm text-neutral-500">Leads</div>
                              </div>
                            </div>

                            {/* Click hint */}
                            <div className="mb-4 text-center">
                              <div className={`inline-flex items-center text-sm transition-colors duration-200 ${isAIAgent ? 'text-primary-dark' : 'text-primary group-hover:text-primary-dark'}`}>
                                <i className={`fas ${isAIAgent ? 'fa-sparkles' : 'fa-eye'} mr-2`}></i>
                                <span className="font-medium">Click to view leads</span>
                                <i className="fas fa-arrow-right ml-2"></i>
                              </div>
                            </div>

                            {/* Actions */}
                            <div className="flex flex-wrap gap-2">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleEditAgent(agent)
                                }}
                                className="flex-1 px-3 py-2 text-xs font-medium text-primary bg-primary-100 rounded-md hover:bg-primary-200 transition-colors cursor-pointer"
                              >
                                <i className="fas fa-edit mr-1"></i>
                                Edit
                              </button>
                              {/* Hide Assign Lead button for administrators */}
                              {profile?.role !== 'administrator' && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    handleAssignLead(agent)
                                  }}
                                  className="flex-1 px-3 py-2 text-xs font-medium text-warning bg-warning-light rounded-md hover:bg-warning-light/80 transition-colors cursor-pointer"
                                >
                                  <i className="fas fa-tasks mr-1"></i>
                                  Assign Lead
                                </button>
                              )}

                              {(profile?.role === 'organization' || hasPermissionSync('transfer_agents')) && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    const parentManager = managers.find(m => m.id === agent.parent_id) || null
                                    setSelectedAgentForTransfer(agent)
                                    setSelectedManagerForTransfer(parentManager)

                                    setShowTransferAgentsModal(true)
                                  }}
                                  className="flex-1 px-3 py-2 text-xs font-medium text-info bg-info-light rounded-md hover:bg-info-light/80 transition-colors cursor-pointer"
                                >
                                  <i className="fas fa-exchange-alt mr-1"></i>
                                  Transfer
                                </button>
                              )}

                              {hasPermissionSync('delete_agents') && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    handleDeleteAgent(agent)
                                  }}
                                  className="px-3 py-2 text-error hover:bg-error-light rounded-md transition-colors cursor-pointer"
                                >
                                  <i className="fas fa-trash"></i>
                                </button>
                              )}

                            </div>
                          </div>
                        </div>
                      )
                    })()
                  ))}
                </div>
              )}
            </div>
          )}

          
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

          {showTransferAgentsModal && selectedAgentForTransfer && (
            <TransferAgentsModal
              show={showTransferAgentsModal}
              onClose={() => {
                setShowTransferAgentsModal(false)
                setSelectedAgentForTransfer(null)
              }}
              manager={
                managers.find(m => m.id === selectedAgentForTransfer.parent_id) || null
              }
              agents={[selectedAgentForTransfer]} // 👈 single agent as array
              allManagers={managers}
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
                selectedAgentForTransfer
                  ? [selectedAgentForTransfer]
                  : allOrganizationAgents.filter(a => a.parent_id === selectedManagerForTransfer?.id)
              }
              allManagers={managers}
              onTransferAgents={handleTransferAgents}
            />
          )}

          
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

          {showViewDetailsModal && organization && (
            <ViewOrganizationDetailsModal
              organization={organization}
              onClose={() => setShowViewDetailsModal(false)}
            />
          )}
        </div>
      </div>
      <TaskWidget user={profile ?? null} />
    </div>
  )
}

// Edit Manager Modal Component
function EditManagerModal({
  manager,
  onClose,
  onUpdate
}: {
  manager: CrmUserProfile
  onClose: () => void
  onUpdate: (data: { name: string; email: string; status: 'active' | 'inactive' | 'suspended'; phone?: string }) => void
}) {
  const [formData, setFormData] = useState({
    name: manager.name,
    email: manager.email,
    status: manager.status,
    phone: manager.phone || ''
  })
  const [loading, setLoading] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const hasChanges =
    formData.name.trim() !== (manager.name || '').trim() ||
    formData.email.trim() !== (manager.email || '').trim() ||
    formData.status !== manager.status ||
    (formData.phone?.trim() || '') !== (manager.phone?.trim() || '')

  const handleClose = async () => {
    if (loading) {
      await Swal.fire({
        title: 'Please wait',
        text: 'We are still saving manager details. This will only take a moment.',
        icon: 'info',
        confirmButtonText: 'OK'
      })
      return
    }

    if (!hasChanges) {
      onClose()
      return
    }

    const result = await Swal.fire({
      title: 'Discard changes?',
      text: 'Your updates will be lost if you close without saving.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: 'var(--color-error)',
      cancelButtonColor: 'var(--color-primary)',
      confirmButtonText: 'Discard',
      cancelButtonText: 'Continue Editing',
      reverseButtons: true,
      focusCancel: true
    })

    if (result.isConfirmed) {
      onClose()
    }
  }

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {}

    // Name validation
    const nameError = validateNameInput(formData.name)
    if (nameError) newErrors.name = nameError

    // Email validation
    const emailLenError = validateInputLength(formData.email, 'email')
    if (emailLenError) {
      newErrors.email = emailLenError
    } else {
      const emailFormatError = validateEmailFormat(formData.email)
      if (emailFormatError) newErrors.email = emailFormatError
    }

    // Phone validation (optional, but basic check)
    if (formData.phone && !/^\+?\d{7,15}$/.test(formData.phone.trim())) {
      newErrors.phone = 'Enter a valid phone number'
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!validateForm()) {
      return
    }

    setLoading(true)

    try {
      await onUpdate({
        name: formData.name,
        email: formData.email,
        status: formData.status as 'active' | 'inactive' | 'suspended',
        phone: formData.phone
      })
    } finally {
      setLoading(false)
    }
  }

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }))

    // Clear error for this field
    if (errors?.[field]) {
      setErrors(prev => {
        const newErrors = { ...prev }
        delete newErrors[field]
        return newErrors
      })
    }

    // Real-time validation
    if (field === 'name') {
      const error = validateNameInput(value)
      if (error) setErrors(prev => ({ ...prev, name: error }))
    }
    if (field === 'email') {
      const lenError = validateInputLength(value, 'email')
      if (lenError) {
        setErrors(prev => ({ ...prev, email: lenError }))
      } else {
        const formatError = validateEmailFormat(value)
        if (formatError) setErrors(prev => ({ ...prev, email: formatError }))
      }
    }
    if (field === 'phone') {
      if (value && !/^\+?\d{7,15}$/.test(value.trim())) {
        setErrors(prev => ({ ...prev, phone: 'Enter a valid phone number' }))
      }
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      
      <div
        className="absolute inset-0 backdrop-blur-sm transition-opacity"
        style={{
          backgroundColor: 'var(--color-background-overlay)',
          backdropFilter: 'blur(4px)'
        }}
        onClick={() => { void handleClose() }}
        aria-hidden="true"
      />

      
      <div className="relative bg-white rounded-lg shadow-xl max-w-md w-full max-h-[90vh] flex flex-col transform transition-all">
        
        <div className="bg-gradient-primary px-6 py-4 text-white">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold">Edit Manager</h2>
            <button
              onClick={() => { void handleClose() }}
              className="text-white hover:text-neutral-300 transition-colors"
            >
              <i className="fas fa-times text-xl"></i>
            </button>
          </div>
        </div>

        
        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-1">
              Name
            </label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => handleInputChange("name", sanitizeAlphabeticInput(e.target.value))}
              maxLength={MAX_NAME_LENGTH}
              className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${errors.name
                ? 'border-error focus:ring-error'
                : 'border-neutral-300 focus:ring-primary'
                }`}
              required
            />
            {errors.name && (
              <p className="mt-1 text-xs text-error" role="alert">
                {errors.name}
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-1">
              Email
            </label>
            <input
              type="email"
              value={formData.email}
              onChange={(e) => handleInputChange("email", e.target.value)}
              maxLength={MAX_EMAIL_LENGTH}
              className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${errors.email
                ? 'border-error focus:ring-error'
                : 'border-neutral-300 focus:ring-primary'
                }`}
              required
            />
            {errors.email && (
              <p className="mt-1 text-xs text-error" role="alert">
                {errors.email}
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-1">
              Phone Number
            </label>
            <input
              type="tel"
              value={formData.phone}
              disabled
              readOnly
              maxLength={15}
              className={`w-full px-3 py-2 border rounded-md bg-neutral-100 text-neutral-500 cursor-not-allowed focus:outline-none ${errors.phone
                ? 'border-error focus:ring-error'
                : 'border-neutral-300 focus:ring-primary'
                }`}
              placeholder="Manager's phone number"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-1">
              Status
            </label>
            <select
              value={formData.status}
              onChange={(e) => handleInputChange("status", e.target.value)}
              className="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
            >
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>

          <OrganizationPasswordReset organization={manager} />

          
          <div className="flex items-center justify-end space-x-3 pt-4">
            <button
              type="button"
              onClick={() => { void handleClose() }}
              className="px-4 py-2 bg-neutral-500 text-white text-sm font-medium rounded-md hover:bg-neutral-500 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 bg-primary text-white text-sm font-medium rounded-md hover:bg-primary-dark transition-colors disabled:opacity-50"
            >
              {loading ? "Updating..." : "Update Manager"}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// Edit Agent Modal Component
function EditAgentModal({
  agent,
  onClose,
  onUpdate
}: {
  agent: CrmUserProfile
  onClose: () => void
  onUpdate: (data: { name: string; email: string; status: 'active' | 'inactive' | 'suspended'; phone?: string; is_available_for_calls?: boolean; preferences?: Record<string, unknown>; callerdesk_member_id?: string | number | null; callerdesk_extension?: string | null }) => void
}) {
  const isAiAgent = agent.agent_type === 'ai' || agent.profile_type === 'ai_agent'
  const existingPrefs = (agent.preferences as Record<string, unknown> | null) || null
  const existingAiProviderRaw = String(existingPrefs?.ai_calling_provider || '').trim().toLowerCase()
  const existingAiProvider: 'vobiz' | 'callerdesk' =
    existingAiProviderRaw === 'callerdesk' ? 'callerdesk' : 'vobiz'

  const [formData, setFormData] = useState({
    name: agent.name,
    email: agent.email,
    status: agent.status,
    phone: agent.phone || '',
    is_available_for_calls: agent.is_available_for_calls || false,
    is_available_for_callerdesk: Boolean((agent.preferences as Record<string, unknown> | null)?.is_available_for_callerdesk) || false,
    ai_calling_provider: existingAiProvider,
    callerdesk_member_id: agent.callerdesk_member_id || '',
    callerdesk_extension: (agent as CrmUserProfile).callerdesk_extension || ''
  })
  const [loading, setLoading] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})

  // Helper to extract digits for display
  const extractPhoneDigits = (phone: string): string => {
    if (!phone) return ''
    const digitsOnly = phone.replace(/\D/g, '')
    // If it starts with '91', remove it and return the remaining digits (up to 10)
    if (digitsOnly.startsWith('91')) {
      return digitsOnly.slice(2, 12)
    }
    // Otherwise, return up to 10 digits from the start
    return digitsOnly.slice(0, 10)
  }

  // Handle phone change
  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value
    // Extract only digits from the input
    const digitsOnly = value.replace(/\D/g, '')
    // Limit to 10 digits maximum
    const limitedDigits = digitsOnly.substring(0, 10)
    // Always prepend +91 to the digits before updating state, or keep empty
    const phoneValue = limitedDigits ? '+91' + limitedDigits : ''

    setFormData(prev => ({ ...prev, phone: phoneValue }))

    // Clear error
    if (errors.phone) {
      setErrors(prev => {
        const newErrors = { ...prev }
        delete newErrors.phone
        return newErrors
      })
    }
  }

  const hasChanges =
    formData.name.trim() !== (agent.name || '').trim() ||
    formData.email.trim() !== (agent.email || '').trim() ||
    formData.status !== agent.status ||
    (formData.phone || '').trim() !== (agent.phone || '').trim() ||
    Boolean(formData.is_available_for_calls) !== Boolean(agent.is_available_for_calls)

  const handleClose = async () => {
    if (loading) {
      await Swal.fire({
        title: 'Please wait',
        text: 'We are still updating the agent. This will only take a moment.',
        icon: 'info',
        confirmButtonText: 'OK'
      })
      return
    }

    if (!hasChanges) {
      onClose()
      return
    }

    const result = await Swal.fire({
      title: 'Discard changes?',
      text: 'Your updates will be lost if you close without saving.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: 'var(--color-error)',
      cancelButtonColor: 'var(--color-success)',
      confirmButtonText: 'Discard',
      cancelButtonText: 'Continue Editing',
      reverseButtons: true,
      focusCancel: true
    })

    if (result.isConfirmed) {
      onClose()
    }
  }

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {}

    // Name validation
    const nameError = validateNameInput(formData.name)
    if (nameError) newErrors.name = nameError

    // Email validation
    const emailLenError = validateInputLength(formData.email, 'email')
    if (emailLenError) {
      newErrors.email = emailLenError
    } else {
      const emailFormatError = validateEmailFormat(formData.email)
      if (emailFormatError) newErrors.email = emailFormatError
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!validateForm()) {
      return
    }

    setLoading(true)

    try {
      const updatePayload = {
        name: formData.name,
        email: formData.email,
        status: formData.status as 'active' | 'inactive' | 'suspended',
        phone: formData.phone,
        is_available_for_calls: formData.is_available_for_calls,
        preferences: {
          ...agent.preferences,
          is_available_for_callerdesk: formData.is_available_for_callerdesk,
          ...(isAiAgent ? { ai_calling_provider: formData.ai_calling_provider } : {})
        },
        callerdesk_member_id: formData.callerdesk_member_id,
        callerdesk_extension: formData.callerdesk_extension
      };
      await onUpdate(updatePayload)
    } finally {
      setLoading(false)
    }
  }

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }))

    // Clear error for this field
    if (errors[field]) {
      setErrors(prev => {
        const newErrors = { ...prev }
        delete newErrors[field]
        return newErrors
      })
    }

    // Real-time validation
    if (field === 'name') {
      const error = validateNameInput(value)
      if (error) setErrors(prev => ({ ...prev, name: error }))
    }
    if (field === 'email') {
      const lenError = validateInputLength(value, 'email')
      if (lenError) {
        setErrors(prev => ({ ...prev, email: lenError }))
      } else {
        const formatError = validateEmailFormat(value)
        if (formatError) setErrors(prev => ({ ...prev, email: formatError }))
      }
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      
      <div
        className="absolute inset-0 backdrop-blur-sm transition-opacity"
        style={{
          backgroundColor: 'var(--color-background-overlay)',
          backdropFilter: 'blur(4px)'
        }}
        onClick={() => { void handleClose() }}
        aria-hidden="true"
      />

      
      <div className="relative bg-white rounded-lg shadow-xl max-w-md w-full max-h-[90vh] flex flex-col transform transition-all">
        
        <div className="bg-gradient-success px-6 py-4 text-white">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold">Edit Agent</h2>
            <button
              onClick={() => { void handleClose() }}
              className="text-white hover:text-neutral-300 transition-colors"
            >
              <i className="fas fa-times text-xl"></i>
            </button>
          </div>
        </div>

        
        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
          {isAiAgent && (
            <div>
              <label className="block text-sm font-medium text-neutral-600 mb-1">
                AI Calling Provider
              </label>
              <select
                value={formData.ai_calling_provider}
                onChange={(e) => setFormData(prev => ({ ...prev, ai_calling_provider: e.target.value as 'vobiz' | 'callerdesk' }))}
                className="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-success"
              >
                <option value="vobiz">VOBIZ</option>
                <option value="callerdesk">CallerDesk (SIP)</option>
              </select>
              <p className="mt-1 text-xs text-neutral-500">
                This decides which provider will be used when this AI Agent makes calls.
              </p>
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-1">
              Name
            </label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => handleInputChange("name", sanitizeAlphabeticInput(e.target.value))}
              maxLength={MAX_NAME_LENGTH}
              className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${errors.name
                ? 'border-error focus:ring-error'
                : 'border-neutral-300 focus:ring-success'
                }`}
              required
            />
            {errors.name && (
              <p className="mt-1 text-xs text-error" role="alert">
                {errors.name}
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-1">
              Email
            </label>
            <input
              type="email"
              value={formData.email}
              onChange={(e) => handleInputChange("email", e.target.value)}
              maxLength={MAX_EMAIL_LENGTH}
              className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${errors.email
                ? 'border-error focus:ring-error'
                : 'border-neutral-300 focus:ring-success'
                }`}
              required
            />
            {errors.email && (
              <p className="mt-1 text-xs text-error" role="alert">
                {errors.email}
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-1">
              Status
            </label>
            <select
              value={formData.status}
              onChange={(e) => handleInputChange("status", e.target.value)}
              className="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-success"
            >
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-1">
              <i className="fas fa-phone text-primary mr-2"></i>
              Phone Number
            </label>
            <div className="flex rounded-lg shadow-sm">
              <span className="inline-flex items-center px-3 rounded-l-lg border border-r-0 border-neutral-300 bg-neutral-50 text-neutral-700 text-sm font-medium">
                +91
              </span>
              <input
                type="tel"
                value={extractPhoneDigits(formData.phone)}
                onChange={handlePhoneChange}
                className={`flex-1 block w-full min-w-0 rounded-none rounded-r-lg px-3 py-2 border bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 ${errors.phone
                  ? 'border-error focus:ring-error focus:border-error'
                  : 'border-neutral-300 focus:ring-primary focus:border-primary'
                  }`}
                placeholder="9876543210"
                maxLength={10}
              />
            </div>
            <p className="mt-1 text-xs text-neutral-500">Enter up to 10 digits.</p>
            {errors.phone && (
              <p className="mt-1 text-xs text-error" role="alert">
                {errors.phone}
              </p>
            )}
          </div>

          <div>
            <div>
              <label className="block text-sm font-medium text-neutral-600 mb-1">
                CallerDesk Extension
              </label>
              <input
                type="text"
                value={formData.callerdesk_extension}
                onChange={(e) => handleInputChange("callerdesk_extension", e.target.value)}
                placeholder="e.g. *101"
                className="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
              />
              <p className="text-[10px] text-neutral-500 mt-0.5">Short extension (optional)</p>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-1">
              Member ID (CallerDesk)
            </label>
            <input
              type="text"
              value={formData.callerdesk_member_id}
              maxLength={10}
              onChange={(e) => setFormData(prev => ({ ...prev, callerdesk_member_id: e.target.value }))}
              placeholder="Enter CallerDesk Member ID"
              className="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-success"
            />
          </div>

          <div>
            <label className="flex items-center space-x-2">
              <input
                type="checkbox"
                checked={!!formData.is_available_for_callerdesk}
                onChange={(e) => setFormData(prev => ({ ...prev, is_available_for_callerdesk: e.target.checked }))}
                className="rounded border-neutral-300 text-success focus:ring-success"
              />
              <span className="text-sm font-medium text-neutral-600">
                <i className="fas fa-headset text-primary mr-2"></i>
                Available for CallerDesk
              </span>
            </label>
            <p className="text-xs text-neutral-500 mt-1">
              Enable this agent to receive calls via CallerDesk
            </p>
          </div>

          <OrganizationPasswordReset organization={agent} />

          
          <div className="flex items-center justify-end space-x-3 pt-4">
            <button
              type="button"
              onClick={() => { void handleClose() }}
              className="px-4 py-2 bg-neutral-500 text-white text-sm font-medium rounded-md hover:bg-neutral-500 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 bg-success text-white text-sm font-medium rounded-md hover:bg-success-dark transition-colors disabled:opacity-50"
            >
              {loading ? "Updating..." : "Update Agent"}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// Add Agent Modal Component
function AddAgentModal({
  manager,
  onClose,
  onCreateAgent
}: {
  manager: CrmUserProfile
  onClose: () => void
  onCreateAgent: (data: { name: string; email: string; password: string; phone?: string; profileImage?: string | null; can_call?: boolean; callerdesk_member_id?: string | null; callerdesk_extension?: string | null; agent_type?: 'human' | 'ai' }) => void
}) {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    phone: '',
    profileImage: null as string | null,
    can_call: false,
    callerdesk_member_id: '',
    callerdesk_extension: '',
    agent_type: 'human' as 'human' | 'ai'
  })
  const [loading, setLoading] = useState(false)
  const [imageError, setImageError] = useState<string | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const hasChanges = Boolean(formData.name || formData.email || formData.password || formData.phone || formData.profileImage)

  const handleClose = async () => {
    if (loading) {
      await Swal.fire({
        title: 'Please wait',
        text: 'We are still creating the agent. This will only take a moment.',
        icon: 'info',
        confirmButtonText: 'OK'
      })
      return
    }

    if (!hasChanges) {
      onClose()
      return
    }

    const result = await Swal.fire({
      title: 'Discard agent?',
      text: 'Entered details will be lost if you close without saving.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: 'var(--color-error)',
      cancelButtonColor: 'var(--color-primary)',
      confirmButtonText: 'Discard',
      cancelButtonText: 'Continue Editing',
      reverseButtons: true,
      focusCancel: true
    })

    if (result.isConfirmed) {
      onClose()
    }
  }

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {}

    // Name validation
    const nameError = validateNameInput(formData.name)
    if (nameError) newErrors.name = nameError

    // Email validation
    const emailLenError = validateInputLength(formData.email, 'email')
    if (emailLenError) {
      newErrors.email = emailLenError
    } else {
      const emailFormatError = validateEmailFormat(formData.email)
      if (emailFormatError) newErrors.email = emailFormatError
    }

    // Password validation
    const passError = validatePasswordLength(formData.password)
    if (passError) newErrors.password = passError

    // Phone validation for human agents
    if (formData.agent_type === 'human' && !formData.phone.trim()) {
      newErrors.phone = 'Mobile number is required.'
    } else if (formData.agent_type === 'human') {
      const phoneDigits = formData.phone.replace(/\D/g, '')
      if (formData.phone.startsWith('+91')) {
        if (phoneDigits.length !== 12) {
          newErrors.phone = 'Mobile number must be exactly 10 digits after +91'
        }
      } else if (phoneDigits.length !== 10) {
        newErrors.phone = 'Mobile number must be exactly 10 digits'
      }
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!validateForm()) {
      return
    }

    setLoading(true)

    try {
      await onCreateAgent(formData)
    } finally {
      setLoading(false)
    }
  }

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }))

    // Clear error for this field
    if (errors?.[field]) {
      setErrors(prev => {
        const newErrors = { ...prev }
        delete newErrors[field]
        return newErrors
      })
    }

    // Real-time validation
    if (field === 'name') {
      const error = validateNameInput(value)
      if (error) setErrors(prev => ({ ...prev, name: error }))
    }
    if (field === 'email') {
      const lenError = validateInputLength(value, 'email')
      if (lenError) {
        setErrors(prev => ({ ...prev, email: lenError }))
      } else {
        const formatError = validateEmailFormat(value)
        if (formatError) setErrors(prev => ({ ...prev, email: formatError }))
      }
    }
    if (field === 'password') {
      const error = validatePasswordLength(value)
      if (error) setErrors(prev => ({ ...prev, password: error }))
    }
  }

  const handleCheckboxChange = (field: string, checked: boolean) => {
    setFormData(prev => ({ ...prev, [field]: checked }))
  }

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value
    // Extract only digits from the input
    const digitsOnly = value.replace(/\D/g, '')
    // Limit to 10 digits maximum (for Indian phone numbers)
    const limitedDigits = digitsOnly.substring(0, 10)
    // Always prepend +91 to the digits before updating state, otherwise leave empty
    const phoneValue = limitedDigits ? '+91' + limitedDigits : ''
    handleInputChange('phone', phoneValue)
  }

  // Extract digits from phone number for display (removes +91 prefix)
  const extractPhoneDigits = (phone: string): string => {
    if (!phone) return ''
    const digitsOnly = phone.replace(/\D/g, '')
    // If it starts with '91', remove it and return the remaining digits (up to 10)
    if (digitsOnly.startsWith('91')) {
      return digitsOnly.slice(2, 12)
    }
    // Otherwise, return up to 10 digits from the start
    return digitsOnly.slice(0, 10)
  }

  const handleProfileImageChange = async (file?: File) => {
    if (!file) {
      setFormData(prev => ({ ...prev, profileImage: null }))
      setImageError(null)
      return
    }

    if (file.size > MAX_PROFILE_IMAGE_BYTES) {
      setImageError(PROFILE_IMAGE_LIMIT_ERROR)
      return
    }

    try {
      const dataUrl = await readFileAsDataUrl(file)
      setFormData(prev => ({ ...prev, profileImage: dataUrl }))
      setImageError(null)
    } catch (error) {
      console.error('Error reading agent profile image:', error)
      setImageError('Unable to read profile image. Please try a different file.')
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      
      <div
        className="absolute inset-0 backdrop-blur-sm transition-opacity"
        style={{
          backgroundColor: 'var(--color-background-overlay)',
          backdropFilter: 'blur(4px)'
        }}
        onClick={() => { void handleClose() }}
        aria-hidden="true"
      />

      
      <div className="relative bg-white rounded-lg shadow-xl max-w-md w-full max-h-[90vh] flex flex-col transform transition-all">
        
        <div className="bg-gradient-primary px-6 py-4 text-white sticky top-0 z-10">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold">Add Agent</h2>
              <p className="text-primary-light">Adding agent under {manager.name}</p>
            </div>
            <button
              onClick={() => { void handleClose() }}
              className="text-white hover:text-neutral-300 transition-colors"
            >
              <i className="fas fa-times text-xl"></i>
            </button>
          </div>
        </div>

        
        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-2">
              Agent Type
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setFormData(prev => ({ ...prev, agent_type: 'human' }))}
                className={`rounded-lg border px-4 py-3 text-left transition-colors ${formData.agent_type === 'human'
                  ? 'border-primary bg-primary/5 text-primary'
                  : 'border-neutral-300 text-neutral-600 hover:border-primary/40'
                  }`}
              >
                <div className="font-semibold">Human Agent</div>
                <div className="text-xs mt-1">Normal login and manual outbound calling.</div>
              </button>
              <button
                type="button"
                onClick={() => setFormData(prev => ({ ...prev, agent_type: 'ai', phone: '', can_call: false, callerdesk_member_id: '', callerdesk_extension: '' }))}
                className={`rounded-lg border px-4 py-3 text-left transition-colors ${formData.agent_type === 'ai'
                  ? 'border-primary bg-primary/5 text-primary'
                  : 'border-neutral-300 text-neutral-600 hover:border-primary/40'
                  }`}
              >
                <div className="font-semibold">AI Agent</div>
                <div className="text-xs mt-1">Outbound calls will run through AI using this agent name.</div>
              </button>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-1">
              Name
            </label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => handleInputChange("name", sanitizeAlphabeticInput(e.target.value))}
              maxLength={MAX_NAME_LENGTH}
              className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${errors.name
                ? 'border-error focus:ring-error'
                : 'border-neutral-300 focus:ring-primary'
                }`}
              required
            />
            {errors.name && (
              <p className="mt-1 text-xs text-error" role="alert">
                {errors.name}
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-1">
              Email
            </label>
            <input
              type="email"
              value={formData.email}
              onChange={(e) => handleInputChange("email", e.target.value)}
              maxLength={MAX_EMAIL_LENGTH}
              className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${errors.email
                ? 'border-error focus:ring-error'
                : 'border-neutral-300 focus:ring-primary'
                }`}
              required
            />
            {errors.email && (
              <p className="mt-1 text-xs text-error" role="alert">
                {errors.email}
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-1">
              Password
            </label>
            <PasswordInput
              value={formData.password}
              onChange={(e) => handleInputChange("password", e.target.value)}
              minLength={MIN_PASSWORD_LENGTH}
              maxLength={MAX_PASSWORD_LENGTH}
              className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${errors.password
                ? 'border-error focus:ring-error'
                : 'border-neutral-300 focus:ring-primary'
                }`}
              required
            />
            {errors.password && (
              <p className="mt-1 text-xs text-error" role="alert">
                {errors.password}
              </p>
            )}
          </div>

          {formData.agent_type === 'human' && (
            <div>
              <label className="block text-sm font-medium text-neutral-600 mb-1">
                Mobile Number
              </label>
              <div className="flex rounded-lg shadow-sm">
                <span className="inline-flex items-center px-3 rounded-l-lg border border-r-0 border-neutral-300 bg-neutral-50 text-neutral-700 text-sm font-medium">
                  +91
                </span>
                <input
                  type="tel"
                  value={extractPhoneDigits(formData.phone)}
                  onChange={handlePhoneChange}
                  className={`flex-1 block w-full min-w-0 rounded-none rounded-r-lg px-3 py-2 border bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 ${errors.phone
                    ? 'border-error focus:ring-error focus:border-error'
                    : 'border-neutral-300 focus:ring-primary focus:border-primary'
                    }`}
                  placeholder="9876543210"
                  maxLength={10}
                  required
                />
              </div>
              <p className="mt-1 text-xs text-neutral-500">Enter up to 10 digits.</p>
              {errors.phone && (
                <p className="mt-1 text-xs text-error" role="alert">
                  {errors.phone}
                </p>
              )}
            </div>
          )}

          {formData.agent_type === 'human' && (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-neutral-600 mb-1">
                  Member ID (CallerDesk)
                </label>
                <input
                  type="text"
                  value={formData.callerdesk_member_id}
                  onChange={(e) => setFormData(prev => ({ ...prev, callerdesk_member_id: e.target.value }))}
                  placeholder="e.g. 12345"
                  className="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-neutral-600 mb-1">
                  Extension (CallerDesk)
                </label>
                <input
                  type="text"
                  value={formData.callerdesk_extension}
                  onChange={(e) => setFormData(prev => ({ ...prev, callerdesk_extension: e.target.value }))}
                  placeholder="e.g. *101"
                  className="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
            </div>
          )}

          {formData.agent_type === 'human' && (
            <div className="flex items-center space-x-2">
              <input
                type="checkbox"
                id="can_call"
                checked={formData.can_call}
                onChange={(e) => handleCheckboxChange('can_call', e.target.checked)}
                className="h-4 w-4 bg-white border-neutral-300 rounded text-primary focus:ring-primary"
              />
              <label htmlFor="can_call" className="text-sm text-neutral-700 select-none cursor-pointer">
                Available for Calls
              </label>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-1">
              Profile Image (Optional)
            </label>
            <div className="flex items-center gap-3">
              <div className="flex h-14 w-14 items-center justify-center rounded-full border border-neutral-200 bg-neutral-100 overflow-hidden">
                {formData.profileImage ? (
                  <img src={formData.profileImage} alt="Agent profile preview" className="h-full w-full object-cover" />
                ) : (
                  <i className="fas fa-user-circle text-neutral-300 text-xl"></i>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center justify-center px-3 py-2 rounded-lg bg-primary text-white text-xs font-semibold shadow hover:bg-primary-dark transition-colors duration-200 cursor-pointer">
                  <i className="fas fa-upload mr-2"></i>
                  Upload
                  <input
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,image/webp"
                    className="hidden"
                    onChange={(event) => handleProfileImageChange(event.target.files?.[0])}
                  />
                </label>
                {formData.profileImage && (
                  <button
                    type="button"
                    onClick={() => handleProfileImageChange(undefined)}
                    className="px-3 py-2 rounded-lg border border-neutral-300 text-xs font-semibold text-neutral-600 hover:bg-neutral-100 transition-colors duration-200 cursor-pointer"
                  >
                    <i className="fas fa-times mr-2"></i>
                    Remove
                  </button>
                )}
                <p className="text-xs text-neutral-500 w-full">Supports JPG, PNG, JPEG or WEBP up to 250KB.</p>
                {imageError && <p className="text-xs text-error w-full">{imageError}</p>}
              </div>
            </div>
          </div>

          
          <div className="flex items-center justify-end space-x-3 pt-4">
            <button
              type="button"
              onClick={() => { void handleClose() }}
              className="px-4 py-2 bg-neutral-500 text-white text-sm font-medium rounded-md hover:bg-neutral-500 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 bg-primary text-white text-sm font-medium rounded-md hover:bg-primary-dark transition-colors disabled:opacity-50"
            >
              {loading ? "Creating..." : "Create Agent"}
            </button>
          </div>
        </form >
      </div >
    </div >
  )
}

// Add Manager Modal Component
function AddManagerModal({
  onClose,
  onCreateManager
}: {
  onClose: () => void
  onCreateManager: (data: {
    name: string
    email: string
    password: string
    phone: string
    profileImage?: string | null
    agents: Array<{ name: string; email: string; password: string; phone: string; profileImage: string | null }>
  }) => Promise<void>
}) {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    phone: '',
    profileImage: null as string | null,
  })
  const [agents, setAgents] = useState<Array<{ name: string; email: string; password: string; phone: string; profileImage: string | null }>>([
    { name: '', email: '', password: '', phone: '', profileImage: null }
  ])
  const [loading, setLoading] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [imageError, setImageError] = useState<string | null>(null)
  const [managerNameError, setManagerNameError] = useState<string | null>(null)
  const [agentNameErrors, setAgentNameErrors] = useState<Record<number, string | null>>({})
  const [managerEmailError, setManagerEmailError] = useState<string | null>(null)
  const [managerPasswordError, setManagerPasswordError] = useState<string | null>(null)
  const [managerPhoneError, setManagerPhoneError] = useState<string | null>(null)
  const [agentEmailErrors, setAgentEmailErrors] = useState<Record<number, string | null>>({})
  const [agentPasswordErrors, setAgentPasswordErrors] = useState<Record<number, string | null>>({})
  const [agentPhoneErrors, setAgentPhoneErrors] = useState<Record<number, string | null>>({})

  const handleAgentChange = (index: number, field: 'name' | 'email' | 'password' | 'phone', value: string, originalValue?: string) => {
    setAgents(prevAgents =>
      prevAgents.map((agent, agentIndex) => {
        if (agentIndex !== index) {
          return agent
        }
        return { ...agent, [field]: value }
      })
    )
    if (field === 'name') {
      const error = validateNameInput(value, originalValue)
      setAgentNameErrors(prev => ({ ...prev, [index]: error }))
    }
    if (field === 'email') {
      const lenError = validateInputLength(value, 'email')
      if (lenError) {
        setAgentEmailErrors(prev => ({ ...prev, [index]: lenError }))
      } else {
        const formatError = validateEmailFormat(value)
        setAgentEmailErrors(prev => ({ ...prev, [index]: formatError }))
      }
    }
    if (field === 'password') {
      const error = validatePasswordLength(value)
      setAgentPasswordErrors(prev => ({ ...prev, [index]: error }))
    }
  }

  const handleAddAgent = () => {
    setAgents(prevAgents => [...prevAgents, { name: '', email: '', password: '', phone: '', profileImage: null }])
  }

  const handleRemoveAgent = (index: number) => {
    setAgents(prevAgents => {
      if (prevAgents.length === 1) {
        return prevAgents
      }
      return prevAgents.filter((_, agentIndex) => agentIndex !== index)
    })
  }

  const hasChanges =
    Boolean(formData.name || formData.email || formData.password || formData.phone || formData.profileImage) ||
    agents.some(agent => agent.name || agent.email || agent.password || agent.phone || agent.profileImage)

  const handleProfileImageChange = async (file?: File) => {
    if (!file) {
      setFormData(prev => ({ ...prev, profileImage: null }))
      setImageError(null)
      return
    }

    if (file.size > MAX_PROFILE_IMAGE_BYTES) {
      setImageError(PROFILE_IMAGE_LIMIT_ERROR)
      return
    }

    try {
      const dataUrl = await readFileAsDataUrl(file)
      setFormData(prev => ({ ...prev, profileImage: dataUrl }))
      setImageError(null)
    } catch (error) {
      console.error('Error reading manager profile image:', error)
      setImageError('Unable to read profile image. Please try a different file.')
    }
  }

  const handleAgentProfileImageChange = async (index: number, file?: File) => {
    if (!file) {
      setAgents(prevAgents =>
        prevAgents.map((agent, agentIndex) =>
          agentIndex === index ? { ...agent, profileImage: null } : agent
        )
      )
      setFormError(null)
      return
    }

    if (file.size > MAX_PROFILE_IMAGE_BYTES) {
      setFormError(PROFILE_IMAGE_LIMIT_ERROR)
      return
    }

    try {
      const dataUrl = await readFileAsDataUrl(file)
      setAgents(prevAgents =>
        prevAgents.map((agent, agentIndex) =>
          agentIndex === index ? { ...agent, profileImage: dataUrl } : agent
        )
      )
      setFormError(null)
    } catch (error) {
      console.error('Error reading agent profile image:', error)
      setFormError('Unable to read profile image. Please try a different file.')
    }
  }

  const handleClose = async () => {
    if (loading) {
      await Swal.fire({
        title: 'Please wait',
        text: 'We are still creating the manager. This will only take a moment.',
        icon: 'info',
        confirmButtonText: 'OK'
      })
      return
    }

    if (!hasChanges) {
      onClose()
      return
    }

    const result = await Swal.fire({
      title: 'Discard manager?',
      text: 'Entered details will be lost if you close without saving.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: 'var(--color-error)',
      cancelButtonColor: 'var(--color-success)',
      confirmButtonText: 'Discard',
      cancelButtonText: 'Continue Editing',
      reverseButtons: true,
      focusCancel: true
    })

    if (result.isConfirmed) {
      onClose()
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    const sanitizedAgents = agents
      .map(agent => ({
        name: agent.name.trim(),
        email: agent.email.trim(),
        password: agent.password.trim(),
        phone: agent.phone.trim(),
        profileImage: agent.profileImage
      }))
      .filter(agent => agent.name && agent.email && agent.phone)

    if (sanitizedAgents.length === 0) {
      setFormError('Please add at least one agent before creating a manager.')
      return
    }

    if (!formData.phone.trim()) {
      setFormError('Manager mobile number is required.')
      return
    }

    // Validate manager phone number - must have exactly 10 digits after +91
    const managerPhoneDigits = formData.phone.replace(/\D/g, '')
    if (formData.phone.startsWith('+91')) {
      if (managerPhoneDigits.length !== 12) {
        setFormError('Manager mobile number must be exactly 10 digits after +91 (e.g., +919876543210)')
        return
      }
    } else if (managerPhoneDigits.length !== 10) {
      setFormError('Manager mobile number must be exactly 10 digits')
      return
    }

    const invalidAgent = sanitizedAgents.find(agent => validatePasswordLength(agent.password) !== null)
    if (invalidAgent) {
      setFormError(validatePasswordLength(invalidAgent.password) ?? 'Agent passwords must be between 8 and 16 characters.')
      return
    }

    const invalidAgentPhone = sanitizedAgents.find(agent => !agent.phone.trim())
    if (invalidAgentPhone) {
      setFormError('All agents must have a mobile number.')
      return
    }

    // Validate agent phone numbers - must have exactly 10 digits after +91
    const invalidAgentPhoneFormat = sanitizedAgents.find(agent => {
      const phoneDigits = agent.phone.replace(/\D/g, '')
      if (agent.phone.startsWith('+91')) {
        return phoneDigits.length !== 12
      }
      return phoneDigits.length !== 10
    })
    if (invalidAgentPhoneFormat) {
      setFormError('All agent mobile numbers must be exactly 10 digits after +91 (e.g., +919876543210)')
      return
    }

    setFormError(null)
    setLoading(true)

    try {
      await onCreateManager({
        name: formData.name.trim(),
        email: formData.email.trim(),
        password: formData.password,
        phone: formData.phone.trim(),
        profileImage: formData.profileImage ?? undefined,
        agents: sanitizedAgents
      })
    } finally {
      setLoading(false)
    }
  }

  const handleInputChange = (field: string, value: string, originalValue?: string) => {
    setFormData(prev => ({ ...prev, [field]: value }))

    // Clear form error when user makes changes
    setFormError(null)

    // Real-time validation
    if (field === 'name') {
      const error = validateNameInput(value, originalValue)
      setManagerNameError(error)
    }
    if (field === 'email') {
      const lenError = validateInputLength(value, 'email')
      if (lenError) {
        setManagerEmailError(lenError)
      } else {
        const formatError = validateEmailFormat(value)
        setManagerEmailError(formatError)
      }
    }
    if (field === 'password') {
      const error = validatePasswordLength(value)
      setManagerPasswordError(error)
    }
  }

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value
    // Extract only digits from the input
    const digitsOnly = value.replace(/\D/g, '')
    // Limit to 10 digits maximum (for Indian phone numbers)
    const limitedDigits = digitsOnly.substring(0, 10)
    // Always prepend +91 to the digits before updating state, otherwise leave empty
    const phoneValue = limitedDigits ? '+91' + limitedDigits : ''
    handleInputChange('phone', phoneValue)

    // Real-time phone validation
    if (limitedDigits.length > 0 && limitedDigits.length < 10) {
      setManagerPhoneError('Phone number must be 10 digits')
    } else if (limitedDigits.length > 10) {
      setManagerPhoneError('Phone number must be at most 10 digits')
    } else {
      setManagerPhoneError(null)
    }
  }

  const handleAgentPhoneChange = (index: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value
    // Extract only digits from the input
    const digitsOnly = value.replace(/\D/g, '')
    // Limit to 10 digits maximum (for Indian phone numbers)
    const limitedDigits = digitsOnly.substring(0, 10)
    // Always prepend +91 to the digits before updating state, otherwise leave empty
    const phoneValue = limitedDigits ? '+91' + limitedDigits : ''
    handleAgentChange(index, 'phone', phoneValue)

    // Real-time phone validation
    if (limitedDigits.length > 0 && limitedDigits.length < 10) {
      setAgentPhoneErrors(prev => ({ ...prev, [index]: 'Phone number must be 10 digits' }))
    } else if (limitedDigits.length > 10) {
      setAgentPhoneErrors(prev => ({ ...prev, [index]: 'Phone number must be at most 10 digits' }))
    } else {
      setAgentPhoneErrors(prev => ({ ...prev, [index]: null }))
    }
  }

  // Extract digits from phone number for display (removes +91 prefix)
  const extractPhoneDigits = (phone: string): string => {
    if (!phone) return ''
    const digitsOnly = phone.replace(/\D/g, '')
    // If it starts with '91', remove it and return the remaining digits (up to 10)
    if (digitsOnly.startsWith('91')) {
      return digitsOnly.slice(2, 12)
    }
    // Otherwise, return up to 10 digits from the start
    return digitsOnly.slice(0, 10)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      
      <div
        className="absolute inset-0 backdrop-blur-sm transition-opacity"
        style={{
          backgroundColor: 'var(--color-background-overlay)',
          backdropFilter: 'blur(4px)'
        }}
        onClick={() => { void handleClose() }}
        aria-hidden="true"
      />

      
      <div className="relative bg-primary-50 border border-primary-100 rounded-lg shadow-xl max-w-md w-full transform transition-all">
        
        <div className="bg-gradient-success px-6 py-4 text-white">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold">Add Manager</h2>
            <button
              onClick={() => { void handleClose() }}
              className="text-white hover:text-neutral-300 transition-colors"
            >
              <i className="fas fa-times text-xl"></i>
            </button>
          </div>
        </div>

        
        <form onSubmit={handleSubmit} className="flex flex-col max-h-[80vh]">
          <div className="p-6 space-y-4 overflow-y-auto">
            <div>
              <label className="block text-sm font-medium text-neutral-600 mb-1">
                Name
              </label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => {
                  const originalValue = e.target.value
                  const sanitized = sanitizeAlphabeticInput(originalValue)
                  handleInputChange('name', sanitized, originalValue)
                }}
                maxLength={MAX_NAME_LENGTH}
                className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${managerNameError
                  ? 'border-error focus:ring-error'
                  : 'border-neutral-300 focus:ring-success'
                  }`}
                required
              />
              {managerNameError && (
                <p className="mt-1 text-xs text-error" role="alert">
                  {managerNameError}
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-neutral-600 mb-1">
                Email
              </label>
              <input
                type="email"
                value={formData.email}
                onChange={(e) => handleInputChange('email', sanitizeEmailInput(e.target.value))}
                maxLength={MAX_EMAIL_LENGTH}
                className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${managerEmailError
                  ? 'border-error focus:ring-error'
                  : 'border-neutral-300 focus:ring-success'
                  }`}
                required
              />
              {managerEmailError && (
                <p className="mt-1 text-xs text-error" role="alert">
                  {managerEmailError}
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-neutral-600 mb-1">
                Password
              </label>
              <PasswordInput
                value={formData.password}
                onChange={(e) => handleInputChange('password', e.target.value)}
                minLength={MIN_PASSWORD_LENGTH}
                maxLength={MAX_PASSWORD_LENGTH}
                className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${managerPasswordError
                  ? 'border-error focus:ring-error'
                  : 'border-neutral-300 focus:ring-success'
                  }`}
                required
              />
              {managerPasswordError && (
                <p className="mt-1 text-xs text-error" role="alert">
                  {managerPasswordError}
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-neutral-600 mb-1">
                Mobile Number
              </label>
              <div className="flex rounded-lg shadow-sm">
                <span className="inline-flex items-center px-3 rounded-l-lg border border-r-0 border-neutral-300 bg-neutral-50 text-neutral-700 text-sm font-medium">
                  +91
                </span>
                <input
                  type="tel"
                  value={extractPhoneDigits(formData.phone)}
                  onChange={handlePhoneChange}
                  className={`flex-1 block w-full min-w-0 rounded-none rounded-r-lg px-3 py-2 border bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 ${managerPhoneError
                    ? 'border-error focus:ring-error focus:border-error'
                    : 'border-neutral-300 focus:ring-success focus:border-success'
                    }`}
                  placeholder="9876543210"
                  maxLength={10}
                  required
                />
              </div>
              {managerPhoneError && (
                <p className="mt-1 text-xs text-error" role="alert">
                  {managerPhoneError}
                </p>
              )}
              {!managerPhoneError && (
                <p className="mt-1 text-xs text-neutral-500">Enter up to 10 digits.</p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-neutral-600 mb-1">
                Profile Image (Optional)
              </label>
              <div className="flex items-center gap-3">
                <div className="flex h-14 w-14 items-center justify-center rounded-full border border-neutral-200 bg-neutral-100 overflow-hidden">
                  {formData.profileImage ? (
                    <img src={formData.profileImage} alt="Manager profile preview" className="h-full w-full object-cover" />
                  ) : (
                    <i className="fas fa-user-circle text-neutral-300 text-xl"></i>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center justify-center px-3 py-2 rounded-lg bg-primary text-white text-xs font-semibold shadow hover:bg-primary-dark transition-colors duration-200 cursor-pointer">
                    <i className="fas fa-upload mr-2"></i>
                    Upload
                    <input
                      type="file"
                      accept="image/jpeg,image/jpg,image/png,image/webp"
                      className="hidden"
                      onChange={(event) => handleProfileImageChange(event.target.files?.[0])}
                    />
                  </label>
                  {formData.profileImage && (
                    <button
                      type="button"
                      onClick={() => handleProfileImageChange(undefined)}
                      className="px-3 py-2 rounded-lg border border-neutral-300 text-xs font-semibold text-neutral-600 hover:bg-neutral-100 transition-colors duration-200 cursor-pointer"
                    >
                      <i className="fas fa-times mr-2"></i>
                      Remove
                    </button>
                  )}
                  <p className="text-xs text-neutral-500 w-full">Supports JPG, PNG, JPEG or WEBP up to 250KB.</p>
                  {imageError && <p className="text-xs text-error w-full">{imageError}</p>}
                </div>
              </div>
            </div>

            <div className="space-y-4 pb-2">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-neutral-800">Agents</h3>
                <button
                  type="button"
                  onClick={handleAddAgent}
                  className="inline-flex items-center px-3 py-2 bg-primary text-white text-sm font-medium rounded-md hover:bg-primary-dark transition-colors"
                >
                  <i className="fas fa-plus mr-2"></i>
                  Add Agent
                </button>
              </div>

              {agents.map((agent, index) => (
                <div key={`agent-${index}`} className="border border-neutral-200 rounded-lg p-4 space-y-3 bg-background-secondary">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-semibold text-neutral-700">Agent {index + 1}</h4>
                    {agents.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveAgent(index)
                        }
                        className="text-sm text-error hover:text-error-dark transition-colors"
                      >
                        Remove
                      </button >
                    )}
                  </div >

                  <div>
                    <label className="block text-sm font-medium text-neutral-600 mb-1">
                      Name
                    </label>
                    <input
                      type="text"
                      value={agent.name}
                      onChange={(event) => handleAgentChange(index, 'name', sanitizeAlphabeticInput(event.target.value))}
                      maxLength={MAX_NAME_LENGTH}
                      className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${agentNameErrors[index]
                        ? 'border-error focus:ring-error'
                        : 'border-neutral-300 focus:ring-success'
                        }`}
                      required
                    />
                    {agentNameErrors[index] && (
                      <p className="mt-1 text-xs text-error" role="alert">
                        {agentNameErrors[index]}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-neutral-600 mb-1">
                      Email
                    </label>
                    <input
                      type="email"
                      value={agent.email}
                      onChange={(event) => handleAgentChange(index, 'email', sanitizeEmailInput(event.target.value))}
                      maxLength={MAX_EMAIL_LENGTH}
                      className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${agentEmailErrors[index]
                        ? 'border-error focus:ring-error'
                        : 'border-neutral-300 focus:ring-success'
                        }`}
                      required
                    />
                    {agentEmailErrors[index] && (
                      <p className="mt-1 text-xs text-error" role="alert">
                        {agentEmailErrors[index]}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-neutral-600 mb-1">
                      Password
                    </label>
                    <PasswordInput
                      value={agent.password}
                      onChange={(event) => handleAgentChange(index, 'password', event.target.value)}
                      minLength={MIN_PASSWORD_LENGTH}
                      maxLength={MAX_PASSWORD_LENGTH}
                      className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${agentPasswordErrors[index]
                        ? 'border-error focus:ring-error'
                        : 'border-neutral-300 focus:ring-success'
                        }`}
                      placeholder={`Between ${MIN_PASSWORD_LENGTH}-${MAX_PASSWORD_LENGTH} characters`}
                      required
                    />
                    {agentPasswordErrors[index] && (
                      <p className="mt-1 text-xs text-error" role="alert">
                        {agentPasswordErrors[index]}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-neutral-600 mb-1">
                      Mobile Number
                    </label>
                    <div className="flex rounded-lg shadow-sm">
                      <span className="inline-flex items-center px-3 rounded-l-lg border border-r-0 border-neutral-300 bg-neutral-50 text-neutral-700 text-sm font-medium">
                        +91
                      </span>
                      <input
                        type="tel"
                        value={extractPhoneDigits(agent.phone)}
                        onChange={(e) => handleAgentPhoneChange(index, e)}
                        className={`flex-1 block w-full min-w-0 rounded-none rounded-r-lg px-3 py-2 border bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 ${agentPhoneErrors[index]
                          ? 'border-error focus:ring-error focus:border-error'
                          : 'border-neutral-300 focus:ring-success focus:border-success'
                          }`}
                        placeholder="9876543210"
                        maxLength={10}
                        required
                      />
                    </div>
                    {agentPhoneErrors[index] && (
                      <p className="mt-1 text-xs text-error" role="alert">
                        {agentPhoneErrors[index]}
                      </p>
                    )}
                    {!agentPhoneErrors[index] && (
                      <p className="mt-1 text-xs text-neutral-500">Enter up to 10 digits.</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-neutral-600 mb-1">
                      Profile Image (Optional)
                    </label>
                    <div className="flex items-center gap-3">
                      <div className="flex h-12 w-12 items-center justify-center rounded-full border border-neutral-200 bg-neutral-100 overflow-hidden">
                        {agent.profileImage ? (
                          <img src={agent.profileImage} alt={`Agent ${index + 1} profile preview`} className="h-full w-full object-cover" />
                        ) : (
                          <i className="fas fa-user-circle text-neutral-300 text-lg"></i>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex items-center justify-center px-3 py-2 rounded-lg bg-primary text-white text-xs font-semibold shadow hover:bg-primary-dark transition-colors duration-200 cursor-pointer">
                          <i className="fas fa-upload mr-2"></i>
                          Upload
                          <input
                            type="file"
                            accept="image/jpeg,image/jpg,image/png,image/webp"
                            className="hidden"
                            onChange={(event) => handleAgentProfileImageChange(index, event.target.files?.[0])}
                          />
                        </label>
                        {agent.profileImage && (
                          <button
                            type="button"
                            onClick={() => handleAgentProfileImageChange(index, undefined)}
                            className="px-3 py-2 rounded-lg border border-neutral-300 text-xs font-semibold text-neutral-600 hover:bg-neutral-100 transition-colors duration-200 cursor-pointer"
                          >
                            <i className="fas fa-times mr-2"></i>
                            Remove
                          </button>
                        )}
                        <p className="text-xs text-neutral-500 w-full">Supports JPG, PNG, JPEG or WEBP up to 250KB.</p>
                      </div>
                    </div>
                  </div>
                </div >
              ))}

              {
                formError && (
                  <p className="text-sm text-error">{formError}</p>
                )
              }
            </div >
          </div >

          
          < div className="flex items-center justify-end space-x-3 px-6 py-4 border-t border-neutral-200" >
            <button
              type="button"
              onClick={() => { void handleClose() }}
              className="px-4 py-2 bg-neutral-500 text-white text-sm font-medium rounded-md hover:bg-neutral-500 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 bg-success text-white text-sm font-medium rounded-md hover:bg-success-dark transition-colors disabled:opacity-50"
            >
              {loading ? "Creating..." : "Create Manager"}
            </button>
          </div >
        </form >
      </div >
    </div >
  )
}

// Lead Assignment Modal Component
function LeadAssignmentModal({
  user,
  leads,
  onClose,
  onAssignLead
}: {
  user: CrmUserProfile
  leads: Lead[]
  onClose: () => void
  onAssignLead: (leadId: string) => void
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      
      <div
        className="absolute inset-0 backdrop-blur-md transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      
      <div className="relative bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        
        <div className="bg-gradient-warning px-6 py-4 text-white flex-shrink-0">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold">Assign Lead</h2>
              <p className="text-warning-light">Assigning lead to {user.name}</p>
            </div>
            <button
              onClick={onClose}
              className="text-white hover:text-neutral-300 transition-colors"
            >
              <i className="fas fa-times text-xl"></i>
            </button>
          </div>
        </div>

        
        <div className="p-6 overflow-y-auto flex-1 min-h-0">
          {leads.length === 0 ? (
            <div className="text-center py-12">
              <i className="fas fa-tasks text-neutral-300 text-4xl mb-4"></i>
              <p className="text-neutral-500">No unassigned leads available</p>
            </div>
          ) : (
            <div className="space-y-4">
              {leads.map((lead) => (
                <div key={lead.id} className="border border-neutral-200 rounded-lg p-4 hover:bg-neutral-100 transition-colors">
                  <div className="flex items-center justify-between">
                    <div className="flex-1">
                      <h3 className="font-semibold text-neutral-800">{lead.full_name || lead.first_name || lead.last_name || 'Unnamed Lead'}</h3>
                      <p className="text-sm text-neutral-500">{lead.email || 'No email'}</p>
                      <p className="text-sm text-neutral-500">{lead.phone || lead.mobile || 'No phone'}</p>
                      <p className="text-sm text-neutral-500">{lead.company || 'No company'}</p>
                    </div>
                    <button
                      onClick={() => onAssignLead(lead.id)}
                      className="px-4 py-2 bg-warning text-white text-sm font-medium rounded-md hover:bg-warning-dark transition-colors"
                    >
                      Assign
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        
        <div className="px-6 py-4 bg-neutral-100 border-t border-neutral-200 flex items-center justify-end flex-shrink-0">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-neutral-500 text-white text-sm font-medium rounded-md hover:bg-neutral-500 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  )
}

// Reassign Manager Agents Modal Component
function ReassignManagerAgentsModal({
  manager,
  agents,
  managers,
  selectedManager,
  onSelectManager,
  onClose,
  onReassign
}: {
  manager: CrmUserProfile
  agents: CrmUserProfile[]
  managers: CrmUserProfile[]
  selectedManager: string
  onSelectManager: (value: string) => void
  onClose: () => void
  onReassign: () => void
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      
      <div
        className="absolute inset-0 backdrop-blur-sm transition-opacity"
        style={{
          backgroundColor: 'var(--color-background-overlay)',
          backdropFilter: 'blur(4px)'
        }}
        onClick={onClose}
        aria-hidden="true"
      />

      
      <div className="relative bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-hidden">
        
        <div className="bg-gradient-warning px-6 py-4 text-white">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold">Reassign Agents</h2>
              <p className="text-warning-light">Delete {manager.name} and reassign {agents.length} agent{agents.length !== 1 ? 's' : ''}</p>
            </div>
            <button
              onClick={onClose}
              className="text-white hover:text-neutral-300 transition-colors"
            >
              <i className="fas fa-times text-xl"></i>
            </button>
          </div>
        </div>

        
        <div className="p-6 overflow-y-auto max-h-[70vh]">
          <div className="mb-6">
            <p className="text-neutral-700 mb-4">
              The manager <span className="font-semibold text-neutral-900">{manager.name}</span> has {agents.length} agent{agents.length !== 1 ? 's' : ''} assigned.
              You must reassign these agents to another manager before deleting. Leads assigned to these agents will move with them.
            </p>

            
            <div className="mb-6">
              <h3 className="text-sm font-semibold text-neutral-700 mb-3">
                <i className="fas fa-users mr-2 text-primary"></i>
                Agents to Reassign ({agents.length})
              </h3>
              <div className="bg-neutral-50 rounded-lg border border-neutral-200 p-4 max-h-48 overflow-y-auto">
                {agents.map((agent) => (
                  <div key={agent.id} className="flex items-center justify-between py-2 border-b border-neutral-200 last:border-b-0">
                    <div className="flex items-center">
                      <div className="w-8 h-8 bg-primary/10 rounded-full flex items-center justify-center mr-3">
                        <i className="fas fa-user text-primary text-sm"></i>
                      </div>
                      <div>
                        <p className="text-sm font-medium text-neutral-900">{agent.name}</p>
                        <p className="text-xs text-neutral-500">{agent.email}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            
            <div>
              <h3 className="text-sm font-semibold text-neutral-700 mb-3">
                <i className="fas fa-user-tie mr-2 text-success"></i>
                Select New Manager
              </h3>
              {managers.length === 0 ? (
                <div className="bg-warning-light border border-warning rounded-lg p-4">
                  <div className="flex items-center">
                    <i className="fas fa-exclamation-triangle text-warning mr-2"></i>
                    <p className="text-sm text-warning-dark">
                      No other managers available. You cannot delete this manager while it has agents assigned.
                    </p>
                  </div>
                </div>
              ) : (
                <select
                  value={selectedManager}
                  onChange={(e) => onSelectManager(e.target.value)}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-warning text-neutral-900"
                >
                  <option value="">Select a manager...</option>
                  {managers.map((mgr) => (
                    <option key={mgr.id} value={mgr.id}>
                      {mgr.name} ({mgr.email})
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>
        </div>

        
        <div className="px-6 py-4 bg-neutral-100 border-t border-neutral-200 flex items-center justify-end space-x-3">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-neutral-500 text-white text-sm font-medium rounded-md hover:bg-neutral-600 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={onReassign}
            disabled={!selectedManager || managers.length === 0}
            className="px-4 py-2 bg-warning text-white text-sm font-medium rounded-md hover:bg-warning-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <i className="fas fa-user-shield mr-2"></i>
            Delete & Reassign
          </button>
        </div>
      </div>
    </div>
  )
}

// Reassign Agent Leads Modal Component
function ReassignAgentLeadsModal({
  agent,
  leads,
  managers,
  selectedManager,
  onSelectManager,
  assignmentMethod,
  onSelectAssignmentMethod,
  assignmentType,
  onSelectAssignmentType,
  selectedAgents,
  onSelectAgents,
  availableAgents,
  onClose,
  onReassign
}: {
  agent: CrmUserProfile
  leads: Lead[]
  managers: CrmUserProfile[]
  selectedManager: string
  onSelectManager: (value: string) => void
  assignmentMethod: 'random' | 'round_robin'
  onSelectAssignmentMethod: (value: 'random' | 'round_robin') => void
  assignmentType: 'all' | 'specific'
  onSelectAssignmentType: (value: 'all' | 'specific') => void
  selectedAgents: string[]
  onSelectAgents: (value: string[]) => void
  availableAgents: CrmUserProfile[]
  onClose: () => void
  onReassign: () => void
}) {
  const handleAgentToggle = (agentId: string) => {
    if (selectedAgents.includes(agentId)) {
      onSelectAgents(selectedAgents.filter(id => id !== agentId))
    } else {
      onSelectAgents([...selectedAgents, agentId])
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      
      <div
        className="absolute inset-0 backdrop-blur-sm transition-opacity"
        style={{
          backgroundColor: 'var(--color-background-overlay)',
          backdropFilter: 'blur(4px)'
        }}
        onClick={onClose}
        aria-hidden="true"
      />

      
      <div className="relative bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] overflow-hidden">
        
        <div className="bg-gradient-warning px-6 py-4 text-white">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold">Reassign Leads</h2>
              <p className="text-warning-light">Delete {agent.name} and reassign {leads.length} lead{leads.length !== 1 ? 's' : ''} to agents</p>
            </div>
            <button
              onClick={onClose}
              className="text-white hover:text-neutral-300 transition-colors"
            >
              <i className="fas fa-times text-xl"></i>
            </button>
          </div>
        </div>

        
        <div className="p-6 overflow-y-auto max-h-[70vh]">
          <div className="mb-6">
            <p className="text-neutral-700 mb-4">
              The agent <span className="font-semibold text-neutral-900">{agent.name}</span> has {leads.length} lead{leads.length !== 1 ? 's' : ''} assigned.
              You must reassign these leads to agents under a manager before deleting. Select a manager and choose how to distribute the leads.
            </p>

            
            <div className="mb-6">
              <h3 className="text-sm font-semibold text-neutral-700 mb-3">
                <i className="fas fa-list mr-2 text-primary"></i>
                Leads to Reassign ({leads.length})
              </h3>
              <div className="bg-neutral-50 rounded-lg border border-neutral-200 p-4 max-h-48 overflow-y-auto">
                {leads.map((lead) => (
                  <div key={lead.id} className="flex items-center justify-between py-2 border-b border-neutral-200 last:border-b-0">
                    <div className="flex items-center">
                      <div className="w-8 h-8 bg-primary/10 rounded-full flex items-center justify-center mr-3">
                        <i className="fas fa-user text-primary text-sm"></i>
                      </div>
                      <div>
                        <p className="text-sm font-medium text-neutral-900">
                          {lead.full_name || `${lead.first_name || ''} ${lead.last_name || ''}`.trim() || 'Unknown Lead'}
                        </p>
                        <p className="text-xs text-neutral-500">{lead.email || lead.phone || '-'}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            
            <div className="mb-6">
              <h3 className="text-sm font-semibold text-neutral-700 mb-3">
                <i className="fas fa-user-tie mr-2 text-success"></i>
                Select Manager
              </h3>
              {managers.length === 0 ? (
                <div className="bg-warning-light border border-warning rounded-lg p-4">
                  <div className="flex items-center">
                    <i className="fas fa-exclamation-triangle text-warning mr-2"></i>
                    <p className="text-sm text-warning-dark">
                      No managers available. You cannot delete this agent while it has leads assigned.
                    </p>
                  </div>
                </div>
              ) : (
                <select
                  value={selectedManager}
                  onChange={(e) => onSelectManager(e.target.value)}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-warning text-neutral-900"
                >
                  <option value="">Select a manager...</option>
                  {managers.map((mgr) => (
                    <option key={mgr.id} value={mgr.id}>
                      {mgr.name} ({mgr.email})
                    </option>
                  ))}
                </select>
              )}
            </div>

            
            {selectedManager && availableAgents.length > 0 && (
              <div className="mb-6">
                <h3 className="text-sm font-semibold text-neutral-700 mb-3">
                  <i className="fas fa-layer-group mr-2 text-info"></i>
                  Select Distribution Method
                </h3>
                <div className="grid grid-cols-2 gap-4">
                  <button
                    type="button"
                    onClick={() => onSelectAssignmentType('all')}
                    className={`p-4 border-2 rounded-lg transition-all ${assignmentType === 'all'
                      ? 'border-primary bg-primary-50'
                      : 'border-neutral-300 hover:border-neutral-400'
                      }`}
                  >
                    <div className="flex items-center justify-center mb-2">
                      <i className={`fas fa-users text-2xl ${assignmentType === 'all' ? 'text-primary' : 'text-neutral-400'
                        }`}></i>
                    </div>
                    <h4 className="font-semibold text-neutral-900 mb-1">All Agents</h4>
                    <p className="text-xs text-neutral-600">Distribute to all agents under manager</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectAssignmentType('specific')}
                    className={`p-4 border-2 rounded-lg transition-all ${assignmentType === 'specific'
                      ? 'border-primary bg-primary-50'
                      : 'border-neutral-300 hover:border-neutral-400'
                      }`}
                  >
                    <div className="flex items-center justify-center mb-2">
                      <i className={`fas fa-user-check text-2xl ${assignmentType === 'specific' ? 'text-primary' : 'text-neutral-400'
                        }`}></i>
                    </div>
                    <h4 className="font-semibold text-neutral-900 mb-1">Specific Agents</h4>
                    <p className="text-xs text-neutral-600">Choose which agents to assign to</p>
                  </button>
                </div>
              </div>
            )}

            
            {assignmentType === 'specific' && selectedManager && availableAgents.length > 0 && (
              <div className="mb-6">
                <h3 className="text-sm font-semibold text-neutral-700 mb-3">
                  <i className="fas fa-user-friends mr-2 text-primary"></i>
                  Select Agents
                </h3>
                <div className="bg-neutral-50 rounded-lg border border-neutral-200 p-4 max-h-48 overflow-y-auto">
                  {availableAgents.map((agt) => (
                    <label key={agt.id} className="flex items-center py-2 border-b border-neutral-200 last:border-b-0 cursor-pointer hover:bg-neutral-100">
                      <input
                        type="checkbox"
                        checked={selectedAgents.includes(agt.id)}
                        onChange={() => handleAgentToggle(agt.id)}
                        className="rounded border-neutral-300 text-primary focus:ring-primary mr-3"
                      />
                      <div className="flex items-center">
                        <div className="w-8 h-8 bg-primary/10 rounded-full flex items-center justify-center mr-3">
                          <i className="fas fa-user text-primary text-sm"></i>
                        </div>
                        <div>
                          <p className="text-sm font-medium text-neutral-900">{agt.name}</p>
                          <p className="text-xs text-neutral-500">{agt.email}</p>
                        </div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            )}

            
            {assignmentType === 'all' && selectedManager && availableAgents.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold text-neutral-700 mb-3">
                  <i className="fas fa-random mr-2 text-info"></i>
                  Assignment Method
                </h3>
                <div className="grid grid-cols-2 gap-4">
                  <button
                    type="button"
                    onClick={() => onSelectAssignmentMethod('round_robin')}
                    className={`p-4 border-2 rounded-lg transition-all ${assignmentMethod === 'round_robin'
                      ? 'border-primary bg-primary-50'
                      : 'border-neutral-300 hover:border-neutral-400'
                      }`}
                  >
                    <div className="flex items-center justify-center mb-2">
                      <i className={`fas fa-sync-alt text-2xl ${assignmentMethod === 'round_robin' ? 'text-primary' : 'text-neutral-400'
                        }`}></i>
                    </div>
                    <h4 className="font-semibold text-neutral-900 mb-1">Round Robin</h4>
                    <p className="text-xs text-neutral-600">Distribute leads evenly to all agents</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectAssignmentMethod('random')}
                    className={`p-4 border-2 rounded-lg transition-all ${assignmentMethod === 'random'
                      ? 'border-primary bg-primary-50'
                      : 'border-neutral-300 hover:border-neutral-400'
                      }`}
                  >
                    <div className="flex items-center justify-center mb-2">
                      <i className={`fas fa-random text-2xl ${assignmentMethod === 'random' ? 'text-primary' : 'text-neutral-400'
                        }`}></i>
                    </div>
                    <h4 className="font-semibold text-neutral-900 mb-1">Random</h4>
                    <p className="text-xs text-neutral-600">Assign leads randomly to agents</p>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        
        <div className="px-6 py-4 bg-neutral-100 border-t border-neutral-200 flex items-center justify-end space-x-3">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-neutral-500 text-white text-sm font-medium rounded-md hover:bg-neutral-600 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={onReassign}
            disabled={!selectedManager || managers.length === 0 || (assignmentType === 'specific' && selectedAgents.length === 0)}
            className="px-4 py-2 bg-warning text-white text-sm font-medium rounded-md hover:bg-warning-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <i className="fas fa-user-shield mr-2"></i>
            Delete & Reassign
          </button>
        </div>
      </div>
    </div>
  )
}

// View Organization Details Modal Component
function ViewOrganizationDetailsModal({
  organization,
  onClose
}: {
  organization: CrmUserProfile
  onClose: () => void
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 backdrop-blur-sm transition-opacity"
        style={{
          backgroundColor: 'var(--color-background-overlay)',
          backdropFilter: 'blur(4px)'
        }}
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-hidden transform transition-all">
        <div className="bg-gradient-to-r from-primary to-primary-dark px-8 py-6 text-white border-b border-white/10">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-white/20 backdrop-blur-md rounded-xl flex items-center justify-center">
                <i className="fas fa-building text-2xl"></i>
              </div>
              <div>
                <h2 className="text-2xl font-bold">Organization Details</h2>
                <p className="text-primary-100 text-sm opacity-90">Comprehensive view of your organization settings</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors"
            >
              <i className="fas fa-times text-xl"></i>
            </button>
          </div>
        </div>

        <div className="p-8 overflow-y-auto max-h-[70vh] custom-scrollbar">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="space-y-6">
              <section>
                <h3 className="text-xs font-black uppercase tracking-widest text-neutral-400 mb-4 pb-2 border-b border-neutral-100">Contact Information</h3>
                <div className="space-y-4">
                  <div className="flex items-start gap-3">
                    <div className="mt-1 w-8 h-8 rounded-lg bg-primary-50 flex items-center justify-center text-primary flex-shrink-0">
                      <i className="fas fa-user"></i>
                    </div>
                    <div>
                      <p className="text-xs text-neutral-500 font-bold uppercase tracking-tighter">Full Name</p>
                      <p className="text-neutral-800 font-semibold">{organization.name}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <div className="mt-1 w-8 h-8 rounded-lg bg-primary-50 flex items-center justify-center text-primary flex-shrink-0">
                      <i className="fas fa-envelope"></i>
                    </div>
                    <div>
                      <p className="text-xs text-neutral-500 font-bold uppercase tracking-tighter">Email Address</p>
                      <p className="text-neutral-800 font-semibold">{organization.email}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <div className="mt-1 w-8 h-8 rounded-lg bg-primary-50 flex items-center justify-center text-primary flex-shrink-0">
                      <i className="fas fa-phone"></i>
                    </div>
                    <div>
                      <p className="text-xs text-neutral-500 font-bold uppercase tracking-tighter">Phone Number</p>
                      <p className="text-neutral-800 font-semibold">{organization.phone || 'Not provided'}</p>
                    </div>
                  </div>
                </div>
              </section>

              <section>
                <h3 className="text-xs font-black uppercase tracking-widest text-neutral-400 mb-4 pb-2 border-b border-neutral-100">Account Status</h3>
                <div className="bg-neutral-50 p-4 rounded-xl border border-neutral-100">
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-neutral-600 font-bold text-sm">Access Level</span>
                    <span className="px-3 py-1 bg-primary text-white text-[10px] font-black uppercase tracking-widest rounded-lg">Organization</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-neutral-600 font-bold text-sm">System Status</span>
                    <span className={`px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest ${
                      organization.status === 'active' ? 'bg-success-light text-success' : 'bg-error-light text-error'
                    }`}>
                      {organization.status}
                    </span>
                  </div>
                </div>
              </section>
            </div>

            <div className="space-y-6">
              <section>
                <h3 className="text-xs font-black uppercase tracking-widest text-neutral-400 mb-4 pb-2 border-b border-neutral-100">Internal Metadata</h3>
                <div className="space-y-4">
                  <div className="bg-neutral-50 p-4 rounded-xl border border-neutral-100 font-mono text-xs">
                    <p className="text-neutral-500 mb-1">Organization ID:</p>
                    <p className="text-neutral-800 break-all font-bold">{organization.id}</p>
                  </div>
                  <div className="bg-neutral-50 p-4 rounded-xl border border-neutral-100 font-mono text-xs">
                    <p className="text-neutral-500 mb-1">Organization Token:</p>
                    <p className="text-neutral-800 break-all font-bold">{organization.organization_token || 'N/A'}</p>
                  </div>
                </div>
              </section>

              <section>
                <h3 className="text-xs font-black uppercase tracking-widest text-neutral-400 mb-4 pb-2 border-b border-neutral-100">Quick Configuration</h3>
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-100 text-center">
                    <i className="fas fa-key text-primary mb-2"></i>
                    <p className="text-[10px] font-bold text-neutral-600">Secure Auth</p>
                  </div>
                  <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-100 text-center">
                    <i className="fas fa-database text-success mb-2"></i>
                    <p className="text-[10px] font-bold text-neutral-600">Cloud Sync</p>
                  </div>
                </div>
              </section>
            </div>
          </div>
        </div>

        <div className="px-8 py-6 bg-neutral-50 border-t border-neutral-100 flex items-center justify-end">
          <button
            onClick={onClose}
            className="px-8 py-3 bg-primary text-white text-xs font-black uppercase tracking-widest rounded-xl hover:bg-primary-dark transition-all shadow-lg shadow-primary/20 active:scale-95"
          >
            Close Details
          </button>
        </div>
      </div>
    </div>
  )
}


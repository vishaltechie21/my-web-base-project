import React, { useState, useEffect, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { supabase } from '../../../../supabase/lib/supabase'
import Swal from 'sweetalert2'
import { AI_AGENT_TYPE, getAgentType, type CrmUserProfile } from '../../types/user'
import type { Database } from '../../../../supabase/types/database.types'
import { sendLeadAssignmentNotifications, sendUserCreationNotification } from '../../utils/notifications'
import { useProfile } from '../../hooks/useProfile'
import { hasPermission } from '../../utils/permissions'
type Lead = Database['public']['Tables']['leads']['Row']

import { UserService } from '../../services/userService'
import { usePermissions } from '../../components/layout/permissions-context'
import { sanitizeAlphabeticInput, validateNameInput, validateInputLength, validatePasswordLength, MAX_NAME_LENGTH, MAX_EMAIL_LENGTH, MIN_PASSWORD_LENGTH, MAX_PASSWORD_LENGTH } from '../../utils/inputSanitizers'
import Loader from '../../components/Loader'

/**
 * Sanitize email input - removes invalid characters and trims whitespace
 * Allows: letters, numbers, @, ., -, _, +
 */
const sanitizeEmailInput = (value: string): string => {
  // Remove invalid characters (keep only valid email characters)
  const sanitized = value.replace(/[^A-Za-z0-9@._+-]/g, '')
  // Limit to MAX_EMAIL_LENGTH
  return sanitized.slice(0, MAX_EMAIL_LENGTH)
}
import { getRoleBasedRoute } from '../../utils/roleBasedRoutes'
import PasswordInput from '../../components/PasswordInput'
import { formatDate } from '../../utils/dateFormat'
import OrganizationPasswordReset from '../../components/organizations/OrganizationPasswordReset'
import LeadStatusManagement from '../../components/organizations/LeadStatusManagement'
import { OrganizationLeadStatusService } from '../../services/organizationLeadStatusService'

export default function OrganizationDetails() {
  const { id } = useParams<{ id: string }>()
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
  const [agentLeadsToReassign, setAgentLeadsToReassign] = useState<Lead[]>([])
  const [selectedManagerForLeadReassign, setSelectedManagerForLeadReassign] = useState<string>('')
  const [assignmentMethod, setAssignmentMethod] = useState<'random' | 'round_robin'>('round_robin')
  const [assignmentType, setAssignmentType] = useState<'all' | 'specific'>('all')
  const [selectedAgentsForReassign, setSelectedAgentsForReassign] = useState<string[]>([])
  const [availableAgentsForReassign, setAvailableAgentsForReassign] = useState<CrmUserProfile[]>([])
  const [showStatusModal, setShowStatusModal] = useState(false)

  const fetchOrganizationDetails = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)

      // Fetch organization details
      const { data: orgData, error: orgError } = await supabase
        .from('users')
        .select('*')
        .eq('id', id)
        .eq('role', 'organization')
        .single()

      if (orgError) throw orgError
      if (!orgData) throw new Error('Organization not found')

      setOrganization(orgData)

      // Fetch managers
      const { data: managerData, error: managerError } = await supabase
        .from('users')
        .select('*')
        .eq('organization_id', id)
        .eq('role', 'manager')

      if (managerError) throw managerError
      setManagers(managerData || [])

      // Fetch all agents for this organization using organization_id instead of parent_id
      // This ensures we get ALL agents in the organization, regardless of manager assignment
      const { data: agentData, error: agentError } = await supabase
        .from('users')
        .select('*')
        .eq('organization_id', id)
        .eq('role', 'agent')

      if (agentError) throw agentError
      setAllOrganizationAgents(agentData || [])

      console.log('Fetched organization agents:', agentData?.length || 0, agentData)

    } catch (err) {
      console.error('Error fetching organization details:', err)
      setError(err instanceof Error ? err.message : 'Failed to fetch organization details')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    if (id) {
      void fetchOrganizationDetails()
    }
  }, [fetchOrganizationDetails, id])

  const handleBack = () => {
    navigate(getRoleBasedRoute('/organizations', profile?.role))
  }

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
      setAgents(agentData || [])

      // Fetch lead counts for each agent
      await fetchAgentLeadCounts(agentData || [])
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

  const handleCloseAgents = () => {
    setShowAgents(false)
    setSelectedManager(null)
    setAgents([])
    setAgentLeadCounts({})
  }

  // Create Manager - Using Backend API (secure password hashing on backend)
  const handleCreateManager = async (managerData: {
    name: string
    email: string
    password: string
    phone?: string
    agents: Array<{ name: string; email: string; password: string; phone?: string }>
  }) => {
    if (!organization) return

    try {
      const sanitizedAgents = managerData.agents
        .map(agent => ({
          name: agent.name.trim(),
          email: agent.email.trim(),
          password: agent.password.trim(),
          phone: agent.phone || ''
        }))
        .filter(agent => agent.name && agent.email)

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
        const hasAddManagerPermission = await hasPermission(organization, 'add_managers')
        if (!hasAddManagerPermission) {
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
        phone: managerData.phone || '',
        organizationId: organization.id,
        initialAgents: sanitizedAgents.map(agent => ({
          name: agent.name,
          email: agent.email,
          password: agent.password,
          phone: agent.phone || ''
        }))
      })

      if (!result.success || !result.manager) {
        throw new Error(result.error || 'Failed to create manager')
      }

      const insertedManager = result.manager

      // Send notification for manager creation
      if (insertedManager && profile) {
        try {
          await sendUserCreationNotification({
            userId: insertedManager.id,
            userName: managerData.name,
            userEmail: managerData.email,
            userRole: 'manager',
            organizationId: organization.id,
            organizationName: organization.name,
            createdByUserId: profile.id,
            createdByUserName: profile.name,
            parentId: organization.id,
            parentName: organization.name
          })
        } catch (notificationError) {
          console.error('❌ Notification failed but manager creation succeeded:', notificationError)
          // Don't throw - manager creation was successful
        }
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
      console.log('Assigning lead:', leadId, 'to agent:', selectedAgent.id)

      // STEP 1: Get the lead details and check for duplicate assignment
      const { data: leadData, error: leadError } = await supabase
        .from('leads')
        .select('*')
        .eq('id', leadId)
        .single()

      if (leadError) throw leadError

      // Check for duplicate assignment
      if (leadData.assigned_to === selectedAgent.id) {
        // Close modal first
        setShowLeadAssignmentModal(false)
        setSelectedAgent(null)

        // Then show the warning
        await Swal.fire({
          title: 'Already Assigned',
          text: `This lead is already assigned to ${selectedAgent.name}`,
          icon: 'info',
          confirmButtonText: 'OK'
        })

        return
      }

      const { error } = await supabase
        .from('leads')
        .update({ assigned_to: selectedAgent.id })
        .eq('id', leadId)

      console.log('Assignment result:', error)

      if (error) throw error

      // Send notification for lead assignment
      if (leadData && profile) {
        const leadName = leadData.full_name || `${leadData.first_name || ''} ${leadData.last_name || ''}`.trim() || 'Unknown Lead'

        await sendLeadAssignmentNotifications({
          leadId: leadId,
          leadName: leadName,
          assignedToUserId: selectedAgent.id,
          assignedToUserName: selectedAgent.name,
          assignedToUserRole: selectedAgent.role,
          assignedByUserId: profile.id,
          assignedByUserName: profile.name,
          organizationId: organization?.id
        })
      }

      // Update the lead count for this agent
      setAgentLeadCounts(prev => ({
        ...prev,
        [selectedAgent.id]: (prev[selectedAgent.id] || 0) + 1
      }))

      await Swal.fire({
        title: 'Success!',
        text: 'Lead has been assigned successfully.',
        icon: 'success',
        confirmButtonText: 'OK'
      })

      setShowLeadAssignmentModal(false)
      setSelectedAgent(null)
      setLeads([])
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
  // Create Agent - Using Backend API (secure password hashing on backend)
  const handleCreateAgent = async (agentData: { name: string; email: string; password: string; phone?: string; callerdesk_member_id?: string | null; callerdesk_extension?: string | null; agent_type?: 'human' | 'ai' }) => {
    if (!selectedManagerForAgent || !organization) return

    try {
      // Check if user has permission to add agents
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

      // Use backend API - password hashing happens on backend
      const result = await UserService.createAgent({
        name: agentData.name,
        email: agentData.email,
        password: agentData.password,
        phone: agentData.phone || '',
        managerId: selectedManagerForAgent.id,
        organizationId: organization?.id,
        callerdesk_member_id: agentData.callerdesk_member_id,
        callerdesk_extension: agentData.callerdesk_extension,
        agent_type: agentData.agent_type || 'human'
      })


      if (!result.success || !result.agent) {
        throw new Error(result.error || 'Failed to create agent')
      }

      // Refresh agents list if we're currently viewing agents
      if (showAgents && selectedManager) {
        await handleViewAgents(selectedManager)
      }

      // Refresh all organization agents to update counts
      await fetchOrganizationDetails()

      // Success message (show temp password if auto-generated)
      const successMessage = result.tempPassword
        ? `Agent created successfully! Temporary password: ${result.tempPassword}`
        : 'Agent has been created successfully.'

      await Swal.fire({
        title: 'Success!',
        text: successMessage,
        icon: 'success',
        confirmButtonText: 'OK'
      })

      setShowAddAgentModal(false)
      setSelectedManagerForAgent(null)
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
        setAgentsToReassign(agentsData)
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

  // Execute agent deletion after reassignment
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

      // Refresh all organization agents to update counts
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
          .eq('role', 'agent')
          .eq('status', 'active')

        if (error) throw error
        // Filter out the agent being deleted to prevent reassigning leads to the same agent
        const filteredAgents = (agentsData || []).filter(
          agent => agent.id !== agentToDelete?.id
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

  const handleUpdateManager = async (managerData: { name: string; email: string; status: string }) => {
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

  const handleUpdateAgent = async (agentData: { name: string; email: string; status: string; phone?: string; is_available_for_calls?: boolean, preferences?: Record<string, unknown>, callerdesk_member_id?: string | null, callerdesk_extension?: string | null }) => {
    if (!selectedAgentForEdit) return

    try {
      const updateData: Partial<{
        name: string
        email: string
        status: string
        phone?: string
        is_available_for_calls?: boolean
        preferences?: Record<string, unknown>
        callerdesk_member_id?: string | null
        callerdesk_extension?: string | null
      }> = {
        name: agentData.name,
        email: agentData.email,
        status: agentData.status,
        callerdesk_member_id: agentData.callerdesk_member_id,
        callerdesk_extension: agentData.callerdesk_extension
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
        .update(updateData)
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
    return <Loader fullScreen label="Loading organization details..." />
  }

  if (error || !organization) {
    return (
      <div className="min-h-screen bg-neutral-100 flex items-center justify-center">
        <div className="text-center">
          <div className="text-error text-6xl mb-4">
            <i className="fas fa-exclamation-triangle"></i>
          </div>
          <h2 className="text-2xl font-bold text-neutral-800 mb-2">Error</h2>
          <p className="text-neutral-600 mb-6">{error || 'Organization not found'}</p>
          <button
            onClick={handleBack}
            className="px-4 py-2 bg-primary text-white rounded-md hover:bg-primary-dark transition-colors cursor-pointer"
          >
            Back to Organizations
          </button>
        </div>
      </div>
    )
  }

  const totalAgents = allOrganizationAgents.length
  const createdDate = formatDate(organization.created_at)

  return (
    <div className="min-h-screen bg-neutral-100/80">
      {/* Header */}
      <div className="bg-white/95 shadow-[0_8px_24px_rgba(15,23,42,0.08)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center space-x-4">
              <button
                onClick={handleBack}
                className="p-2.5 text-neutral-500 bg-neutral-100 hover:bg-neutral-200 rounded-xl transition-colors cursor-pointer"
              >
                <i className="fas fa-arrow-left text-lg"></i>
              </button>
              <div>
                <h1 className="text-xl font-bold tracking-tight text-neutral-900">{organization.name}</h1>
                <p className="text-sm text-neutral-500">{organization.email}</p>
              </div>
            </div>
            <div className={`px-3 py-1 rounded-full text-sm font-semibold ${organization.status === 'active'
              ? 'bg-success-light/80 text-success'
              : 'bg-error-light/85 text-error'
              }`}>
              {organization.status === 'active' ? 'Active' : 'Suspended'}
            </div>
            <div className="flex items-center space-x-3">
              <button
                onClick={() => setShowStatusModal(true)}
                className="px-4 py-2 bg-primary text-white text-sm font-semibold rounded-xl hover:bg-primary-dark transition-colors cursor-pointer flex items-center shadow-sm"
              >
                <i className="fas fa-tags mr-2"></i>
                Lead Status
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="bg-white/95 rounded-2xl p-6 cursor-pointer shadow-[0_12px_30px_rgba(15,23,42,0.10)] hover:shadow-[0_18px_36px_rgba(5,118,66,0.16)] transition-all duration-200">
            <div className="flex items-center">
              <div className="p-2 bg-primary/12 rounded-xl">
                <i className="fas fa-users text-primary"></i>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-primary">Managers</p>
                <p className="text-2xl font-bold text-primary-dark">{managers.length}</p>
              </div>
            </div>
          </div>

          <div className="bg-white/95 rounded-2xl p-6 cursor-pointer shadow-[0_12px_30px_rgba(15,23,42,0.10)] hover:shadow-[0_18px_36px_rgba(5,118,66,0.16)] transition-all duration-200">
            <div className="flex items-center">
              <div className="p-2 bg-success-light/80 rounded-xl">
                <i className="fas fa-user text-success"></i>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-success">Total Agents</p>
                <p className="text-2xl font-bold text-success-dark">{totalAgents}</p>
              </div>
            </div>
          </div>

          <div className="bg-white/95 rounded-2xl p-6 shadow-[0_12px_30px_rgba(15,23,42,0.10)]">
            <div className="flex items-center">
              <div className="p-2 bg-primary/12 rounded-xl">
                <i className="fas fa-calendar text-primary"></i>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-primary">Created</p>
                <p className="text-sm font-bold text-primary-dark">{createdDate}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Managers Section */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-[1.1rem] font-bold tracking-tight text-neutral-900">
              Managers ({managers.length})
            </h2>
            <button
              onClick={() => setShowAddManagerModal(true)}
              disabled={profile?.role !== 'administrator' && !hasPermissionSync('add_managers')}
              className={`px-4 py-2 text-sm font-semibold rounded-xl transition-all duration-200 ${profile?.role === 'administrator' || hasPermissionSync('add_managers')
                ? 'bg-primary text-white hover:bg-primary-dark shadow-sm cursor-pointer'
                : 'bg-neutral-200 text-neutral-400 cursor-not-allowed opacity-60'
                }`}
            >
              <i className="fas fa-plus mr-2"></i>
              Add Manager
            </button>
          </div>

          {managers.length === 0 ? (
            <div className="text-center py-12 bg-white rounded-2xl shadow-[0_12px_30px_rgba(15,23,42,0.10)]">
              <i className="fas fa-users text-neutral-300 text-4xl mb-4"></i>
              <p className="text-neutral-500">No managers found</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {managers.map((manager) => (
                <div key={manager.id} className="bg-white rounded-2xl shadow-[0_12px_30px_rgba(15,23,42,0.10)] hover:shadow-[0_18px_36px_rgba(5,118,66,0.16)] transition-all duration-200">
                  <div className="p-6">
                    {/* Header */}
                    <div className="flex items-start justify-between gap-3 mb-4">
                      <div className="flex items-center space-x-3 min-w-0">
                        <div className="w-12 h-12 bg-primary/85 rounded-full flex items-center justify-center">
                          <span className="text-white font-bold text-lg">
                            {manager.name.split(' ').map(n => n[0]).join('').toUpperCase()}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-semibold text-neutral-800 truncate" title={manager.name}>{manager.name}</h3>
                          <p className="text-sm text-neutral-500 truncate" title={manager.email}>{manager.email}</p>
                        </div>
                      </div>
                      <span className={`flex-shrink-0 self-start px-2.5 py-1 text-xs font-semibold rounded-full ${manager.status === 'active'
                        ? 'bg-success-light/80 text-success'
                        : 'bg-error-light/85 text-error'
                        }`}>
                        <div className={`w-2 h-2 rounded-full mr-1 inline-block ${manager.status === 'active' ? 'bg-success' : 'bg-error'
                          }`}></div>
                        {manager.status}
                      </span>
                    </div>

                    {/* Stats */}
                    <div className="mb-4">
                      <div className="text-center p-3 bg-neutral-100 rounded-xl">
                        <div className="text-lg font-bold text-neutral-800">
                          {allOrganizationAgents.filter(agent => agent.parent_id === manager.id).length}
                        </div>
                        <div className="text-sm text-neutral-500">Agents</div>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => handleViewAgents(manager)}
                        className="flex-1 px-3 py-2 text-xs font-semibold text-primary bg-primary-100/80 rounded-xl hover:bg-primary-100 transition-colors cursor-pointer"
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
                        className={`flex-1 px-3 py-2 text-xs font-semibold rounded-xl transition-colors ${profile?.role === 'administrator' || hasPermissionSync('add_agents')
                          ? 'text-success bg-success-light hover:bg-success-light/80 cursor-pointer'
                          : 'bg-neutral-200 text-neutral-400 cursor-not-allowed opacity-60'
                          }`}
                      >
                        <i className="fas fa-plus mr-1"></i>
                        Add Agent
                      </button>
                      <button
                        onClick={() => handleEditManager(manager)}
                        className="flex-1 px-3 py-2 text-xs font-semibold text-info bg-info-light rounded-xl hover:bg-info-light/80 transition-colors cursor-pointer"
                      >
                        <i className="fas fa-edit mr-1"></i>
                        Edit
                      </button>
                      <button
                        onClick={() => handleDeleteManager(manager)}
                        className="px-3 py-2 text-error bg-error-light/60 hover:bg-error-light rounded-xl transition-colors cursor-pointer"
                      >
                        <i className="fas fa-trash"></i>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Agents Section - Only show when a manager is selected */}
        {showAgents && selectedManager && (
          <div className="mb-8">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center space-x-4">
                <button
                  onClick={handleCloseAgents}
                  className="p-2.5 text-neutral-500 bg-neutral-100 hover:bg-neutral-200 rounded-xl transition-colors cursor-pointer"
                >
                  <i className="fas fa-arrow-left text-lg"></i>
                </button>
                <div>
                  <h2 className="text-[1.1rem] font-bold tracking-tight text-neutral-900">
                    Agents under {selectedManager.name} ({agents.length})
                  </h2>
                  <p className="text-sm text-neutral-500">{selectedManager.email}</p>
                </div>
              </div>
            </div>

            {agents.length === 0 ? (
              <div className="text-center py-12 bg-white rounded-2xl shadow-[0_12px_30px_rgba(15,23,42,0.10)]">
                <i className="fas fa-user text-neutral-300 text-4xl mb-4"></i>
                <p className="text-neutral-500">No agents found</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {agents.map((agent) => (
                  (() => {
                    const resolvedAgentType = getAgentType(agent)
                    const isAIAgent = resolvedAgentType === AI_AGENT_TYPE
                    return (
                  <div key={agent.id} className={`relative overflow-hidden bg-white rounded-lg shadow-lg border hover:shadow-xl transition-shadow duration-200 ${isAIAgent ? 'border-primary/40 ring-2 ring-primary/10 bg-gradient-to-br from-primary/5 via-white to-info/5' : ''}`}>
                    {isAIAgent && (
                      <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-primary via-info to-primary"></div>
                    )}
                    <div className="p-6">
                      {/* Header */}
                      <div className="flex items-start justify-between gap-3 mb-4">
                        <div className="flex items-center space-x-3 min-w-0">
                          <div className={`w-12 h-12 rounded-full flex items-center justify-center ${isAIAgent ? 'bg-gradient-to-br from-primary to-info text-white shadow-lg shadow-primary/20' : 'bg-success'}`}>
                            <span className="text-white font-bold text-lg">
                              {agent.name.split(' ').map(n => n[0]).join('').toUpperCase()}
                            </span>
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
                          </div>
                        </div>
                        <span className={`flex-shrink-0 self-start px-2.5 py-1 text-xs font-semibold rounded-full ${agent.status === 'active'
                          ? 'bg-success-light/80 text-success'
                          : 'bg-error-light/85 text-error'
                          }`}>
                          <div className={`w-2 h-2 rounded-full mr-1 inline-block ${agent.status === 'active' ? 'bg-success' : 'bg-error'
                            }`}></div>
                          {agent.status}
                        </span>
                      </div>

                      {/* Stats */}
                      <div className="mb-4">
                        <div className={`text-center p-3 rounded-lg border ${isAIAgent ? 'bg-primary/5 border-primary/10' : 'bg-neutral-50 border-neutral-200'}`}>
                          <div className="text-lg font-bold text-neutral-800">{agentLeadCounts[agent.id] || 0}</div>
                          <div className="text-sm text-neutral-500">Leads</div>
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex flex-wrap gap-2">
                        <button
                          onClick={() => handleEditAgent(agent)}
                          className="flex-1 px-3 py-2 text-xs font-semibold text-info bg-info-light rounded-xl hover:bg-info-light/80 transition-colors cursor-pointer"
                        >
                          <i className="fas fa-edit mr-1"></i>
                          Edit
                        </button>
                        {/* Hide Assign Lead button for administrators */}
                        {profile?.role !== 'administrator' && (
                          <button
                            onClick={() => handleAssignLead(agent)}
                            className="flex-1 px-3 py-2 text-xs font-semibold text-warning bg-warning-light rounded-xl hover:bg-warning-light/80 transition-colors cursor-pointer"
                          >
                            <i className="fas fa-tasks mr-1"></i>
                            Assign Lead
                          </button>
                        )}
                        <button
                          onClick={() => handleDeleteAgent(agent)}
                          className="px-3 py-2 text-error bg-error-light/60 hover:bg-error-light rounded-xl transition-colors cursor-pointer"
                        >
                          <i className="fas fa-trash"></i>
                        </button>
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

        {/* Footer */}
        <div className="mt-8 text-center text-sm text-neutral-500">
          Organization created on {createdDate}
        </div>
      </div>

      {/* Add Manager Modal */}
      {showAddManagerModal && (
        <AddManagerModal
          onClose={() => setShowAddManagerModal(false)}
          onCreateManager={handleCreateManager}
        />
      )}

      {/* Add Agent Modal */}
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

      {showStatusModal && organization && (
        <LeadStatusManagement
          organization={organization}
          onClose={() => setShowStatusModal(false)}
          onUpdateStatuses={async (orgId, statuses) => {
            try {
              await OrganizationLeadStatusService.saveOrganizationStatuses(orgId, statuses)
              await fetchOrganizationDetails()
              await Swal.fire({
                title: 'Success!',
                text: 'Lead statuses have been updated successfully.',
                icon: 'success',
                timer: 2000,
                showConfirmButton: false
              })
            } catch (err) {
              console.error('Error updating statuses:', err)
              await Swal.fire({
                title: 'Error!',
                text: err instanceof Error ? err.message : 'Failed to update statuses',
                icon: 'error',
                confirmButtonText: 'OK'
              })
            }
          }}
        />
      )}

      {/* Edit Manager Modal */}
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

      {/* Edit Agent Modal */}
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

      {/* Lead Assignment Modal */}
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

      {/* Reassign Manager Agents Modal */}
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

      {/* Reassign Agent Leads Modal */}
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
  onUpdate: (data: { name: string; email: string; status: string }) => void
}) {
  const [formData, setFormData] = useState({
    name: manager.name,
    email: manager.email,
    status: manager.status
  })
  const [loading, setLoading] = useState(false)
  const [managerNameError, setManagerNameError] = useState<string | null>(null)
  const [managerEmailError, setManagerEmailError] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    try {
      await onUpdate(formData)
    } finally {
      setLoading(false)
    }
  }

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }))
    if (field === 'name') {
      const error = validateNameInput(value)
      setManagerNameError(error)
    }
    if (field === 'email') {
      const error = validateInputLength(value, 'email')
      setManagerEmailError(error)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 backdrop-blur-sm transition-opacity"
        style={{
          backgroundColor: 'var(--color-background-overlay)',
          backdropFilter: 'blur(4px)'
        }}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal */}
      <div className="relative bg-white rounded-2xl shadow-[0_20px_44px_rgba(15,23,42,0.18)] max-w-md w-full max-h-[90vh] flex flex-col transform transition-all">
        {/* Header */}
        <div className="bg-gradient-primary px-6 py-4 text-white">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold">Edit Manager</h2>
            <button
              onClick={onClose}
              className="text-white hover:text-neutral-300 transition-colors"
            >
              <i className="fas fa-times text-xl"></i>
            </button>
          </div>
        </div>

        {/* Content */}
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
              className={`w-full px-3 py-2.5 rounded-xl bg-neutral-50 focus:outline-none focus:ring-0 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.08)] ${managerNameError
                ? 'shadow-[inset_0_0_0_1px_rgba(239,68,68,0.55)]'
                : ''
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
              onChange={(e) => handleInputChange("email", sanitizeEmailInput(e.target.value))}
              maxLength={MAX_EMAIL_LENGTH}
              className={`w-full px-3 py-2.5 rounded-xl bg-neutral-50 focus:outline-none focus:ring-0 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.08)] ${managerEmailError
                ? 'shadow-[inset_0_0_0_1px_rgba(239,68,68,0.55)]'
                : ''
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
              Status
            </label>
            <select
              value={formData.status}
              onChange={(e) => handleInputChange("status", e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-neutral-50 focus:outline-none focus:ring-0 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.08)]"
            >
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>

          <OrganizationPasswordReset organization={manager} />

          {/* Footer */}
          <div className="flex items-center justify-end space-x-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-semibold rounded-xl bg-neutral-200 text-neutral-700 hover:bg-neutral-300 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 text-sm font-semibold rounded-xl bg-primary text-white hover:bg-primary-dark transition-colors disabled:opacity-50"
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
  onUpdate: (data: { name: string; email: string; status: string; phone?: string; is_available_for_calls?: boolean; preferences?: Record<string, unknown>; callerdesk_member_id?: string | null; callerdesk_extension?: string | null }) => void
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
  const [agentNameError, setAgentNameError] = useState<string | null>(null)
  const [agentEmailError, setAgentEmailError] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    try {
      await onUpdate({
        name: formData.name,
        email: formData.email,
        status: formData.status,
        phone: formData.phone,
        is_available_for_calls: formData.is_available_for_calls,
        preferences: {
          ...agent.preferences,
          is_available_for_callerdesk: formData.is_available_for_callerdesk,
          ...(isAiAgent ? { ai_calling_provider: formData.ai_calling_provider } : {})
        },
        callerdesk_member_id: formData.callerdesk_member_id || null
      })
    } finally {
      setLoading(false)
    }
  }

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }))
    if (field === 'name') {
      const error = validateNameInput(value)
      setAgentNameError(error)
    }
    if (field === 'email') {
      const error = validateInputLength(value, 'email')
      setAgentEmailError(error)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 backdrop-blur-sm transition-opacity"
        style={{
          backgroundColor: 'var(--color-background-overlay)',
          backdropFilter: 'blur(4px)'
        }}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal */}
      <div className="relative bg-white rounded-2xl shadow-[0_20px_44px_rgba(15,23,42,0.18)] max-w-md w-full max-h-[90vh] flex flex-col transform transition-all">
        {/* Header */}
        <div className="bg-gradient-success px-6 py-4 text-white">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold">Edit Agent</h2>
            <button
              onClick={onClose}
              className="text-white hover:text-neutral-300 transition-colors"
            >
              <i className="fas fa-times text-xl"></i>
            </button>
          </div>
        </div>

        {/* Content */}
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
              className={`w-full px-3 py-2.5 rounded-xl bg-neutral-50 focus:outline-none focus:ring-0 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.08)] ${agentNameError
                ? 'shadow-[inset_0_0_0_1px_rgba(239,68,68,0.55)]'
                : ''
                }`}
              required
            />
            {agentNameError && (
              <p className="mt-1 text-xs text-error" role="alert">
                {agentNameError}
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
              onChange={(e) => handleInputChange("email", sanitizeEmailInput(e.target.value))}
              maxLength={MAX_EMAIL_LENGTH}
              className={`w-full px-3 py-2.5 rounded-xl bg-neutral-50 focus:outline-none focus:ring-0 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.08)] ${agentEmailError
                ? 'shadow-[inset_0_0_0_1px_rgba(239,68,68,0.55)]'
                : ''
                }`}
              required
            />
            {agentEmailError && (
              <p className="mt-1 text-xs text-error" role="alert">
                {agentEmailError}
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
              className="w-full px-3 py-2.5 rounded-xl bg-neutral-50 focus:outline-none focus:ring-0 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.08)]"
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
            <input
              type="tel"
              value={formData.phone}
              onChange={(e) => handleInputChange("phone", e.target.value)}
              placeholder="+917965082456"
              className="w-full px-3 py-2.5 rounded-xl bg-neutral-50 focus:outline-none focus:ring-0 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.08)]"
            />
            <p className="text-xs text-neutral-500 mt-1">
              Agent's phone number for receiving calls
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-neutral-600 mb-1">
                Member ID (CallerDesk)
              </label>
              <input
                type="text"
                value={formData.callerdesk_member_id}
                onChange={(e) => handleInputChange("callerdesk_member_id", e.target.value)}
                placeholder="e.g. 12345"
                className="w-full px-3 py-2.5 rounded-xl bg-neutral-50 focus:outline-none focus:ring-0 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.08)]"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-neutral-600 mb-1">
                Extension (CallerDesk)
              </label>
              <input
                type="text"
                value={formData.callerdesk_extension}
                onChange={(e) => handleInputChange("callerdesk_extension", e.target.value)}
                placeholder="e.g. *101"
                className="w-full px-3 py-2.5 rounded-xl bg-neutral-50 focus:outline-none focus:ring-0 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.08)]"
              />
            </div>
          </div>

          <div>
            <label className="flex items-center space-x-2">
              <input
                type="checkbox"
                checked={formData.is_available_for_calls}
                onChange={(e) => setFormData(prev => ({ ...prev, is_available_for_calls: e.target.checked }))}
                className="rounded border-neutral-300 text-success focus:ring-0"
              />
              <span className="text-sm font-medium text-neutral-600">
                <i className="fas fa-phone-alt text-primary mr-2"></i>
                Available for Tata Tele Services
              </span>
            </label>
            <p className="text-xs text-neutral-500 mt-1">
              Enable this agent to receive calls via Tata Tele Services
            </p>
          </div>

          <div>
            <label className="flex items-center space-x-2">
              <input
                type="checkbox"
                checked={!!formData.is_available_for_callerdesk}
                onChange={(e) => setFormData(prev => ({ ...prev, is_available_for_callerdesk: e.target.checked }))}
                className="rounded border-neutral-300 text-success focus:ring-0"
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

          {/* Footer */}
          <div className="flex items-center justify-end space-x-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-semibold rounded-xl bg-neutral-200 text-neutral-700 hover:bg-neutral-300 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 text-sm font-semibold rounded-xl bg-success text-white hover:bg-success-dark transition-colors disabled:opacity-50"
            >
              {loading ? "Updating..." : "Update User"}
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
  onCreateAgent: (data: { name: string; email: string; password: string; phone?: string; callerdesk_member_id?: string | null; agent_type?: 'human' | 'ai' }) => void
}) {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    phone: '',
    callerdesk_member_id: '',
    agent_type: 'human' as 'human' | 'ai'
  })
  const [loading, setLoading] = useState(false)
  const [agentNameError, setAgentNameError] = useState<string | null>(null)
  const [agentEmailError, setAgentEmailError] = useState<string | null>(null)
  const [agentPasswordError, setAgentPasswordError] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    try {
      await onCreateAgent(formData)
    } finally {
      setLoading(false)
    }
  }

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }))
    if (field === 'name') {
      const error = validateNameInput(value)
      setAgentNameError(error)
    }
    if (field === 'email') {
      const error = validateInputLength(value, 'email')
      setAgentEmailError(error)
    }
    if (field === 'password') {
      const error = validatePasswordLength(value)
      setAgentPasswordError(error)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 backdrop-blur-sm transition-opacity"
        style={{
          backgroundColor: 'var(--color-background-overlay)',
          backdropFilter: 'blur(4px)'
        }}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal */}
      <div className="relative bg-white rounded-2xl shadow-[0_20px_44px_rgba(15,23,42,0.18)] max-w-md w-full max-h-[90vh] flex flex-col transform transition-all">
        {/* Header */}
        <div className="bg-gradient-primary px-6 py-4 text-white">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold">Add Agent</h2>
              <p className="text-primary-light">Adding agent under {manager.name}</p>
            </div>
            <button
              onClick={onClose}
              className="text-white hover:text-neutral-300 transition-colors"
            >
              <i className="fas fa-times text-xl"></i>
            </button>
          </div>
        </div>

        {/* Content */}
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
                <div className="text-xs mt-1">Normal login and manual calling.</div>
              </button>
              <button
                type="button"
                onClick={() => setFormData(prev => ({ ...prev, agent_type: 'ai', phone: '', callerdesk_member_id: '' }))}
                className={`rounded-lg border px-4 py-3 text-left transition-colors ${formData.agent_type === 'ai'
                  ? 'border-primary bg-primary/5 text-primary'
                  : 'border-neutral-300 text-neutral-600 hover:border-primary/40'
                  }`}
              >
                <div className="font-semibold">AI Agent</div>
                <div className="text-xs mt-1">AI outbound calls use this agent name.</div>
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
              className={`w-full px-3 py-2.5 rounded-xl bg-neutral-50 focus:outline-none focus:ring-0 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.08)] ${agentNameError
                ? 'shadow-[inset_0_0_0_1px_rgba(239,68,68,0.55)]'
                : ''
                }`}
              required
            />
            {agentNameError && (
              <p className="mt-1 text-xs text-error" role="alert">
                {agentNameError}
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
              onChange={(e) => handleInputChange("email", sanitizeEmailInput(e.target.value))}
              maxLength={MAX_EMAIL_LENGTH}
              className={`w-full px-3 py-2.5 rounded-xl bg-neutral-50 focus:outline-none focus:ring-0 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.08)] ${agentEmailError
                ? 'shadow-[inset_0_0_0_1px_rgba(239,68,68,0.55)]'
                : ''
                }`}
              required
            />
            {agentEmailError && (
              <p className="mt-1 text-xs text-error" role="alert">
                {agentEmailError}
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
              className={`w-full px-3 py-2.5 rounded-xl bg-neutral-50 focus:outline-none focus:ring-0 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.08)] ${agentPasswordError
                ? 'shadow-[inset_0_0_0_1px_rgba(239,68,68,0.55)]'
                : ''
                }`}
              required
            />
            {agentPasswordError && (
              <p className="mt-1 text-xs text-error" role="alert">
                {agentPasswordError}
              </p>
            )}
          </div>

          {formData.agent_type === 'human' && (
          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-1">
              <i className="fas fa-phone text-primary mr-2"></i>
              Mobile Number
            </label>
            <input
              type="tel"
              value={formData.phone}
              onChange={(e) => handleInputChange("phone", e.target.value)}
              placeholder="+91..."
              className="w-full px-3 py-2.5 rounded-xl bg-neutral-50 focus:outline-none focus:ring-0 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.08)]"
              required
            />
            <p className="text-xs text-neutral-500 mt-1">
              Enter up to 10 digits.
            </p>
          </div>
          )}

          {formData.agent_type === 'human' && (
          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-1">
              Member ID (CallerDesk)
            </label>
            <input
              type="text"
              value={formData.callerdesk_member_id}
              onChange={(e) => handleInputChange("callerdesk_member_id", e.target.value)}
              placeholder="Enter CallerDesk Member ID"
              className="w-full px-3 py-2.5 rounded-xl bg-neutral-50 focus:outline-none focus:ring-0 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.08)]"
            />
          </div>
          )}

          {/* Footer */}
          <div className="flex items-center justify-end space-x-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-semibold rounded-xl bg-neutral-200 text-neutral-700 hover:bg-neutral-300 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 text-sm font-semibold rounded-xl bg-primary text-white hover:bg-primary-dark transition-colors disabled:opacity-50"
            >
              {loading ? "Creating..." : "Create Agent"}
            </button>
          </div>
        </form>
      </div>
    </div>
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
    agents: Array<{ name: string; email: string; password: string }>
  }) => void
}) {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: ''
  })
  const [agents, setAgents] = useState<Array<{ name: string; email: string; password: string }>>([
    { name: '', email: '', password: '' }
  ])
  const [loading, setLoading] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [managerNameError, setManagerNameError] = useState<string | null>(null)
  const [agentNameErrors, setAgentNameErrors] = useState<Record<number, string | null>>({})
  const [managerEmailError, setManagerEmailError] = useState<string | null>(null)
  const [managerPasswordError, setManagerPasswordError] = useState<string | null>(null)
  const [agentEmailErrors, setAgentEmailErrors] = useState<Record<number, string | null>>({})
  const [agentPasswordErrors, setAgentPasswordErrors] = useState<Record<number, string | null>>({})

  const handleAgentChange = (index: number, field: 'name' | 'email' | 'password', value: string, originalValue?: string) => {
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
      const error = validateInputLength(value, 'email')
      setAgentEmailErrors(prev => ({ ...prev, [index]: error }))
    }
    if (field === 'password') {
      const error = validatePasswordLength(value)
      setAgentPasswordErrors(prev => ({ ...prev, [index]: error }))
    }
  }

  const handleAddAgent = () => {
    setAgents(prevAgents => [...prevAgents, { name: '', email: '', password: '' }])
  }

  const handleRemoveAgent = (index: number) => {
    setAgents(prevAgents => {
      if (prevAgents.length === 1) {
        return prevAgents
      }
      return prevAgents.filter((_, agentIndex) => agentIndex !== index)
    })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    const sanitizedAgents = agents
      .map(agent => ({
        name: agent.name.trim(),
        email: agent.email.trim(),
        password: agent.password.trim()
      }))
      .filter(agent => agent.name && agent.email)
      .map(agent => ({
        name: agent.name,
        email: agent.email,
        password: agent.password
      }))

    if (sanitizedAgents.length === 0) {
      setFormError('Please add at least one agent before creating a manager.')
      return
    }

    const invalidAgent = sanitizedAgents.find(agent => validatePasswordLength(agent.password) !== null)
    if (invalidAgent) {
      setFormError(validatePasswordLength(invalidAgent.password) ?? 'Agent passwords must be between 8 and 16 characters.')
      return
    }

    setFormError(null)
    setLoading(true)

    try {
      await onCreateManager({
        name: formData.name.trim(),
        email: formData.email.trim(),
        password: formData.password,
        agents: sanitizedAgents
      })
    } finally {
      setLoading(false)
    }
  }

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }))
    if (field === 'name') {
      const error = validateNameInput(value)
      setManagerNameError(error)
    }
    if (field === 'email') {
      const error = validateInputLength(value, 'email')
      setManagerEmailError(error)
    }
    if (field === 'password') {
      const error = validatePasswordLength(value)
      setManagerPasswordError(error)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 backdrop-blur-sm transition-opacity"
        style={{
          backgroundColor: 'var(--color-background-overlay)',
          backdropFilter: 'blur(4px)'
        }}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal */}
      <div className="relative bg-white rounded-2xl shadow-[0_20px_44px_rgba(15,23,42,0.18)] max-w-md w-full transform transition-all">
        {/* Header */}
        <div className="bg-gradient-success px-6 py-4 text-white">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold">Add Manager</h2>
            <button
              onClick={onClose}
              className="text-white hover:text-neutral-300 transition-colors"
            >
              <i className="fas fa-times text-xl"></i>
            </button>
          </div>
        </div>

        {/* Content */}
        <form onSubmit={handleSubmit} className="flex flex-col max-h-[80vh]">
          <div className="p-6 space-y-4 overflow-y-auto">
            <div>
              <label className="block text-sm font-medium text-neutral-600 mb-1">
                Name
              </label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => handleInputChange('name', sanitizeAlphabeticInput(e.target.value))}
                maxLength={MAX_NAME_LENGTH}
                className={`w-full px-3 py-2.5 rounded-xl bg-neutral-50 focus:outline-none focus:ring-0 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.08)] ${managerNameError
                  ? 'shadow-[inset_0_0_0_1px_rgba(239,68,68,0.55)]'
                  : ''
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
                className={`w-full px-3 py-2.5 rounded-xl bg-neutral-50 focus:outline-none focus:ring-0 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.08)] ${managerEmailError
                  ? 'shadow-[inset_0_0_0_1px_rgba(239,68,68,0.55)]'
                  : ''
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
                className={`w-full px-3 py-2.5 rounded-xl bg-neutral-50 focus:outline-none focus:ring-0 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.08)] ${managerPasswordError
                  ? 'shadow-[inset_0_0_0_1px_rgba(239,68,68,0.55)]'
                  : ''
                  }`}
                required
              />
              {managerPasswordError && (
                <p className="mt-1 text-xs text-error" role="alert">
                  {managerPasswordError}
                </p>
              )}
            </div>

            <div className="space-y-4 pb-2">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-neutral-800">Agents</h3>
                <button
                  type="button"
                  onClick={handleAddAgent}
                  className="inline-flex items-center px-3 py-2 bg-primary text-white text-sm font-semibold rounded-xl hover:bg-primary-dark transition-colors"
                >
                  <i className="fas fa-plus mr-2"></i>
                  Add Agent
                </button>
              </div>

              {agents.map((agent, index) => (
                <div key={`agent-${index}`} className="rounded-xl p-4 space-y-3 bg-neutral-50 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.08)]">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-semibold text-neutral-700">Agent {index + 1}</h4>
                    {agents.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveAgent(index)}
                        className="text-sm text-error hover:text-error-dark transition-colors"
                      >
                        Remove
                      </button>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-neutral-600 mb-1">
                      Name
                    </label>
                    <input
                      type="text"
                      value={agent.name}
                      onChange={(event) => handleAgentChange(index, 'name', sanitizeAlphabeticInput(event.target.value))}
                      maxLength={MAX_NAME_LENGTH}
                      className={`w-full px-3 py-2.5 rounded-xl bg-white focus:outline-none focus:ring-0 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.08)] ${agentNameErrors[index]
                        ? 'shadow-[inset_0_0_0_1px_rgba(239,68,68,0.55)]'
                        : ''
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
                      className={`w-full px-3 py-2.5 rounded-xl bg-white focus:outline-none focus:ring-0 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.08)] ${agentEmailErrors[index]
                        ? 'shadow-[inset_0_0_0_1px_rgba(239,68,68,0.55)]'
                        : ''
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
                      className={`w-full px-3 py-2.5 rounded-xl bg-white focus:outline-none focus:ring-0 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.08)] ${agentPasswordErrors[index]
                        ? 'shadow-[inset_0_0_0_1px_rgba(239,68,68,0.55)]'
                        : ''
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
                </div>
              ))}

              {formError && (
                <p className="text-sm text-error">{formError}</p>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end space-x-3 px-6 py-4 border-t border-neutral-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-semibold rounded-xl bg-neutral-200 text-neutral-700 hover:bg-neutral-300 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 text-sm font-semibold rounded-xl bg-success text-white hover:bg-success-dark transition-colors disabled:opacity-50"
            >
              {loading ? 'Creating...' : 'Create Manager'}
            </button>
          </div>
        </form>
      </div>
    </div>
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
    <div className="fixed inset-0 bg-neutral-900 bg-opacity-75 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-2xl shadow-[0_20px_44px_rgba(15,23,42,0.18)] max-w-2xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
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

        {/* Content */}
        <div className="p-6 overflow-y-auto flex-1 min-h-0">
          {leads.length === 0 ? (
            <div className="text-center py-12">
              <i className="fas fa-tasks text-neutral-300 text-4xl mb-4"></i>
              <p className="text-neutral-500">No unassigned leads available</p>
            </div>
          ) : (
            <div className="space-y-4">
              {leads.map((lead) => (
                <div key={lead.id} className="rounded-xl p-4 bg-neutral-50 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.08)] hover:bg-neutral-100 transition-colors">
                  <div className="flex items-center justify-between">
                    <div className="flex-1">
                      <h3 className="font-semibold text-neutral-800">{lead.full_name || lead.first_name || lead.last_name || 'Unnamed Lead'}</h3>
                      <p className="text-sm text-neutral-500">{lead.email || 'No email'}</p>
                      <p className="text-sm text-neutral-500">{lead.phone || lead.mobile || 'No phone'}</p>
                      <p className="text-sm text-neutral-500">{lead.company || 'No company'}</p>
                    </div>
                    <button
                      onClick={() => onAssignLead(lead.id)}
                      className="px-4 py-2 bg-warning text-white text-sm font-semibold rounded-xl hover:bg-warning-dark transition-colors"
                    >
                      Assign
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-neutral-100 border-t border-neutral-200 flex items-center justify-end flex-shrink-0">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-semibold rounded-xl bg-neutral-200 text-neutral-700 hover:bg-neutral-300 transition-colors"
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
      {/* Backdrop */}
      <div
        className="absolute inset-0 backdrop-blur-sm transition-opacity"
        style={{
          backgroundColor: 'var(--color-background-overlay)',
          backdropFilter: 'blur(4px)'
        }}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal */}
      <div className="relative bg-white rounded-2xl shadow-[0_20px_44px_rgba(15,23,42,0.18)] max-w-2xl w-full max-h-[90vh] overflow-hidden">
        {/* Header */}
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

        {/* Content */}
        <div className="p-6 overflow-y-auto max-h-[70vh]">
          <div className="mb-6">
            <p className="text-neutral-700 mb-4">
              The manager <span className="font-semibold text-neutral-900">{manager.name}</span> has {agents.length} agent{agents.length !== 1 ? 's' : ''} assigned.
              You must reassign these agents to another manager before deleting. Leads assigned to these agents will move with them.
            </p>

            {/* Agents List */}
            <div className="mb-6">
              <h3 className="text-sm font-semibold text-neutral-700 mb-3">
                <i className="fas fa-users mr-2 text-primary"></i>
                Agents to Reassign ({agents.length})
              </h3>
              <div className="bg-neutral-50 rounded-xl p-4 max-h-48 overflow-y-auto shadow-[inset_0_0_0_1px_rgba(15,23,42,0.08)]">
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

            {/* Manager Selection */}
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
                  className="w-full px-3 py-2.5 rounded-xl bg-neutral-50 focus:outline-none focus:ring-0 text-neutral-900 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.08)]"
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

        {/* Footer */}
        <div className="px-6 py-4 bg-neutral-100 border-t border-neutral-200 flex items-center justify-end space-x-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-semibold rounded-xl bg-neutral-200 text-neutral-700 hover:bg-neutral-300 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={onReassign}
            disabled={!selectedManager || managers.length === 0}
            className="px-4 py-2 bg-warning text-white text-sm font-semibold rounded-xl hover:bg-warning-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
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
      {/* Backdrop */}
      <div
        className="absolute inset-0 backdrop-blur-sm transition-opacity"
        style={{
          backgroundColor: 'var(--color-background-overlay)',
          backdropFilter: 'blur(4px)'
        }}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal */}
      <div className="relative bg-white rounded-2xl shadow-[0_20px_44px_rgba(15,23,42,0.18)] max-w-4xl w-full max-h-[90vh] overflow-hidden">
        {/* Header */}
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

        {/* Content */}
        <div className="p-6 overflow-y-auto max-h-[70vh]">
          <div className="mb-6">
            <p className="text-neutral-700 mb-4">
              The agent <span className="font-semibold text-neutral-900">{agent.name}</span> has {leads.length} lead{leads.length !== 1 ? 's' : ''} assigned.
              You must reassign these leads to agents under a manager before deleting. Select a manager and choose how to distribute the leads.
            </p>

            {/* Leads List */}
            <div className="mb-6">
              <h3 className="text-sm font-semibold text-neutral-700 mb-3">
                <i className="fas fa-list mr-2 text-primary"></i>
                Leads to Reassign ({leads.length})
              </h3>
              <div className="bg-neutral-50 rounded-xl p-4 max-h-48 overflow-y-auto shadow-[inset_0_0_0_1px_rgba(15,23,42,0.08)]">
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

            {/* Manager Selection */}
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
                  className="w-full px-3 py-2.5 rounded-xl bg-neutral-50 focus:outline-none focus:ring-0 text-neutral-900 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.08)]"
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

            {/* Assignment Type Selection */}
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
                    className={`p-4 border-2 rounded-xl transition-all ${assignmentType === 'all'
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
                    className={`p-4 border-2 rounded-xl transition-all ${assignmentType === 'specific'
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

            {/* Agent Selection for Specific Assignment */}
            {assignmentType === 'specific' && selectedManager && availableAgents.length > 0 && (
              <div className="mb-6">
                <h3 className="text-sm font-semibold text-neutral-700 mb-3">
                  <i className="fas fa-user-friends mr-2 text-primary"></i>
                  Select Agents
                </h3>
                <div className="bg-neutral-50 rounded-xl p-4 max-h-48 overflow-y-auto shadow-[inset_0_0_0_1px_rgba(15,23,42,0.08)]">
                  {availableAgents.map((agt) => (
                    <label key={agt.id} className="flex items-center py-2 border-b border-neutral-200 last:border-b-0 cursor-pointer hover:bg-neutral-100">
                      <input
                        type="checkbox"
                        checked={selectedAgents.includes(agt.id)}
                        onChange={() => handleAgentToggle(agt.id)}
                        className="rounded border-neutral-300 text-primary focus:ring-0 mr-3"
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

            {/* Assignment Method Selection (only show if all agents selected) */}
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
                    className={`p-4 border-2 rounded-xl transition-all ${assignmentMethod === 'round_robin'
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
                    className={`p-4 border-2 rounded-xl transition-all ${assignmentMethod === 'random'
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

        {/* Footer */}
        <div className="px-6 py-4 bg-neutral-100 border-t border-neutral-200 flex items-center justify-end space-x-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-semibold rounded-xl bg-neutral-200 text-neutral-700 hover:bg-neutral-300 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={onReassign}
            disabled={!selectedManager || managers.length === 0 || (assignmentType === 'specific' && selectedAgents.length === 0)}
            className="px-4 py-2 bg-warning text-white text-sm font-semibold rounded-xl hover:bg-warning-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <i className="fas fa-user-shield mr-2"></i>
            Delete & Reassign
          </button>
        </div>
      </div>
    </div>
  )
}

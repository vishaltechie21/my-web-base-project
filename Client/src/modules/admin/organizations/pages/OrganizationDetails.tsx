import React, { useState, useEffect, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import Swal from 'sweetalert2'
import { AI_AGENT_TYPE, getAgentType, type CrmUserProfile } from '@shared/types/user'
import type { Database } from '@shared/types/db'
import { sendUserCreationNotification } from '@shared/utils/notifications'
import { useProfile } from '@shared/hooks/useProfile'
type Lead = Database['public']['Tables']['leads']['Row']

import { UserService } from '@shared/api/userService'
import { fetchLeadsTotalCount } from '@shared/api/leadsServerApi'
import { validatePasswordLength } from '@shared/utils/inputSanitizers'
import Loader from '@shared/components/Loader'
import { Alert, Button, DataTable, Menu, MenuItem, PageHeader, StatusBadge, type DataTableColumn } from '@shared/components/ui'

import { formatDate } from '@shared/utils/dateFormat'
import AddAgentModal from '@admin/organizations/components/AddAgentModal'
import AddManagerModal from '@admin/organizations/components/AddManagerModal'
import EditAgentModal from '@admin/organizations/components/EditAgentModal'
import EditManagerModal from '@admin/organizations/components/EditManagerModal'
import ReassignAgentLeadsModal from '@admin/organizations/components/ReassignAgentLeadsModal'
import ReassignManagerAgentsModal from '@admin/organizations/components/ReassignManagerAgentsModal'
import { agentsOf, agentsTakingLeads, assignLeads, leadsOfAgent, listTeam } from '../api/organizationTeamApi'

const LIST_PATH = '/superadmin/organizations'

export default function OrganizationDetails() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { data: profile } = useProfile()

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
  const [selectedManagerForAgent, setSelectedManagerForAgent] = useState<CrmUserProfile | null>(null)
  const [selectedManagerForEdit, setSelectedManagerForEdit] = useState<CrmUserProfile | null>(null)
  const [selectedAgentForEdit, setSelectedAgentForEdit] = useState<CrmUserProfile | null>(null)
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

  const fetchOrganizationDetails = useCallback(async () => {
    if (!id) {
      setError('Organization id is missing')
      return
    }

    try {
      setLoading(true)
      setError(null)

      const [owner, team] = await Promise.all([UserService.getUserById(id), listTeam(id)])
      if (owner.role !== 'organization') throw new Error('Organization not found')

      setOrganization(owner)
      setManagers(team.filter((user) => user.role === 'manager'))
      // Every agent of the organization, whoever they report to
      setAllOrganizationAgents(team.filter((user) => user.role === 'agent'))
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
    navigate(LIST_PATH)
  }

  const handleViewAgents = async (manager: CrmUserProfile) => {
    setSelectedManager(manager)
    setShowAgents(true)

    try {
      const managerAgents = agentsOf(await listTeam(manager.organization_id ?? id ?? ''), manager.id)
      setAgents(managerAgents)
      await fetchAgentLeadCounts(managerAgents)
    } catch (err) {
      console.error('Error fetching agents:', err)
      setError(err instanceof Error ? err.message : 'Failed to fetch agents')
    }
  }

  // Fetch lead counts for agents
  const fetchAgentLeadCounts = async (agentList: CrmUserProfile[]) => {
    try {
      const counts = await Promise.all(agentList.map(agent => fetchLeadsTotalCount(agent.id)))
      setAgentLeadCounts(Object.fromEntries(agentList.map((agent, index) => [agent.id, counts[index]])))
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
    profileImage?: string | null
    agents: Array<{ name: string; email: string; password: string; phone?: string; profileImage?: string | null }>
  }) => {
    if (!organization) return

    try {
      const sanitizedAgents = managerData.agents
        .map(agent => ({
          name: agent.name.trim(),
          email: agent.email.trim(),
          password: agent.password.trim(),
          phone: agent.phone || '',
          profileImage: agent.profileImage ?? undefined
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

      // Use backend API - password hashing happens on backend
      const result = await UserService.createManager({
        name: managerData.name,
        email: managerData.email,
        password: managerData.password,
        phone: managerData.phone || '',
        organizationId: organization.id,
        profileImage: managerData.profileImage ?? undefined,
        initialAgents: sanitizedAgents.map(agent => ({
          name: agent.name,
          email: agent.email,
          password: agent.password,
          phone: agent.phone || '',
          profileImage: agent.profileImage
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

  // Create Agent - Using Backend API (secure password hashing on backend)
  const handleCreateAgent = async (agentData: { name: string; email: string; password: string; phone?: string; profileImage?: string | null; can_call?: boolean; callerdesk_member_id?: string | number | null; callerdesk_extension?: string | null; agent_type?: 'human' | 'ai' }) => {
    if (!selectedManagerForAgent || !organization) return

    try {
      // Use backend API - password hashing happens on backend
      const result = await UserService.createAgent({
        name: agentData.name,
        email: agentData.email,
        password: agentData.password,
        phone: agentData.phone || '',
        managerId: selectedManagerForAgent.id,
        organizationId: organization?.id,
        profileImage: agentData.profileImage ?? undefined,
        can_call: agentData.can_call,
        callerdesk_member_id: agentData.callerdesk_member_id ? String(agentData.callerdesk_member_id) : null,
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
      const managerAgents = agentsOf(allOrganizationAgents, manager.id)

      // If manager has agents, show reassignment modal
      if (managerAgents.length > 0) {
        setManagerToDelete(manager)
        setAgentsToReassign(managerAgents)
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

      // Delete the manager via backend API
      const result = await UserService.deleteUser(manager.id)
      if (result.error) {
        throw new Error(result.error)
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

      await UserService.transferUsers(agentsToReassign.map(agent => agent.id), selectedManagerForReassign)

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
      // Ensure the manager retains at least one agent
      if (agent.parent_id) {
        if (agentsOf(allOrganizationAgents, agent.parent_id).length <= 1) {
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
      const agentLeads = await leadsOfAgent<Lead>(agent.id)

      // If agent has leads, show reassignment modal
      if (agentLeads.length > 0) {
        setAgentToDelete(agent)
        setAgentLeadsToReassign(agentLeads)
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

      // Delete the agent via backend API
      const result = await UserService.deleteUser(agent.id)
      if (result.error) {
        throw new Error(result.error)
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

  // The agents the leads can go to, without the one being deleted
  useEffect(() => {
    setAvailableAgentsForReassign(
      agentsTakingLeads(allOrganizationAgents, selectedManagerForLeadReassign).filter(
        (agent) => agent.id !== agentToDelete?.id
      )
    )
  }, [selectedManagerForLeadReassign, agentToDelete, allOrganizationAgents])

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

      await assignLeads(assignmentMap)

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

  const handleUpdateManager = async (managerData: { name: string; email: string; status: CrmUserProfile['status']; phone?: string }) => {
    if (!selectedManagerForEdit) return

    try {
      await UserService.updateEmployeeProfile(selectedManagerForEdit.id, {
        name: managerData.name,
        email: managerData.email,
        status: managerData.status,
        ...(managerData.phone === undefined ? {} : { phone: managerData.phone })
      })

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

  const handleUpdateAgent = async (agentData: { name: string; email: string; status: CrmUserProfile['status']; phone?: string; is_available_for_calls?: boolean, preferences?: Record<string, unknown>, callerdesk_member_id?: string | number | null, callerdesk_extension?: string | null, reporting_manager_id?: string | null }) => {
    if (!selectedAgentForEdit) return

    try {
      const updateData: Partial<CrmUserProfile> = {
        name: agentData.name,
        email: agentData.email,
        status: agentData.status,
        callerdesk_member_id: agentData.callerdesk_member_id ? Number(agentData.callerdesk_member_id) : null,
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

      // Sent only when it changes, as the server then rebuilds the whole reporting line
      if (agentData.reporting_manager_id && agentData.reporting_manager_id !== selectedAgentForEdit.reporting_manager_id) {
        updateData.reporting_manager_id = agentData.reporting_manager_id;
      }

      await UserService.updateEmployeeProfile(selectedAgentForEdit.id, updateData)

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
      <div className="mx-auto w-full max-w-7xl">
        <PageHeader title="Organization Details" icon="fas fa-building" onBack={handleBack} />
        <Alert>{error || 'Organization not found'}</Alert>
      </div>
    )
  }

  const personColumn: DataTableColumn<CrmUserProfile> = {
    key: 'name',
    header: 'Name',
    render: (_, person) => (
      <div className="min-w-0">
        <div className="font-semibold text-neutral-900">{person.name}</div>
        <div className="truncate text-xs text-neutral-500">{person.email}</div>
      </div>
    ),
  }
  const statusColumn: DataTableColumn<CrmUserProfile> = {
    key: 'status',
    header: 'Status',
    render: (_, person) => <StatusBadge status={person.status ?? 'inactive'} />,
  }
  const managerColumns: DataTableColumn<CrmUserProfile>[] = [
    personColumn,
    {
      key: 'agents',
      header: 'Agents',
      align: 'right',
      render: (_, manager) => allOrganizationAgents.filter((agent) => agent.parent_id === manager.id).length,
    },
    statusColumn,
  ]
  const agentColumns: DataTableColumn<CrmUserProfile>[] = [
    personColumn,
    { key: 'agent_type', header: 'Type', render: (_, agent) => (getAgentType(agent) === AI_AGENT_TYPE ? 'AI Agent' : 'Person') },
    { key: 'leads', header: 'Leads', align: 'right', render: (_, agent) => agentLeadCounts[agent.id] || 0 },
    statusColumn,
  ]

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4">
      <PageHeader
        title={organization.name}
        subtitle={`${organization.email} | Managers: ${managers.length}, agents: ${allOrganizationAgents.length} | Added ${formatDate(organization.created_at)}`}
        icon="fas fa-building"
        className="!mb-0"
        onBack={handleBack}
        actions={
          <>
            <StatusBadge status={organization.status === 'active' ? 'active' : 'inactive'} label={organization.status === 'active' ? 'Active' : 'Suspended'} />
            <Button size="sm" variant="secondary" icon="fas fa-shield-halved" to={`${LIST_PATH}/${organization.id}/access`}>
              Access
            </Button>
            <Button size="sm" variant="secondary" icon="fas fa-list-check" to={`/deals/stages?organizationId=${organization.id}`}>
              Deal Stages
            </Button>
            <Button size="sm" variant="secondary" icon="fas fa-users" to={`${LIST_PATH}/${organization.id}/team`}>
              Team
            </Button>
            <Button size="sm" icon="fas fa-plus" onClick={() => setShowAddManagerModal(true)}>
              Add Manager
            </Button>
          </>
        }
      />

      <DataTable
        title="Managers"
        data={managers}
        columns={managerColumns}
        searchKeys={['name', 'email']}
        searchPlaceholder="Search managers"
        emptyTitle="No managers yet"
        onRowClick={handleViewAgents}
        rowActions={(manager) => (
          <div className="flex items-center justify-end gap-1">
            <Button size="xs" variant="secondary" icon="fas fa-users" onClick={() => handleViewAgents(manager)}>
              Agents
            </Button>
            <Menu icon="fas fa-ellipsis-vertical" size="xs" variant="ghost" ariaLabel={`More actions for ${manager.name}`}>
              {(close) => (
                <>
                  <MenuItem
                    icon="fas fa-plus"
                    label="Add agent"
                    onClick={() => {
                      close()
                      setSelectedManagerForAgent(manager)
                      setShowAddAgentModal(true)
                    }}
                  />
                  <MenuItem icon="fas fa-pen" label="Edit" onClick={() => { close(); handleEditManager(manager) }} />
                  <MenuItem icon="fas fa-trash" label="Delete" destructive onClick={() => { close(); handleDeleteManager(manager) }} />
                </>
              )}
            </Menu>
          </div>
        )}
      />

      {showAgents && selectedManager && (
        <DataTable
          title={`Agents of ${selectedManager.name}`}
          data={agents}
          columns={agentColumns}
          searchKeys={['name', 'email']}
          searchPlaceholder="Search agents"
          emptyTitle="No agents under this manager"
          headerActions={
            <Button size="sm" variant="ghost" icon="fas fa-times" onClick={handleCloseAgents}>
              Close
            </Button>
          }
          rowActions={(agent) => (
            <div className="flex items-center justify-end gap-1">
              <Button size="xs" variant="secondary" icon="fas fa-pen" onClick={() => handleEditAgent(agent)}>
                Edit
              </Button>
              <Menu icon="fas fa-ellipsis-vertical" size="xs" variant="ghost" ariaLabel={`More actions for ${agent.name}`}>
                {(close) => (
                  <>
                    <MenuItem icon="fas fa-trash" label="Delete" destructive onClick={() => { close(); handleDeleteAgent(agent) }} />
                  </>
                )}
              </Menu>
            </div>
          )}
        />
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
          managers={managers}
          onClose={() => {
            setShowEditAgentModal(false)
            setSelectedAgentForEdit(null)
          }}
          onUpdate={handleUpdateAgent}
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

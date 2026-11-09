import { useState, useEffect, useCallback } from 'react'
import type { CrmUserProfile } from '@shared/types/user'
import { ProjectAgentService } from '@crm/projects/api/projectAgentService'
import { RuleManagementService } from '@crm/integrations/api/ruleManagementService'

type ProjectMember = Pick<CrmUserProfile, 'id' | 'name' | 'email' | 'role' | 'status' | 'parent_id'>

function mergeAssignedMembersIntoAvailable(
  available: ProjectMember[],
  projectAgents: Array<{
    agent_id: string
    is_active: boolean
    users?: { id: string; name: string; email: string } | null
  }>
): ProjectMember[] {
  const byId = new Map(available.map((member) => [member.id, member]))

  for (const assignment of projectAgents) {
    if (!assignment.is_active || byId.has(assignment.agent_id) || !assignment.users) {
      continue
    }
    byId.set(assignment.agent_id, {
      id: assignment.agent_id,
      name: assignment.users.name,
      email: assignment.users.email,
      role: 'agent',
      status: 'active',
      parent_id: null,
    })
  }

  return Array.from(byId.values()).sort((a, b) => a.name.localeCompare(b.name))
}

/**
 * Hook for managing project agent assignments
 * Handles loading members, tracking assignments, and managing protected/locked members
 */
export const useProjectAgents = (
  projectId: string | undefined,
  profile: CrmUserProfile | null | undefined,
  organizationId?: string | null,
  showAllAssignableUsers = false
) => {
  const [availableAgents, setAvailableAgents] = useState<ProjectMember[]>([])
  const [assignedAgentIds, setAssignedAgentIds] = useState<string[]>([])
  const [initialAssignedAgentIds, setInitialAssignedAgentIds] = useState<string[]>([])
  const [loadingAgents, setLoadingAgents] = useState(false)
  const [protectedAgentIds, setProtectedAgentIds] = useState<Set<string>>(new Set())
  const [lockedAgentIds, setLockedAgentIds] = useState<Set<string>>(new Set())

  const loadAgents = useCallback(async () => {
    const orgId = profile?.organization_id || organizationId
    if (!orgId || !projectId) return

    try {
      setLoadingAgents(true)
      // Load either assignable agents or all active members depending on permission
      const members = showAllAssignableUsers
        ? await RuleManagementService.getAvailableMembers(orgId)
        : await RuleManagementService.getAvailableAgents(orgId)

      // Load assigned agents with user details so every linked member is visible in the UI
      const projectAgents = await ProjectAgentService.getProjectAgentsWithDetails(projectId)
      const activeProjectAgents = projectAgents.filter((pa) => pa.is_active)
      const assignedIds = activeProjectAgents.map((pa) => pa.agent_id)
      const mergedMembers = mergeAssignedMembersIntoAvailable(members, activeProjectAgents)
      setAvailableAgents(mergedMembers)

      setAssignedAgentIds(assignedIds)
      setInitialAssignedAgentIds(assignedIds) // Store initial state for change detection

      // Lock all agents that were previously saved with this project
      setLockedAgentIds(new Set(assignedIds))

      // Check which agents are protected (assigned via rules or other projects)
      const protectedSet = new Set<string>()
      for (const member of mergedMembers) {
        const protectionStatus = await ProjectAgentService.isAgentProtected(member.id)
        if (protectionStatus.isProtected) {
          protectedSet.add(member.id)
        }
      }
      setProtectedAgentIds(protectedSet)
    } catch (error) {
      console.error('Error loading members:', error)
    } finally {
      setLoadingAgents(false)
    }
  }, [profile?.organization_id, organizationId, projectId, showAllAssignableUsers])

  useEffect(() => {
    if (projectId && profile) {
      void loadAgents()
    }
  }, [projectId, profile, loadAgents])

  const lockAgents = useCallback((agentIds: string[]) => {
    setLockedAgentIds(new Set(agentIds))
    setInitialAssignedAgentIds([...agentIds])
  }, [])

  return {
    availableAgents,
    assignedAgentIds,
    setAssignedAgentIds,
    initialAssignedAgentIds,
    loadingAgents,
    protectedAgentIds,
    lockedAgentIds,
    lockAgents,
    reloadAgents: loadAgents
  }
}

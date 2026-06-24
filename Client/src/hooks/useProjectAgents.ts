import { useState, useEffect, useCallback } from 'react'
import type { CrmUserProfile } from '../types/user'
import { ProjectAgentService } from '../services/projectAgentService'
import { RuleManagementService } from '../services/ruleManagementService'

type ProjectMember = Pick<CrmUserProfile, 'id' | 'name' | 'email' | 'role' | 'status' | 'parent_id'>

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
      setAvailableAgents(members)

      // Load assigned agents for this project
      const projectAgents = await ProjectAgentService.getProjectAgents(projectId)
      const assignedIds = projectAgents
        .filter(pa => pa.is_active)
        .map(pa => pa.agent_id)
      setAssignedAgentIds(assignedIds)
      setInitialAssignedAgentIds(assignedIds) // Store initial state for change detection

      // Lock all agents that were previously saved with this project
      setLockedAgentIds(new Set(assignedIds))

      // Check which agents are protected (assigned via rules or other projects)
      const protectedSet = new Set<string>()
      for (const member of members) {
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

import { useState, useEffect, useCallback } from 'react'
import type { Agent } from '../types/assignment'
import { ProjectAgentService } from '../services/projectAgentService'
import { RuleManagementService } from '../services/ruleManagementService'
import type { CrmUserProfile } from '../types/user'

/**
 * Hook for managing project agent assignments
 * Handles loading agents, tracking assignments, and managing protected/locked agents
 */
export const useProjectAgents = (
  projectId: string | undefined,
  profile: CrmUserProfile | null | undefined
) => {
  const [availableAgents, setAvailableAgents] = useState<Agent[]>([])
  const [assignedAgentIds, setAssignedAgentIds] = useState<string[]>([])
  const [initialAssignedAgentIds, setInitialAssignedAgentIds] = useState<string[]>([])
  const [loadingAgents, setLoadingAgents] = useState(false)
  const [protectedAgentIds, setProtectedAgentIds] = useState<Set<string>>(new Set())
  const [lockedAgentIds, setLockedAgentIds] = useState<Set<string>>(new Set())

  const loadAgents = useCallback(async () => {
    if (!profile?.organization_id || !projectId) return

    try {
      setLoadingAgents(true)
      // Load available agents
      const agents = await RuleManagementService.getAvailableAgents(profile.organization_id)
      // Filter to ensure only agents (not other roles)
      const agentOnlyList = agents.filter(a => a.role === 'agent').map(a => ({
        ...a,
        role: 'agent' as const,
        parent_id: a.parent_id ?? undefined
      }));
      setAvailableAgents(agentOnlyList)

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
      for (const agent of agents) {
        const protectionStatus = await ProjectAgentService.isAgentProtected(agent.id)
        if (protectionStatus.isProtected) {
          protectedSet.add(agent.id)
        }
      }
      setProtectedAgentIds(protectedSet)
    } catch (error) {
      console.error('Error loading agents:', error)
    } finally {
      setLoadingAgents(false)
    }
  }, [profile?.organization_id, projectId])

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



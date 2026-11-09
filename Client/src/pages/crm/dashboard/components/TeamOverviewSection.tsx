import { useState, useEffect } from 'react'
import type { CrmUserProfile } from '../../../../types/user'
import { formatRoleLabel } from '../../../../utils/permissions'

function TeamMembersList({ members, navigate }: {
  members: Array<{ id: string; name: string; email: string; role: string; status: string; parent_id?: string | null }>
  navigate?: (path: string) => void
}) {
  const managers = members.filter(m => m.role === 'manager')
  const agents = members.filter(m => m.role === 'agent')

  const [collapsedManagers, setCollapsedManagers] = useState<Set<string>>(new Set())
  const [initialized, setInitialized] = useState(false)

  useEffect(() => {
    if (!initialized && managers.length > 0) {
      setCollapsedManagers(new Set(managers.map(m => m.id)))
      setInitialized(true)
    }
  }, [initialized, managers])

  const agentsByManager = agents.reduce((acc, agent) => {
    const managerId = agent.parent_id
    if (!managerId) return acc
    if (!acc[managerId]) acc[managerId] = []
    acc[managerId].push(agent)
    return acc
  }, {} as Record<string, typeof agents>)

  const toggleManager = (managerId: string, e: React.MouseEvent) => {
    e.stopPropagation()
    setCollapsedManagers(prev => {
      const newSet = new Set(prev)
      if (newSet.has(managerId)) {
        newSet.delete(managerId)
      } else {
        newSet.add(managerId)
      }
      return newSet
    })
  }

  const handleManagerClick = () => {
    if (navigate) {
      navigate('/my-team')
    }
  }

  const handleAgentClick = () => {
    if (navigate) {
      navigate('/my-team')
    }
  }

  if (managers.length === 0) {
    return (
      <div className="space-y-3">
        {agents.map((member) => (
          <div
            key={member.id}
            className="bg-neutral-50 rounded-lg p-4 border border-neutral-200 ml-4 cursor-pointer hover:bg-primary-50 hover:border-primary transition-all duration-200 group"
            onClick={() => handleAgentClick()}
          >
            <div className="flex items-center space-x-4">
              <div className="w-12 h-12 bg-neutral-400 rounded-full flex items-center justify-center group-hover:bg-primary transition-colors duration-200">
                <span className="text-white font-bold text-lg">
                  {member.name.split(' ').map(n => n[0]).join('').toUpperCase()}
                </span>
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-bold text-neutral-800 truncate">{member.name}</div>
                <div className="text-xs text-neutral-500 truncate">{member.email}</div>
                <div className="flex items-center mt-1 space-x-2">
                  <span className="text-xs text-neutral-600 font-medium">
                    {formatRoleLabel(member.role as CrmUserProfile['role'])}
                  </span>
                  <div className={`w-2 h-2 rounded-full ${member.status === 'active' ? 'bg-success' :
                    member.status === 'inactive' ? 'bg-neutral-400' :
                      'bg-error'
                    }`}></div>
                  <span className="text-xs text-neutral-500 capitalize">{member.status}</span>
                </div>
              </div>
              <i className="fas fa-chevron-right text-neutral-400 group-hover:text-primary transition-colors duration-200"></i>
            </div>
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {managers.map((manager) => {
        const isCollapsed = collapsedManagers.has(manager.id)
        const hasAgents = agentsByManager[manager.id] && agentsByManager[manager.id].length > 0

        return (
          <div key={manager.id} className="bg-background-secondary rounded-lg border-2 border-neutral-200 hover:border-primary transition-colors duration-200 overflow-hidden">
            <div
              className="bg-gradient-to-r from-primary/10 to-primary/5 p-5 border-b border-neutral-200 cursor-pointer hover:from-primary/15 hover:to-primary/10 transition-all duration-200 group"
              onClick={() => handleManagerClick()}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-4 flex-1 min-w-0">
                  <div className="w-14 h-14 bg-primary rounded-full flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform duration-200">
                    <i className="fas fa-user-tie text-white text-lg"></i>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center space-x-2">
                      <div className="text-base font-bold text-neutral-800 truncate">{manager.name}</div>
                      <div className={`w-2 h-2 rounded-full ${manager.status === 'active' ? 'bg-success' :
                        manager.status === 'inactive' ? 'bg-neutral-400' :
                          'bg-error'
                        }`}></div>
                    </div>
                    <div className="text-xs text-neutral-500 truncate">{manager.email}</div>
                    <div className="flex items-center mt-1 space-x-2">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-primary/20 text-primary">
                        <i className="fas fa-briefcase mr-1 text-xs"></i>
                        {formatRoleLabel(manager.role as CrmUserProfile['role'])}
                      </span>
                      <span className="text-xs text-neutral-500 capitalize">{manager.status}</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {hasAgents && (
                    <button
                      onClick={(e) => toggleManager(manager.id, e)}
                      className="p-1.5 rounded-md hover:bg-primary/20 transition-colors duration-200"
                      title={isCollapsed ? 'Expand agents' : 'Collapse agents'}
                    >
                      <i className={`fas fa-chevron-down text-neutral-600 transition-transform duration-200 ${isCollapsed ? '' : 'rotate-180'}`}></i>
                    </button>
                  )}
                </div>
              </div>
            </div>

            {!isCollapsed && hasAgents && (
              <div className="p-4 space-y-2 bg-neutral-50/50">
                <div className="flex items-center mb-3">
                  <i className="fas fa-users text-primary text-sm mr-2"></i>
                  <span className="text-sm font-semibold text-neutral-700">Agents ({agentsByManager[manager.id].length})</span>
                </div>
                {agentsByManager[manager.id].map((agent, index) => (
                  <div
                    key={agent.id}
                    className="bg-white rounded-lg p-3 border border-neutral-200 ml-6 cursor-pointer hover:bg-primary-50 hover:border-primary transition-all duration-200 group relative"
                    onClick={() => handleAgentClick()}
                  >
                    <div className="flex items-center space-x-3">
                      <div className="w-10 h-10 bg-neutral-400 rounded-full flex items-center justify-center group-hover:bg-primary transition-colors duration-200 relative">
                        <span className="text-white font-bold text-sm">
                          {agent.name.split(' ').map(n => n[0]).join('').toUpperCase()}
                        </span>
                        <div className="absolute -top-1 -right-1 w-3 h-3 bg-success rounded-full border-2 border-white"></div>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center space-x-2">
                          <div className="text-sm font-semibold text-neutral-800 truncate">{agent.name}</div>
                          <div className={`w-1.5 h-1.5 rounded-full ${agent.status === 'active' ? 'bg-success' :
                            agent.status === 'inactive' ? 'bg-neutral-400' :
                              'bg-error'
                            }`}></div>
                        </div>
                        <div className="text-xs text-neutral-500 truncate">{agent.email}</div>
                        <div className="flex items-center mt-1 space-x-2">
                          <span className="text-xs text-neutral-600 font-medium">
                            {formatRoleLabel(agent.role as CrmUserProfile['role'])}
                          </span>
                          <span className="text-xs text-neutral-500 capitalize">{agent.status}</span>
                        </div>
                      </div>
                      <i className="fas fa-chevron-right text-neutral-300 group-hover:text-primary transition-colors duration-200 text-xs"></i>
                    </div>

                    {index < agentsByManager[manager.id].length - 1 && (
                      <div className="absolute left-8 bottom-0 w-0.5 h-3 bg-neutral-200"></div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {!isCollapsed && (!agentsByManager[manager.id] || agentsByManager[manager.id].length === 0) && (
              <div className="p-6">
                <div className="text-center py-3 text-sm text-neutral-400">
                  <i className="fas fa-users text-3xl text-neutral-300 mb-2"></i>
                  <p className="mt-2">No agents under this manager</p>
                </div>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

interface TeamOverviewSectionProps {
  members: Array<{ id: string; name: string; email: string; role: string; status: string; parent_id?: string | null }>
  navigate: (path: string) => void
}

export default function TeamOverviewSection({
  members,
  navigate
}: TeamOverviewSectionProps) {
  return (
    <div className="mb-8">
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
        <div className="mb-6">
          <h2
            onClick={() => navigate('/my-team')}
            className="text-lg font-semibold text-neutral-900 flex items-center cursor-pointer hover:text-primary transition-colors duration-200"
          >
            <svg className="w-5 h-5 mr-2 text-neutral-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
            </svg>
            Team Overview
          </h2>
        </div>
        <div className="p-6">
          <TeamMembersList members={members} navigate={navigate} />
        </div>
      </div>
    </div>
  )
}

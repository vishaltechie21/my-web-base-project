import React from 'react'
import type { CrmUserProfile } from '@shared/types/user'

interface Lead {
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

interface ReassignAgentLeadsModalProps {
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
}

export default function ReassignAgentLeadsModal({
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
}: ReassignAgentLeadsModalProps) {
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
      <div className="relative bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] overflow-hidden">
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

            {/* Agent Selection for Specific Assignment */}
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

        {/* Footer */}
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

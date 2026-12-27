import React from 'react'
import type { CrmUserProfile } from '@shared/types/user'
import { Button, Modal, ModalActions } from '@shared/components/ui'

interface ReassignManagerAgentsModalProps {
  manager: CrmUserProfile
  agents: CrmUserProfile[]
  managers: CrmUserProfile[]
  selectedManager: string
  onSelectManager: (value: string) => void
  onClose: () => void
  onReassign: () => void
}

export default function ReassignManagerAgentsModal({
  manager,
  agents,
  managers,
  selectedManager,
  onSelectManager,
  onClose,
  onReassign
}: ReassignManagerAgentsModalProps) {
  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Reassign Agents"
      subtitle={<>Delete {manager.name} and reassign {agents.length} agent{agents.length !== 1 ? 's' : ''}</>}
      size="lg"
      footer={
          <ModalActions>
            <Button variant="secondary" onClick={onClose}>Cancel</Button>
            <Button variant="danger" icon="fas fa-user-shield" onClick={onReassign} disabled={!selectedManager || managers.length === 0}>
              Delete and Reassign
            </Button>
          </ModalActions>
      }
    >
        <div>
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

            {/* Manager Selection */}
            <div>
              <h3 className="text-sm font-semibold text-neutral-700 mb-3">
                <i className="fas fa-user-tie mr-2 text-primary"></i>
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
    </Modal>
  )
}

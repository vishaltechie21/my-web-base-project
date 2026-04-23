import React, { useState, useEffect } from 'react';
import type { CrmUserProfile } from '../types/user';
import { supabase } from '../../supabase/lib/supabase';

interface TransferAgentsModalProps {
  show: boolean;
  onClose: () => void;
  manager: CrmUserProfile | null;
  agents: CrmUserProfile[];
  allManagers: CrmUserProfile[];
  onTransferAgents: (selectedAgentIds: string[], newManagerId: string) => void;
}

const TransferAgentsModal: React.FC<TransferAgentsModalProps> = ({
  show,
  onClose,
  manager,
  agents,
  allManagers,
  onTransferAgents,
}) => {
  const [selectedAgentIds, setSelectedAgentIds] = useState<string[]>([]);
  const [newManagerId, setNewManagerId] = useState<string>('');
  const [managerAgentCounts, setManagerAgentCounts] = useState<Record<string, number>>({});

  useEffect(() => {
    if (!show || allManagers.length === 0) return;
    
    const fetchManagerAgentCounts = async () => {
      try {
        const managerIds = allManagers.map(m => m.id);
        const { data, error } = await supabase
          .from('users')
          .select('parent_id')
          .in('parent_id', managerIds)
          .eq('role', 'agent');
          
        if (error) throw error;
        
        const counts: Record<string, number> = {};
        managerIds.forEach(id => counts[id] = 0);
        
        data?.forEach(user => {
          if (user.parent_id) {
            counts[user.parent_id] = (counts[user.parent_id] || 0) + 1;
          }
        });
        
        setManagerAgentCounts(counts);
      } catch (err) {
        console.error('Error fetching manager agent counts:', err);
      }
    };
    
    fetchManagerAgentCounts();
  }, [show, allManagers]);

  useEffect(() => {
    if (show && agents.length === 1) {
      setSelectedAgentIds([agents[0].id])
    }
  }, [show, agents])

  useEffect(() => {
    if (!show) {
      setSelectedAgentIds([]);
      setNewManagerId('');
    }
  }, [show]);

  const handleAgentSelect = (agentId: string) => {
    setSelectedAgentIds((prevSelected) =>
      prevSelected.includes(agentId)
        ? prevSelected.filter((id) => id !== agentId)
        : [...prevSelected, agentId]
    );
  };

  const handleSelectAll = () => {
    if (selectedAgentIds.length === agents.length) {
      setSelectedAgentIds([]);
    } else {
      setSelectedAgentIds(agents.map(agent => agent.id));
    }
  };

  const handleTransfer = () => {
    if (selectedAgentIds.length === 0) {
      alert('Please select at least one agent to transfer.');
      return;
    }
    if (!newManagerId) {
      alert('Please select a new manager.');
      return;
    }
    onTransferAgents(selectedAgentIds, newManagerId);
  };

  const availableManagers = allManagers.filter((m) => m.id !== manager?.id);

  if (!show) return null;
  const isSingleAgent = agents.length === 1;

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
      <div className="relative bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-info px-6 py-4 text-white">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold">Transfer Agents</h2>
              <p className="text-info-light">Transfer agents from {manager?.name || ''} to another manager</p>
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
          <div className="space-y-6">
            {/* Agents Selection */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-neutral-700">
                  <i className="fas fa-users mr-2 text-primary"></i>
                  Select Agents to Transfer ({selectedAgentIds.length} selected)
                </h3>
                {agents.length > 1 && (
                  <button
                    onClick={handleSelectAll}
                    className="text-xs text-primary hover:text-primary-dark font-medium"
                  >
                    {selectedAgentIds.length === agents.length ? 'Deselect All' : 'Select All'}
                  </button>
                )}
              </div>
              {agents.length === 0 ? (
                <div className="bg-neutral-50 rounded-lg border border-neutral-200 p-4 text-center">
                  <p className="text-neutral-500">No agents assigned to this manager.</p>
                </div>
              ) : (
                <div className="bg-neutral-50 rounded-lg border border-neutral-200 p-4 max-h-64 overflow-y-auto">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {agents.map((agent) => (
                      <label
                        key={agent.id}
                        className={`flex items-center p-3 rounded-md cursor-pointer transition-colors ${selectedAgentIds.includes(agent.id)
                            ? 'bg-primary-100 border-2 border-primary'
                            : 'bg-white border border-neutral-200 hover:bg-neutral-50'
                          }`}
                      >
                        <input
                          type="checkbox"
                          checked={selectedAgentIds.includes(agent.id)}
                          disabled={isSingleAgent} // LOCK
                          onChange={() => {
                            if (isSingleAgent) return;
                            handleAgentSelect(agent.id);
                          }}
                          className="rounded border-neutral-300 text-primary focus:ring-primary mr-3"
                        />

                        <div className="flex items-center flex-1 min-w-0">
                          <div className="w-8 h-8 bg-primary/10 rounded-full flex items-center justify-center mr-3 flex-shrink-0">
                            <i className="fas fa-user text-primary text-sm"></i>
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-neutral-900 truncate">{agent.name}</p>
                            <p className="text-xs text-neutral-500 truncate">{agent.email}</p>
                          </div>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Manager Selection */}
            <div>
              <h3 className="text-sm font-semibold text-neutral-700 mb-3">
                <i className="fas fa-user-tie mr-2 text-success"></i>
                Transfer to Manager
              </h3>
              {availableManagers.length === 0 ? (
                <div className="bg-warning-light border border-warning rounded-lg p-4">
                  <div className="flex items-center">
                    <i className="fas fa-exclamation-triangle text-warning mr-2"></i>
                    <p className="text-sm text-warning-dark">
                      No other managers available for transfer.
                    </p>
                  </div>
                </div>
              ) : (
                <select
                  value={newManagerId}
                  onChange={(e) => setNewManagerId(e.target.value)}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary text-neutral-900"
                >
                  <option value="">Select a manager...</option>
                  {availableManagers.map((mgr) => {
                    const agentCount = managerAgentCounts[mgr.id];
                    const countText = agentCount !== undefined ? ` - ${agentCount} agent${agentCount !== 1 ? 's' : ''}` : '';
                    return (
                      <option className='w-36' key={mgr.id} value={mgr.id}>
                        {mgr.name} ({mgr.email}){countText}
                      </option>
                    );
                  })}
                </select>
              )}
            </div>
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
            onClick={handleTransfer}
            disabled={selectedAgentIds.length === 0 || !newManagerId}
            className="px-4 py-2 bg-primary text-white text-sm font-medium rounded-md hover:bg-primary-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <i className="fas fa-exchange-alt mr-2"></i>
            Transfer {selectedAgentIds.length > 0 ? `${selectedAgentIds.length} ` : ''}Agent{selectedAgentIds.length !== 1 ? 's' : ''}
          </button>
        </div>
      </div>
    </div>
  );
};

export default TransferAgentsModal;

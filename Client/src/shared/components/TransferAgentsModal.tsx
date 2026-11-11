import React, { useState, useEffect } from 'react';
import type { CrmUserProfile } from '@shared/types/user';
import { supabase } from '@core/supabase/client';

interface TransferAgentsModalProps {
  show: boolean;
  onClose: () => void;
  manager: CrmUserProfile | null;
  agents: CrmUserProfile[];
  allManagers: CrmUserProfile[];
  onTransferAgents: (selectedAgentIds: string[], newManagerId: string) => void;
  title?: string;
  description?: string;
  targetSelectLabel?: string;
}

const TransferAgentsModal: React.FC<TransferAgentsModalProps> = ({
  show,
  onClose,
  manager,
  agents,
  allManagers,
  onTransferAgents,
  title,
  description,
  targetSelectLabel,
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
          .in('parent_id', managerIds);
          
        if (error) throw error;
        
        const counts: Record<string, number> = {};
        managerIds.forEach(id => counts[id] = 0);
        
        data?.forEach((user: { parent_id: string | null }) => {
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

  const availableManagers = allManagers.filter((m) => {
    // Cannot report to self/manager of the transferred user(s)
    if (m.id === manager?.id) return false;
    
    // Cannot report to any of the users being transferred
    if (agents.some(agent => agent.id === m.id)) return false;
    
    // Cannot report to any descendant of the users being transferred (to prevent cycles)
    const isDescendant = agents.some(agent => {
      const descendants = agent.descendant_ids || [];
      return descendants.includes(m.id);
    });
    if (isDescendant) return false;
    
    return true;
  });

  if (!show) return null;
  const isSingleAgent = agents.length === 1;

  const modalTitle = title || (agents.length === 1 && agents[0].role === 'manager' ? 'Transfer Manager' : 'Transfer Agents');
  const modalDesc = description || (agents.length === 1 && agents[0].role === 'manager'
    ? `Transfer manager ${agents[0].name} to report to another user`
    : `Transfer agents from ${manager?.name || ''} to another manager`);
  const selectLabel = targetSelectLabel || 'Transfer to Manager/User';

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
        
        <div className="bg-gradient-info px-6 py-4 text-white">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold">{modalTitle}</h2>
              <p className="text-info-light">{modalDesc}</p>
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
          <div className="space-y-6">
            
            <div>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-neutral-700">
                  <i className="fas fa-users mr-2 text-primary"></i>
                  Select {agents[0]?.role === 'agent' ? 'Agents' : agents[0]?.role === 'manager' ? 'Managers' : 'Members'} to Transfer ({selectedAgentIds.length} selected)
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
                  <p className="text-neutral-500">No members assigned.</p>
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
                            <i className={`fas ${agent.role === 'manager' ? 'fa-user-tie' : 'fa-user'} text-primary text-sm`}></i>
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

            
            <div>
              <h3 className="text-sm font-semibold text-neutral-700 mb-3">
                <i className="fas fa-user-tie mr-2 text-success"></i>
                {selectLabel}
              </h3>
              {availableManagers.length === 0 ? (
                <div className="bg-warning-light border border-warning rounded-lg p-4">
                  <div className="flex items-center">
                    <i className="fas fa-exclamation-triangle text-warning mr-2"></i>
                    <p className="text-sm text-warning-dark">
                      No other managers or users available for transfer.
                    </p>
                  </div>
                </div>
              ) : (
                <select
                  value={newManagerId}
                  onChange={(e) => setNewManagerId(e.target.value)}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary text-neutral-900"
                >
                  <option value="">Select a user...</option>
                  {availableManagers.map((mgr) => {
                    const agentCount = managerAgentCounts[mgr.id];
                    const countText = agentCount !== undefined ? ` - ${agentCount} report${agentCount !== 1 ? 's' : ''}` : '';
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
            Transfer {selectedAgentIds.length > 0 ? `${selectedAgentIds.length} ` : ''}{agents[0]?.role === 'agent' ? 'Agent' : agents[0]?.role === 'manager' ? 'Manager' : 'Member'}{selectedAgentIds.length !== 1 ? 's' : ''}
          </button>
        </div>
      </div>
    </div>
  );
};

export default TransferAgentsModal;

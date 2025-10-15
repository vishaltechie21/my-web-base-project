import { useState, useEffect } from 'react';
import { supabase } from '../../supabase/lib/supabase';
import { useProfile } from '../hooks/useProfile';
import { tataTeleAPI } from '../lib/tata-tele-api';
import type { TataTeleCallLog, TataTeleAgent } from '../lib/tata-tele-api';
import CallOutcomeUpdate from './CallOutcomeUpdate';

interface CallManagementProps {
  organizationToken?: string;
}

export default function CallManagement({ organizationToken }: CallManagementProps) {
  const { data: user, loading: profileLoading } = useProfile();
  const [callLogs, setCallLogs] = useState<TataTeleCallLog[]>([]);
  const [availableAgents, setAvailableAgents] = useState<TataTeleAgent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedCall, setSelectedCall] = useState<TataTeleCallLog | null>(null);
  const [showCallModal, setShowCallModal] = useState(false);
  const [initiatingCall, setInitiatingCall] = useState(false);
  const [showOutcomeModal, setShowOutcomeModal] = useState(false);

  // Get organization token - inherit from organization if user doesn't have one
  const orgToken = organizationToken || user?.organization_token || user?.organization_token_inherited;

  useEffect(() => {
    console.log('🔍 CallManagement Debug:', {
      orgToken,
      user,
      hasOrgToken: !!orgToken,
      userRole: user?.role
    });
    
    if (orgToken) {
      loadCallData();
    } else {
      console.log('❌ No organization token found');
      setError('Organization token not found. Please contact your administrator.');
      setLoading(false);
    }
  }, [orgToken]);

  const loadCallData = async () => {
    try {
      console.log('🚀 Starting to load call data with token:', orgToken);
      setLoading(true);
      setError(null);

      // Load call logs and available agents in parallel
      const [logsData, agentsData] = await Promise.all([
        tataTeleAPI.getCallLogs(orgToken!),
        tataTeleAPI.getAvailableAgents(orgToken!)
      ]);

      console.log('✅ Call data loaded successfully:', { logsData, agentsData });
      setCallLogs(logsData);
      setAvailableAgents(agentsData);
    } catch (err) {
      console.error('❌ Error loading call data:', err);
      setError('Failed to load call data');
    } finally {
      setLoading(false);
    }
  };

  const handleMakeCallClick = async () => {
    try {
      setInitiatingCall(true);
      setError(null);

      if (availableAgents.length === 0) {
        setError('No available agents to make the call');
        return;
      }

      // Get phone number from the form (you'll need to add state for this)
      const phoneNumber = '9852208695'; // For now, using the pre-filled number
      
      // Use the first available agent
      const agent = availableAgents[0];

      const result = await tataTeleAPI.initiateCall({
        organizationToken: orgToken!,
        phoneNumber,
        agentId: agent.agent_id
      });

      if (result.success) {
        console.log('Call initiated successfully:', result);
        setShowCallModal(false);
        // Refresh call logs
        await loadCallData();
      } else {
        setError(result.message || 'Failed to initiate call');
      }
    } catch (err) {
      console.error('Error initiating call:', err);
      setError('Failed to initiate call');
    } finally {
      setInitiatingCall(false);
    }
  };

  const handleInitiateCall = async (leadId: string, phoneNumber: string) => {
    try {
      setInitiatingCall(true);
      setError(null);

      if (availableAgents.length === 0) {
        setError('No available agents to make the call');
        return;
      }

      // Use the first available agent
      const agent = availableAgents[0];

      const result = await tataTeleAPI.initiateCall({
        organizationToken: orgToken!,
        leadId,
        phoneNumber,
        agentId: agent.agent_id
      });

      if (result.success) {
        setShowCallModal(false);
        await loadCallData(); // Refresh data
        setError(null);
      } else {
        setError(result.message || 'Failed to initiate call');
      }
    } catch (err) {
      console.error('Error initiating call:', err);
      setError('Failed to initiate call');
    } finally {
      setInitiatingCall(false);
    }
  };

  const handleUpdateCallOutcome = async (callId: string, outcome: TataTeleCallLog['call_outcome'], notes?: string) => {
    try {
      const success = await tataTeleAPI.updateCallOutcome(callId, { outcome: outcome!, notes });
      
      if (success) {
        await loadCallData(); // Refresh data
        setSelectedCall(null);
      } else {
        setError('Failed to update call outcome');
      }
    } catch (err) {
      console.error('Error updating call outcome:', err);
      setError('Failed to update call outcome');
    }
  };

  const handleUpdateAgentAvailability = async (agentId: string, isAvailable: boolean) => {
    try {
      const success = await tataTeleAPI.updateAgentAvailability(orgToken!, {
        agentId,
        isAvailable
      });

      if (success) {
        await loadCallData(); // Refresh data
      } else {
        setError('Failed to update agent availability');
      }
    } catch (err) {
      console.error('Error updating agent availability:', err);
      setError('Failed to update agent availability');
    }
  };

  const getCallStatusIcon = (status: TataTeleCallLog['call_status']) => {
    switch (status) {
      case 'completed':
        return 'fas fa-check-circle text-success';
      case 'answered':
        return 'fas fa-phone text-success';
      case 'initiated':
        return 'fas fa-clock text-info';
      case 'ringing':
        return 'fas fa-phone-volume text-warning';
      case 'missed':
        return 'fas fa-phone-slash text-error';
      case 'no_answer':
        return 'fas fa-times-circle text-error';
      case 'failed':
        return 'fas fa-exclamation-triangle text-error';
      case 'busy':
        return 'fas fa-phone-slash text-warning';
      default:
        return 'fas fa-question-circle text-neutral-500';
    }
  };

  const getCallTypeIcon = (type: TataTeleCallLog['call_type']) => {
    return type === 'inbound' ? 'fas fa-phone-volume' : 'fas fa-phone';
  };

  if (profileLoading || loading) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <div className="animate-pulse">
          <div className="h-8 bg-neutral-200 rounded w-1/4 mb-6"></div>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-white p-6 rounded-lg shadow">
                <div className="h-4 bg-neutral-200 rounded w-3/4 mb-4"></div>
                <div className="h-3 bg-neutral-200 rounded w-1/2"></div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-7xl">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center justify-between">
          <div className="flex items-center">
            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
              <i className="fas fa-phone text-white text-xl"></i>
            </div>
            <div>
              <h1 className="text-4xl font-bold text-neutral-800 mb-2">Call Management</h1>
              <p className="text-neutral-600 text-lg">
                Manage inbound and outbound calls with Tata Tele integration
              </p>
            </div>
          </div>
          <button
            onClick={() => setShowCallModal(true)}
            className="bg-primary text-white py-3 px-6 rounded-lg font-semibold hover:bg-primary-dark flex items-center transition-colors duration-200 cursor-pointer"
          >
            <i className="fas fa-phone mr-2"></i>
            Make Call
          </button>
        </div>
      </div>

      {/* Error Message */}
      {error && (
        <div className="mb-6 p-4 bg-error-light border border-error-light rounded-lg">
          <div className="flex">
            <div className="flex-shrink-0">
              <i className="fas fa-exclamation-triangle text-error"></i>
            </div>
            <div className="ml-3">
              <h3 className="text-sm font-medium text-error-dark mb-1">Error</h3>
              <p className="text-sm text-error">{error}</p>
            </div>
            <div className="ml-auto pl-3">
              <button
                onClick={() => setError(null)}
                className="text-red-400 hover:text-red-600 cursor-pointer"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        {/* Total Calls */}
        <div className="bg-white p-6 rounded-lg shadow-lg border">
          <div className="flex items-center">
            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4">
              <i className="fas fa-phone text-white text-xl"></i>
            </div>
            <div>
              <p className="text-sm font-medium text-neutral-600">Total Calls</p>
              <p className="text-2xl font-bold text-neutral-800">{callLogs.length}</p>
            </div>
          </div>
        </div>

        {/* Available Agents */}
        <div className="bg-white p-6 rounded-lg shadow-lg border">
          <div className="flex items-center">
            <div className="w-12 h-12 bg-success rounded-xl flex items-center justify-center mr-4">
              <i className="fas fa-users text-white text-xl"></i>
            </div>
            <div>
              <p className="text-sm font-medium text-neutral-600">Available Agents</p>
              <p className="text-2xl font-bold text-neutral-800">{availableAgents.length}</p>
            </div>
          </div>
        </div>

        {/* Completed Calls */}
        <div className="bg-white p-6 rounded-lg shadow-lg border">
          <div className="flex items-center">
            <div className="w-12 h-12 bg-info rounded-xl flex items-center justify-center mr-4">
              <i className="fas fa-check-circle text-white text-xl"></i>
            </div>
            <div>
              <p className="text-sm font-medium text-neutral-600">Completed</p>
              <p className="text-2xl font-bold text-neutral-800">
                {callLogs.filter(call => call.call_status === 'completed').length}
              </p>
            </div>
          </div>
        </div>

        {/* Missed Calls */}
        <div className="bg-white p-6 rounded-lg shadow-lg border">
          <div className="flex items-center">
            <div className="w-12 h-12 bg-error rounded-xl flex items-center justify-center mr-4">
              <i className="fas fa-phone-slash text-white text-xl"></i>
            </div>
            <div>
              <p className="text-sm font-medium text-neutral-600">Missed</p>
              <p className="text-2xl font-bold text-neutral-800">
                {callLogs.filter(call => call.call_status === 'missed' || call.call_status === 'no_answer').length}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Call Logs */}
        <div className="lg:col-span-2">
          <div className="bg-white rounded-lg shadow-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-neutral-200">
              <h2 className="text-xl font-bold text-neutral-800">Recent Calls</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-neutral-200">
                <thead className="bg-neutral-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider">
                      Call Details
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider">
                      Status
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider">
                      Duration
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider">
                      Time
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-neutral-200">
                  {callLogs.map((call) => (
                    <tr key={call.id} className="hover:bg-neutral-50 transition-colors duration-200">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center">
                          <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center mr-3">
                            <i className={`${getCallTypeIcon(call.call_type)} text-white text-sm`}></i>
                          </div>
                          <div>
                            <div className="text-sm font-medium text-neutral-900">
                              {call.call_type === 'inbound' ? call.caller_number : call.called_number}
                            </div>
                            <div className="text-sm text-neutral-500">
                              {call.leads?.full_name || 'Unknown Lead'}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${tataTeleAPI.getCallStatusColor(call.call_status)}`}>
                          <i className={`${getCallStatusIcon(call.call_status)} mr-1`}></i>
                          {call.call_status}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-900">
                        {tataTeleAPI.formatCallDuration(call.call_duration)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-500">
                        {call.call_start_time ? new Date(call.call_start_time).toLocaleString() : '-'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                        <button
                          onClick={() => setSelectedCall(call)}
                          className="text-primary hover:text-primary-dark cursor-pointer"
                        >
                          <i className="fas fa-eye"></i>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Available Agents */}
        <div>
          <div className="bg-white rounded-lg shadow-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-neutral-200">
              <h2 className="text-xl font-bold text-neutral-800">Available Agents</h2>
            </div>
            <div className="p-6">
              {availableAgents.length === 0 ? (
                <div className="text-center py-8">
                  <i className="fas fa-users text-neutral-400 text-4xl mb-4"></i>
                  <p className="text-neutral-500">No available agents</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {availableAgents.map((agent) => (
                    <div key={agent.agent_id} className="flex items-center justify-between p-4 bg-neutral-50 rounded-lg">
                      <div className="flex items-center">
                        <div className="w-10 h-10 bg-success rounded-full flex items-center justify-center mr-3">
                          <i className="fas fa-user text-white text-sm"></i>
                        </div>
                        <div>
                          <p className="text-sm font-medium text-neutral-900">{agent.agent_name}</p>
                          <p className="text-xs text-neutral-500">
                            Last seen: {new Date(agent.last_seen).toLocaleTimeString()}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center">
                        <span className="w-3 h-3 bg-success rounded-full mr-2"></span>
                        <span className="text-xs text-success font-medium">Available</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Call Details Modal */}
      {selectedCall && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-neutral-800">Call Details</h3>
              <button
                onClick={() => setSelectedCall(null)}
                className="text-neutral-400 hover:text-neutral-600 cursor-pointer"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-1">Call Type</label>
                <p className="text-sm text-neutral-900 capitalize">{selectedCall.call_type}</p>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-1">Phone Number</label>
                <p className="text-sm text-neutral-900">
                  {selectedCall.call_type === 'inbound' ? selectedCall.caller_number : selectedCall.called_number}
                </p>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-1">Status</label>
                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${tataTeleAPI.getCallStatusColor(selectedCall.call_status)}`}>
                  {selectedCall.call_status}
                </span>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-1">Duration</label>
                <p className="text-sm text-neutral-900">{tataTeleAPI.formatCallDuration(selectedCall.call_duration)}</p>
              </div>
              
              {selectedCall.call_outcome && (
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-1">Outcome</label>
                  <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${tataTeleAPI.getCallOutcomeColor(selectedCall.call_outcome)}`}>
                    {selectedCall.call_outcome}
                  </span>
                </div>
              )}
              
              {selectedCall.notes && (
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-1">Notes</label>
                  <p className="text-sm text-neutral-900">{selectedCall.notes}</p>
                </div>
              )}
              
              <div className="flex justify-end space-x-3 mt-6">
                <button
                  onClick={() => setShowOutcomeModal(true)}
                  className="bg-primary text-white px-4 py-2 rounded-lg hover:bg-primary-dark cursor-pointer"
                >
                  <i className="fas fa-edit mr-2"></i>
                  Update Outcome
                </button>
                <button
                  onClick={() => setSelectedCall(null)}
                  className="px-4 py-2 text-neutral-600 hover:text-neutral-800 cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Make Call Modal */}
      {showCallModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-neutral-800">Make Call</h3>
              <button
                onClick={() => setShowCallModal(false)}
                className="text-neutral-400 hover:text-neutral-600 cursor-pointer"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-1">Phone Number</label>
                <input
                  type="tel"
                  placeholder="Enter phone number"
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-1">Available Agent</label>
                <select className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary">
                  {availableAgents.map((agent) => (
                    <option key={agent.agent_id} value={agent.agent_id}>
                      {agent.agent_name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            
            <div className="flex justify-end space-x-3 mt-6">
              <button
                onClick={() => setShowCallModal(false)}
                className="px-4 py-2 text-neutral-600 hover:text-neutral-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleMakeCallClick}
                disabled={initiatingCall}
                className="bg-primary text-white px-4 py-2 rounded-lg hover:bg-primary-dark disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {initiatingCall ? 'Calling...' : 'Make Call'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Call Outcome Update Modal */}
      {showOutcomeModal && selectedCall && (
        <CallOutcomeUpdate
          call={selectedCall}
          onUpdate={loadCallData}
          onClose={() => setShowOutcomeModal(false)}
        />
      )}
    </div>
  );
}

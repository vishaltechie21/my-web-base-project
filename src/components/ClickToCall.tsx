import { useState } from 'react';
import { useProfile } from '../hooks/useProfile';
import { tataTeleAPI } from '../lib/tata-tele-api';
import { createCallTimelineEvent } from '../utils/timelineUtils';

interface ClickToCallProps {
  leadId: string;
  phoneNumber: string;
  leadName?: string;
  assignedAgentId?: string | null;
  className?: string;
}

export default function ClickToCall({ leadId, phoneNumber, leadName: _leadName, assignedAgentId, className = '' }: ClickToCallProps) {
  const { data: user } = useProfile();
  const [isCalling, setIsCalling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Only show call button to agents
  if (user?.role !== 'agent') {
    return null;
  }

  const handleCall = async () => {
    // Use inherited token if organization_token is not available
    const orgToken = user?.organization_token || user?.organization_token_inherited;

    console.log(`🔑 [ClickToCall] User data:`, {
      hasUser: !!user,
      hasOrgToken: !!user?.organization_token,
      hasInheritedToken: !!user?.organization_token_inherited,
      orgToken: orgToken || 'NOT FOUND',
      userRole: user?.role
    });

    if (!orgToken) {
      setError('Organization token not found');
      return;
    }

    try {
      setIsCalling(true);
      setError(null);
      setSuccess(null);

      // STRICT: Only call assigned agent, no fallback
      if (!assignedAgentId) {
        setError('No agent assigned to this lead. Please assign an agent first.');
        return;
      }

      // Get available agents
      const availableAgents = await tataTeleAPI.getAvailableAgents(orgToken);
      console.log(`📊 [ClickToCall] Available agents: ${availableAgents.length}`, availableAgents.map(a => ({ id: a.agent_id, name: a.agent_name, available: a.is_available })));
      console.log(`📊 [ClickToCall] Looking for assigned agent: ${assignedAgentId}`);
      console.log(`🔍 [ClickToCall] Available agent IDs:`, availableAgents.map(a => a.agent_id));
      console.log(`🔍 [ClickToCall] Match check:`, availableAgents.some(a => a.agent_id === assignedAgentId));

      // Find the assigned agent
      const assignedAgent = availableAgents.find(a => a.agent_id === assignedAgentId);

      if (!assignedAgent) {
        setError('The assigned agent is not available. Please try again later or assign a different agent.');
        return;
      }

      console.log(`✅ [ClickToCall] Using assigned agent: ${assignedAgent.agent_name}`);
      console.log(`🚀 [ClickToCall] Initiating call with agent: ${assignedAgent.agent_name} (ID: ${assignedAgent.agent_id})`);

      const result = await tataTeleAPI.initiateCall({
        organizationToken: orgToken,
        leadId,
        phoneNumber,
        agentId: assignedAgent.agent_id
      });

      if (result.success) {
        setSuccess(`Call initiated successfully! Call ID: ${result.callId}`);

        // Create timeline event for the call
        try {
          await createCallTimelineEvent(
            leadId,
            phoneNumber,
            'outbound',
            undefined, // No outcome yet, will be updated when call ends
            0 // duration (will be updated when call ends)
          );
        } catch (timelineError) {
          console.error('⚠️ Failed to create timeline event (call still initiated):', timelineError);
        }

        // Clear success message after 5 seconds
        setTimeout(() => setSuccess(null), 5000);
      } else {
        setError(result.message || 'Failed to initiate call');
      }
    } catch (err) {
      console.error('Error initiating call:', err);
      setError('Failed to initiate call');
    } finally {
      setIsCalling(false);
    }
  };

  return (
    <div className={`relative ${className}`}>
      <button
        onClick={handleCall}
        disabled={isCalling || !phoneNumber}
        className={`w-10 h-10 rounded-full font-medium text-sm flex items-center justify-center transition-all duration-200 shadow-lg ${isCalling || !phoneNumber
            ? 'bg-neutral-300 text-neutral-500 cursor-not-allowed shadow-none'
            : 'bg-success text-white hover:bg-success-dark cursor-pointer hover:shadow-xl hover:scale-105'
          }`}
        title={isCalling ? 'Calling...' : 'Call Now'}
      >
        {isCalling ? (
          <i className="fas fa-spinner fa-spin"></i>
        ) : (
          <i className="fas fa-phone"></i>
        )}
      </button>

      {(error || success) && (
        <div className="absolute top-12 left-1/2 transform -translate-x-1/2 z-50 min-w-[200px]">
          {error && (
            <div className="text-xs text-error bg-error-light p-2 rounded shadow-lg">
              <i className="fas fa-exclamation-triangle mr-1"></i>
              {error}
            </div>
          )}

          {success && (
            <div className="text-xs text-success bg-success-light p-2 rounded shadow-lg">
              <i className="fas fa-check-circle mr-1"></i>
              {success}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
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

export default function ClickToCall({ leadId, phoneNumber, leadName, assignedAgentId, className = '' }: ClickToCallProps) {
  const { data: user } = useProfile();
  const [isCalling, setIsCalling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleCall = async () => {
    if (!user?.organization_token) {
      setError('Organization token not found');
      return;
    }

    try {
      setIsCalling(true);
      setError(null);
      setSuccess(null);

      // Get available agents
      const availableAgents = await tataTeleAPI.getAvailableAgents(user.organization_token);
      
      if (availableAgents.length === 0) {
        setError('No available agents to make the call');
        return;
      }

      // Try to use assigned agent first, then fall back to first available
      let agent = availableAgents[0];
      
      if (assignedAgentId) {
        const assignedAgent = availableAgents.find(a => a.agent_id === assignedAgentId);
        if (assignedAgent) {
          agent = assignedAgent;
          console.log(`✅ Using assigned agent: ${assignedAgent.agent_name}`);
        } else {
          console.log(`⚠️ Assigned agent not available, using first available agent`);
        }
      }

      const result = await tataTeleAPI.initiateCall({
        organizationToken: user.organization_token,
        leadId,
        phoneNumber,
        agentId: agent.agent_id
      });

      if (result.success) {
        setSuccess(`Call initiated successfully! Call ID: ${result.callId}`);
        
        // Create timeline event for the call
        await createCallTimelineEvent(
          leadId,
          phoneNumber,
          'outbound',
          'initiated', // outcome
          0 // duration (will be updated when call ends)
        );
        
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
    <div className={`space-y-2 ${className}`}>
      <button
        onClick={handleCall}
        disabled={isCalling || !phoneNumber}
        className={`w-10 h-10 rounded-full font-medium text-sm flex items-center justify-center transition-all duration-200 shadow-lg ${
          isCalling || !phoneNumber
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

      {error && (
        <div className="text-xs text-error bg-error-light p-2 rounded">
          <i className="fas fa-exclamation-triangle mr-1"></i>
          {error}
        </div>
      )}

      {success && (
        <div className="text-xs text-success bg-success-light p-2 rounded">
          <i className="fas fa-check-circle mr-1"></i>
          {success}
        </div>
      )}
    </div>
  );
}

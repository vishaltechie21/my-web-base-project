import { useState } from 'react';
import { useProfile } from '../hooks/useProfile';
import { tataTeleAPI } from '../lib/tata-tele-api';
import { createCallTimelineEvent } from '../utils/timelineUtils';

interface ClickToCallProps {
  leadId: string;
  phoneNumber: string;
  leadName?: string;
  className?: string;
}

export default function ClickToCall({ leadId, phoneNumber, leadName, className = '' }: ClickToCallProps) {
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

      // Use the first available agent
      const agent = availableAgents[0];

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
        className={`w-full py-2 px-3 rounded-lg font-medium text-sm flex items-center justify-center transition-colors duration-200 ${
          isCalling || !phoneNumber
            ? 'bg-neutral-300 text-neutral-500 cursor-not-allowed'
            : 'bg-primary text-white hover:bg-primary-dark cursor-pointer'
        }`}
      >
        {isCalling ? (
          <>
            <i className="fas fa-spinner fa-spin mr-2"></i>
            Calling...
          </>
        ) : (
          <>
            <i className="fas fa-phone mr-2"></i>
            Call Now
          </>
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

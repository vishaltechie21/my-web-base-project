import { useState } from 'react';
import { useProfile } from '../hooks/useProfile';
import { tataTeleAPI, type InitiateCallResponse } from '../lib/tata-tele-api';
import { aiCallingAPI, type AICallInitiateResponse } from '../lib/ai-calling-api';
import { useAIMode } from './AIModeToggle';
import { createCallTimelineEvent } from '../utils/timelineUtils';
import Swal from 'sweetalert2';
import { createPortal } from 'react-dom';

interface ClickToCallProps {
  leadId: string;
  phoneNumber: string;
  leadName?: string;
  assignedAgentId?: string | null;
  className?: string;
  currentStatus?: string | null;
  onStatusChangeInitiated?: (oldStatus: string, newStatus: string) => void;
}

export default function ClickToCall({ leadId, phoneNumber, leadName, assignedAgentId, className = '', currentStatus, onStatusChangeInitiated }: ClickToCallProps) {
  const { data: user } = useProfile();
  const { aiModeEnabled } = useAIMode();
  const [isCalling, setIsCalling] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);

  // Only show call button to agents
  if (user?.role !== 'agent') {
    return null;
  }

  const showErrorAlert = (message: string) => {
    setSuccess(null);
    void Swal.fire({
      title: 'Call Unavailable',
      text: message,
      icon: 'error',
      confirmButtonText: 'OK'
    });
  };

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
      showErrorAlert('Organization token not found');
      return;
    }

    try {
      setIsCalling(true);
      setSuccess(null);

      // STRICT: Only call assigned agent, no fallback
      if (!assignedAgentId) {
        showErrorAlert('No agent assigned to this lead. Please assign an agent first.');
        return;
      }

      let result: InitiateCallResponse | AICallInitiateResponse;

      if (aiModeEnabled) {
        // Use AI calling - no need to check Tata Tele agents
        console.log(`🤖 [ClickToCall] Initiating AI call with agent ID: ${assignedAgentId}`);
        result = await aiCallingAPI.initiateCall({
          organizationToken: orgToken,
          leadId,
          phoneNumber,
          agentId: assignedAgentId, // Use assignedAgentId directly for AI calling
          leadName: leadName || undefined
        });
      } else {
        // Use Tata Tele - need to check available agents
        console.log(`📞 [ClickToCall] Initiating Tata Tele call`);
        
        // Get available agents
        const availableAgents = await tataTeleAPI.getAvailableAgents(orgToken);
        console.log(`📊 [ClickToCall] Available agents: ${availableAgents.length}`, availableAgents.map(a => ({ id: a.agent_id, name: a.agent_name, available: a.is_available })));
        console.log(`📊 [ClickToCall] Looking for assigned agent: ${assignedAgentId}`);
        console.log(`🔍 [ClickToCall] Available agent IDs:`, availableAgents.map(a => a.agent_id));
        console.log(`🔍 [ClickToCall] Match check:`, availableAgents.some(a => a.agent_id === assignedAgentId));

        // Find the assigned agent
        const assignedAgent = availableAgents.find(a => a.agent_id === assignedAgentId);

        if (!assignedAgent) {
          showErrorAlert('The assigned agent is not available. Please try again later or assign a different agent.');
          return;
        }

        console.log(`✅ [ClickToCall] Using assigned agent: ${assignedAgent.agent_name} (ID: ${assignedAgent.agent_id})`);
        result = await tataTeleAPI.initiateCall({
          organizationToken: orgToken,
          leadId,
          phoneNumber,
          agentId: assignedAgent.agent_id
        });
      }

      if (result.success) {
        // Type-safe property access based on response type
        const callId = 'callSid' in result ? result.callSid : ('callId' in result ? result.callId : '');
        const isAICall = 'callSid' in result;
        setSuccess(`Call initiated successfully! ${isAICall ? 'AI agent will handle the call.' : `Call ID: ${callId}`}`);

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

        // Trigger status change to "Attempted to Contact" if callback is provided
        if (onStatusChangeInitiated) {
          const oldStatus = currentStatus || 'Not Contacted';
          const newStatus = 'Attempted to Contact';

          // Only trigger if status is "Not Contacted" (or other initial states)
          // Do NOT trigger if already "Contacted" or "Attempted to Contact"
          if (oldStatus !== 'Contacted' && oldStatus !== 'Attempted to Contact') {
            console.log('[ClickToCall] Triggering status change modal. Old:', oldStatus, 'New:', newStatus);
            // Use setTimeout to ensure call success message is shown first
            setTimeout(() => {
              onStatusChangeInitiated(oldStatus, newStatus);
            }, 500);
          }
        }

        // Clear success message after 15 seconds
        setTimeout(() => setSuccess(null), 15000);
      } else {
        showErrorAlert(result.message || 'Failed to initiate call');
      }
    } catch (err) {
      console.error('Error initiating call:', err);
      showErrorAlert('Failed to initiate call');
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

      {success &&
        createPortal(
          <div className="fixed top-5 left-1/2 -translate-x-1/2 z-[99999] pointer-events-none">
            <div className="flex items-center gap-2 bg-white border border-success/30 text-success px-4 py-3 rounded-xl shadow-2xl animate-slide-down">
              <i className="fas fa-check-circle text-success text-base"></i>
              <span className="text-sm font-medium">{success}</span>
            </div>
          </div>,
          document.body
        )}

    </div>
  );
}


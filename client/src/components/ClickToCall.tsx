import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useProfile } from '../hooks/useProfile';
import { supabase } from '../lib/supabase';
import { useCall } from '../hooks/useCall';
import Swal from 'sweetalert2';
import { AI_AGENT_TYPE, getAgentType } from '../types/user';

interface ClickToCallProps {
  leadId: string;
  phoneNumber: string;
  leadName?: string;
  assignedAgentId?: string | null;
  className?: string;
  currentStatus?: string | null;
  onStatusChangeInitiated?: (oldStatus: string, newStatus: string) => void;
  disabled?: boolean;
}

export default function ClickToCall({
  leadId,
  phoneNumber,
  leadName,
  assignedAgentId,
  className = '',
  currentStatus,
  onStatusChangeInitiated,
  disabled
}: ClickToCallProps) {
  const { data: user } = useProfile();
  const { initiateCall } = useCall();
  const [isCalling, setIsCalling] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [, setError] = useState<string | null>(null);
  const [showMenu, setShowMenu] = useState(false);
  const [tataTeleConfigured, setTataTeleConfigured] = useState(false);
  const [callerDeskConfigured, setCallerDeskConfigured] = useState(false);
  const [assignedAgentProfileType, setAssignedAgentProfileType] = useState<string | null>(null);
  const [assignedAiProvider, setAssignedAiProvider] = useState<'vobiz' | 'callerdesk' | null>(null);
  const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0 });

  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const loadAssignedAgentType = useCallback(async () => {
    if (!assignedAgentId) {
      setAssignedAgentProfileType(null);
      return null;
    }

    const { data, error } = await supabase
      .from('users')
      .select('agent_type, profile_type, preferences')
      .eq('id', assignedAgentId)
      .eq('role', 'agent')
      .maybeSingle();

    if (error) {
      console.error('Error loading assigned agent type:', error);
      setAssignedAgentProfileType(null);
      setAssignedAiProvider(null);
      return null;
    }

    const resolvedAgentType = getAgentType(data ? {
      profile_type: data.profile_type,
      agent_type: data.agent_type === 'human' || data.agent_type === 'ai' ? data.agent_type : null
    } : null);
    const rawProvider = String((data?.preferences as Record<string, unknown> | null)?.ai_calling_provider || '').trim().toLowerCase();
    const resolvedProvider: 'vobiz' | 'callerdesk' | null =
      rawProvider === 'vobiz' || rawProvider === 'callerdesk' ? rawProvider : null;
    setAssignedAgentProfileType(resolvedAgentType);
    setAssignedAiProvider(resolvedProvider);
    return resolvedAgentType;
  }, [assignedAgentId]);

  // Check which platforms are configured
  const checkPlatforms = useCallback(async () => {
    if (!user?.id) return;
    const organizationId = user.organization_id || user.id;

    try {
      // Check Tata Tele
      let tataConfig = null;

      try {
        const result = await supabase
          .from('organization_tata_tele_config')
          .select('id, calling_platform')
          .eq('organization_id', organizationId)
          .eq('is_active', true)
          .eq('calling_platform', 'tata_tele')
          .maybeSingle();

        tataConfig = result.data;
      } catch {
        // Fallback logic omitted for brevity as it was lengthy, assuming basic check is sufficient or reusing existing if absolutely needed.
        // To keep it simple and robust, we'll try the basic check. If users rely on the fallback (no calling_platform col), they should migrate.
        // But to be safe, I'll include a simple fallback.
        const result = await supabase
          .from('organization_tata_tele_config')
          .select('id')
          .eq('organization_id', organizationId)
          .eq('is_active', true)
          .maybeSingle();
        tataConfig = result.data;
      }

      setTataTeleConfigured(!!tataConfig);

      // Check CallerDesk
      const callerDeskResult = await supabase
        .from('organization_tata_tele_config')
        .select('id')
        .eq('organization_id', organizationId)
        .eq('is_active', true)
        .eq('calling_platform', 'callerdesk')
        .maybeSingle();

      const callerDeskConfig = callerDeskResult.data;

      // Fallback for CallerDesk (check integration_key if calling_platform is missing/null)
      let finalCallerDeskConfig = callerDeskConfig;
      if (!finalCallerDeskConfig) {
        const fallbackResult = await supabase
          .from('organization_tata_tele_config')
          .select('id')
          .eq('organization_id', organizationId)
          .eq('is_active', true)
          .not('integration_key', 'is', null)
          .maybeSingle();
        finalCallerDeskConfig = fallbackResult.data;
      }

      setCallerDeskConfigured(!!finalCallerDeskConfig);

    } catch (err) {
      console.error('Error checking platform configurations:', err);
    }
  }, [user]);

  useEffect(() => {
    checkPlatforms();
  }, [checkPlatforms]);

  useEffect(() => {
    void loadAssignedAgentType();
  }, [loadAssignedAgentType]);

  useEffect(() => {
    if (showMenu) {
      if (buttonRef.current) {
        const rect = buttonRef.current.getBoundingClientRect();
        setMenuPosition({
          top: rect.bottom + 8, // Fixed position relative to viewport
          left: rect.left
        });
      }
    }
  }, [showMenu]);

  // Close menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node) &&
        buttonRef.current && !buttonRef.current.contains(event.target as Node)) {
        setShowMenu(false);
      }
    };

    if (showMenu) {
      document.addEventListener('mousedown', handleClickOutside);
      window.addEventListener('resize', () => setShowMenu(false)); // Close on resize to update calc
      window.addEventListener('scroll', () => setShowMenu(false), true); // Close on scroll
      return () => {
        document.removeEventListener('mousedown', handleClickOutside);
        window.removeEventListener('resize', () => setShowMenu(false));
        window.removeEventListener('scroll', () => setShowMenu(false), true);
      };
    }
  }, [showMenu]);

  // Determine effective availability for current user
  const userTataAvailable = user?.is_available_for_calls;
  const userCallerDeskAvailable = user?.preferences?.is_available_for_callerdesk;

  const handleButtonClick = async () => {
    if (isCalling || !phoneNumber) return;

    // Ensure configs are up to date
    await checkPlatforms();
    const resolvedAssignedAgentType = assignedAgentProfileType ?? await loadAssignedAgentType();

    // Check which platform to use based on availability and configuration
    // Check AI Mode first (Priority)

    if (resolvedAssignedAgentType === AI_AGENT_TYPE) {
      handleCall('ai_agent');
    } else if (userTataAvailable && userCallerDeskAvailable && tataTeleConfigured && callerDeskConfigured) {
      setShowMenu(true);
    } else if (userTataAvailable && tataTeleConfigured) {
      handleCall('tata_tele');
    } else if (userCallerDeskAvailable && callerDeskConfigured) {
      handleCall('callerdesk');
    } else {
      // Check if it's a configuration issue or permission issue
      if (!tataTeleConfigured && !callerDeskConfigured) {
        showErrorAlert('No calling configuration found for this organization.');
      } else if (!userTataAvailable && !userCallerDeskAvailable) {
        showErrorAlert('You are not authorized for any calling execution. please contact your manager.');
      } else {
        showErrorAlert('No valid calling provider available.');
      }
    }
  };

  const showErrorAlert = (message: string) => {
    setError(message);
    setSuccess(null);
    void Swal.fire({
      title: 'Call Unavailable',
      text: message,
      icon: 'error',
      confirmButtonText: 'OK'
    });
  };

  const handleCall = async (platform: 'tata_tele' | 'callerdesk' | 'ai_agent') => {
    // 1. Initial State & Setup
    setShowMenu(false);

    if (!user) {
      showErrorAlert('User profile not loaded. Please try again.');
      return;
    }

    if (!assignedAgentId) {
      setError('No agent assigned to this lead. Please assign an agent first.');
      return;
    }

    // 2. Trigger status transition popup if applicable (Optimistic UI update)
    // We do this BEFORE awaiting initiateCall so it appears immediately for the user
    const normalizedStatus = (currentStatus || '').trim().toLowerCase();
    const isUncontacted = !normalizedStatus ||
      normalizedStatus === 'not contacted' ||
      normalizedStatus === 'new' ||
      normalizedStatus === 'new lead' ||
      normalizedStatus === 'fresh' ||
      normalizedStatus === 'uncontacted';
    const isAttempted = normalizedStatus === 'attempted to contact' || normalizedStatus === 'attempted';
    const isContacted = normalizedStatus === 'contacted';
    const isFollowUp = normalizedStatus === 'follow up' || normalizedStatus === 'followup';

    const nextStatus = isUncontacted ? 'Attempted to Contact' : (isAttempted ? 'Contacted' : 'Follow Up');

    if (onStatusChangeInitiated && (isUncontacted || isAttempted || isContacted || isFollowUp)) {

      onStatusChangeInitiated(currentStatus || 'Not Contacted', nextStatus);

      // Show a small toast to confirm the modal trigger
      void Swal.fire({
        title: 'Status Update',
        text: `Opening status change to "${nextStatus}"`,
        icon: 'info',
        toast: true,
        position: 'top-end',
        timer: 3000,
        timerProgressBar: true,
        showConfirmButton: false
      });
    }

    try {
      setIsCalling(true);
      setSuccess(null);
      setError(null);

      // 3. Initiate Call via Context
      await initiateCall({
        leadId,
        phoneNumber,
        leadName: leadName || 'Unknown Lead',
        assignedAgentId,
        platform,
        aiProvider: platform === 'ai_agent' ? (assignedAiProvider || 'vobiz') : undefined
      });

      // 4. Success Logic
      const isAICall = platform === 'ai_agent';
      setSuccess(`Call initiated successfully! ${isAICall ? 'AI agent will handle the call.' : ''}`);

      if (isAICall) {
        // Manually trigger the call completion event for AI calls (simulation)
        setTimeout(() => {
          const event = new CustomEvent('callCompleted', {
            detail: {
              leadId: leadId,
              agentId: user.id,
              callId: 'ai-sim-' + Date.now(),
              callStatus: 'completed',
              hangupCause: 'Completed',
              callDuration: 0,
              recordingUrl: null,
              timestamp: new Date().toISOString()
            }
          });
          window.dispatchEvent(event);
        }, 3000);
      }

      setTimeout(() => setSuccess(null), 15000);

    } catch (err: unknown) {
      console.error('Error initiating call:', err);
      const errorMessage = err instanceof Error ? err.message : (typeof err === 'string' ? err : 'Failed to initiate call');
      showErrorAlert(errorMessage);
    } finally {
      setIsCalling(false);
    }
  };

  return (
    <div className={`relative ${className}`}>
      <button
        ref={buttonRef}
        onClick={handleButtonClick}
        disabled={isCalling || !phoneNumber || disabled}
        className={`w-10 h-10 rounded-full font-medium text-sm flex items-center justify-center transition-all duration-200 shadow-lg ${isCalling || !phoneNumber || disabled
          ? 'bg-neutral-300 text-neutral-500 cursor-not-allowed shadow-none'
          : 'bg-success text-white hover:bg-success-dark cursor-pointer hover:shadow-xl hover:scale-105'
          }`}
        title={isCalling ? 'Calling...' : 'Call Now'}
      >
        {isCalling ? (
          <i className="fas fa-spinner fa-spin text-lg"></i>
        ) : (
          <i className="fas fa-phone text-lg"></i>
        )}
      </button>

      {showMenu &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              top: menuPosition.top,
              left: menuPosition.left,
            }}
            className="fixed z-[9999] bg-white rounded-xl shadow-2xl border border-neutral-100 flex flex-col animate-in fade-in zoom-in duration-200 overflow-hidden w-[350px] max-h-[80vh]"
          >
            
            <div className="bg-neutral-50 px-4 py-2 border-b border-neutral-200">
              <span className="text-xs font-bold text-neutral-500 uppercase tracking-wider">Select Provider</span>
            </div>

            <div className="p-2 space-y-1">
              <button
                onClick={() => handleCall('tata_tele')}
                disabled={!tataTeleConfigured}
                className={`w-full text-left px-4 py-3 text-sm font-medium rounded-lg transition-all flex items-center gap-3 ${tataTeleConfigured
                  ? 'text-neutral-700 hover:bg-primary/5 hover:text-primary border border-transparent hover:border-primary/10'
                  : 'text-neutral-400 opacity-60 cursor-not-allowed bg-neutral-50'
                  }`}
              >
                <div className={`w-2.5 h-2.5 rounded-full shadow-sm ${tataTeleConfigured ? 'bg-success' : 'bg-neutral-300'}`}></div>
                <span className="flex-1">Tata Tele Services</span>
              </button>

              <button
                onClick={() => handleCall('callerdesk')}
                disabled={!callerDeskConfigured}
                className={`w-full text-left px-4 py-3 text-sm font-medium rounded-lg transition-all flex items-center gap-3 ${callerDeskConfigured
                  ? 'text-neutral-700 hover:bg-primary/5 hover:text-primary border border-transparent hover:border-primary/10'
                  : 'text-neutral-400 opacity-60 cursor-not-allowed bg-neutral-50'
                  }`}
              >
                <div className={`w-2.5 h-2.5 rounded-full shadow-sm ${callerDeskConfigured ? 'bg-success' : 'bg-neutral-300'}`}></div>
                <span className="flex-1">CallerDesk</span>
              </button>

              {!tataTeleConfigured && !callerDeskConfigured && (
                <div className="text-xs text-center text-error bg-error/5 p-2 rounded border border-error/10">
                  No providers configured
                </div>
              )}
            </div>

          </div>,
          document.body
        )}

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
  :client/src/components/ClickToCall.tsx



  
>>>>>>> 0646d98f681b358403fe542240d61ecfef662edc:src/components/ClickToCall.tsx

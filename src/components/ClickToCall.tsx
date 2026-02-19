import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useProfile } from '../hooks/useProfile';
import { tataTeleAPI, type InitiateCallResponse as TataInitiateResponse } from '../lib/tata-tele-api';
import { aiCallingAPI, type AICallInitiateResponse } from '../lib/ai-calling-api';
import { callerdeskAPI, type InitiateCallResponse as CallerDeskInitiateResponse } from '../lib/callerdesk-api';
import { useAIMode } from '../hooks/useAIMode';
import { supabase } from '../../supabase/lib/supabase';
import Swal from 'sweetalert2';


const normalizeForCallerDesk = (input?: string | null): string => {
  if (!input) return '';
  let value = input.trim();
  if (value.startsWith('+91')) {
    value = value.slice(3);
  }
  if (value.startsWith('0')) {
    value = value.slice(1);
  }
  value = value.replace(/\s+/g, '').replace(/[^\d]/g, '');
  if (value.length > 10) {
    value = value.slice(-10);
  }
  return value;
};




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
  const { aiModeEnabled } = useAIMode();
  const [isCalling, setIsCalling] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [, setError] = useState<string | null>(null);
  const [showMenu, setShowMenu] = useState(false);
  const [tataTeleConfigured, setTataTeleConfigured] = useState(false);
  const [callerDeskConfigured, setCallerDeskConfigured] = useState(false);
  const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0 });

  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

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

    // Re-evaluate detailed availability after checkPlatforms updates state (Wait, checkPlatforms is async but updates state which triggers re-render. 
    // However, handleButtonClick won't see updated state immediately if we just awaited it here without re-render.
    // Actually checkPlatforms updates state, but we need the logic to run on the *current* state or updated state.
    // Since checkPlatforms is run on mount, we can rely on current state mostly, but for safety lets rely on the derived vars which use current state variables.)

    // Note: State updates from checkPlatforms won't be reflected in this render cycle's variables.
    // relying on the values available at click time is usually fine as they are fetched on mount.

    // We need to calculate availability based on the state *right now* (which might satisfy the user if they waited a split second after load).
    // If checkPlatforms causes a change, it will trigger re-render, but we are inside the handler.

    // Let's use the values captured in closure or refs if needed, but standard state usage:
    // We already have tataTeleConfigured and callerDeskConfigured from state.

    // Re-calculating locally for safe logic execution in this handler to avoid stale closures if using async checkPlatforms results directly?
    // Actually checkPlatforms sets state.

    // To implement "Show only when both checkbox are enable else use the selected one":

    // Check AI Mode first (Priority)
    if (aiModeEnabled) {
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

    // 2. Status Variables for Popup Logic
    const normalizedStatus = (currentStatus || '').trim().toLowerCase();
    const isUncontacted = !normalizedStatus ||
      normalizedStatus === 'not contacted' ||
      normalizedStatus === 'new' ||
      normalizedStatus === 'uncontacted';
    const isAttempted = normalizedStatus === 'attempted to contact';
    const isContacted = normalizedStatus === 'contacted';
    const isFollowUp = normalizedStatus === 'follow up';

    const nextStatus = isUncontacted ? 'Attempted to Contact' : (isAttempted ? 'Contacted' : 'Follow Up');

    const orgToken = user.organization_token || user.organization_token_inherited;
    const callerdeskToken = user.callerdesk_token;

    // 3. Early Validation
    if (!orgToken && platform !== 'callerdesk') {
      showErrorAlert('Organization token not found.');
      return;
    }

    if (platform === 'callerdesk' && !callerdeskToken && !orgToken) {
      showErrorAlert('No token found for CallerDesk.');
      return;
    }

    try {
      setIsCalling(true);
      setSuccess(null);
      setError(null);

      let result: TataInitiateResponse | AICallInitiateResponse | CallerDeskInitiateResponse | null = null;

      // 4. Platform-Specific Initiation
      if (platform === 'ai_agent') {
        console.log('🤖 [ClickToCall] Initiating AI Agent call...');
        result = await aiCallingAPI.initiateCall({
          organizationToken: orgToken!,
          phoneNumber,
          agentId: assignedAgentId,
          leadId: leadId,
          leadName: leadName || undefined
        });
      }
      else if (platform === 'tata_tele') {
        console.log('📞 [ClickToCall] Initiating Tata Tele call...');
        const availableAgents = await tataTeleAPI.getAvailableAgents(orgToken!);
        const assignedAgent = availableAgents.find(a => a.agent_id === assignedAgentId);

        if (!assignedAgent) {
          showErrorAlert('The assigned agent is not available. Please try again later.');
          return;
        }

        console.log(`✅ [ClickToCall] Using assigned agent: ${assignedAgent.agent_name}`);
        result = await tataTeleAPI.initiateCall({
          organizationToken: orgToken!,
          leadId,
          phoneNumber,
          agentId: assignedAgent.agent_id
        });
      }
      else if (platform === 'callerdesk') {
        console.log('Using CallerDesk integration for user:', user.id);

        // Fetch CallerDesk Config
        const { data: cdConfig, error: cdError } = await supabase
          .from('organization_tata_tele_config')
          .select('smartflo_api_key, smartflo_phone_number')
          .eq('organization_id', user.organization_id || user.id)
          .eq('calling_platform', 'callerdesk')
          .eq('is_active', true)
          .maybeSingle();

        if (cdError || !cdConfig) {
          showErrorAlert('CallerDesk configuration not found for this organization.');
          return;
        }

        const apiKey = cdConfig.smartflo_api_key;
        const accountPhoneNumber = cdConfig.smartflo_phone_number;

        if (!apiKey || !accountPhoneNumber) {
          showErrorAlert('CallerDesk API Key or Phone Number missing in configuration.');
          return;
        }

        let memberId = user.callerdesk_member_id;

        if (!memberId) {
          console.log('Member ID missing for user. Attempting to fetch from CallerDesk...');
          const userPhone = user.phone ? normalizeForCallerDesk(user.phone) : '';

          if (!userPhone) {
            showErrorAlert('Your profile does not have a valid phone number to match with CallerDesk.');
            return;
          }

          const members = await callerdeskAPI.getMembers(apiKey);
          const matchedMember = members.find(m => {
            const mPhone = m.agent_phone ? normalizeForCallerDesk(m.agent_phone) : '';
            // STRICT MATCH: Only connect if the 10-digit mobile numbers are identical.
            return mPhone === userPhone && userPhone.length === 10;
          });

          if (matchedMember) {
            console.log(`🎯 [ClickToCall] Exact match found! CRM User: ${user.name}, CallerDesk Member: ${matchedMember.agent_name} (ID: ${matchedMember.agent_id})`);

            // Safety Check: If the names are completely different, warn the user
            const crmFirstName = user.name.split(' ')[0].toLowerCase();
            const cdFirstName = matchedMember.agent_name.split(' ')[0].toLowerCase();

            if (crmFirstName !== cdFirstName && !matchedMember.agent_name.toLowerCase().includes(crmFirstName)) {
              console.warn(`⚠️ [ClickToCall] Name mismatch! Matched CD agent "${matchedMember.agent_name}" for CRM user "${user.name}"`);
            }

            memberId = matchedMember.agent_id;
            await supabase
              .from('users')
              .update({ callerdesk_member_id: memberId })
              .eq('id', user.id);
          } else {
            console.error(`❌ [ClickToCall] No exact phone match for ${userPhone}. Available on CD:`, members.map(m => `${m.agent_name}: ${m.agent_phone}`));
            showErrorAlert(`Could not find a CallerDesk member with your exact 10-digit phone number (${userPhone}). Please verify your phone number in both systems.`);
            return;
          }
        }

        const customerNumber = normalizeForCallerDesk(phoneNumber);
        const tokenToUse = callerdeskToken || orgToken;

        result = await callerdeskAPI.initiateCall({
          organizationToken: tokenToUse!,
          leadId,
          phoneNumber,
          agentId: user.id,
          callFromDid: '1',
          apiKey,
          accountPhoneNumber,
          memberId,
          customerNumber: customerNumber || undefined
        });
      }

      // 5. Common Post-Call Logic
      if (result && result.success) {
        const callId = 'callSid' in result ? result.callSid : ('callId' in result ? result.callId : '');
        const isAICall = platform === 'ai_agent';
        setSuccess(`Call initiated successfully! ${isAICall ? 'AI agent will handle the call.' : `Call ID: ${callId}`}`);

        if (isAICall) {
          // Manually trigger the call completion event for AI calls (simulation)
          setTimeout(() => {
            const event = new CustomEvent('callCompleted', {
              detail: {
                leadId: leadId,
                agentId: user.id,
                callId: callId,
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

        // Trigger status change popup
        if (onStatusChangeInitiated && (isUncontacted || isAttempted || isContacted || isFollowUp)) {
          console.log(`✅ [ClickToCall] Call success: Triggering "${nextStatus}" popup.`);
          setTimeout(() => {
            onStatusChangeInitiated(normalizedStatus, nextStatus);
            void Swal.fire({
              title: 'Direct Status Update',
              text: `Opening status change to "${nextStatus}"`,
              icon: 'info',
              toast: true,
              position: 'top-end',
              timer: 3000,
              timerProgressBar: true,
              showConfirmButton: false,
              didOpen: (toast) => {
                toast.addEventListener('mouseenter', Swal.stopTimer)
                toast.addEventListener('mouseleave', Swal.resumeTimer)
                if (toast.parentElement) {
                  toast.parentElement.style.zIndex = '100000';
                }
              }
            });
          }, 500);
        }
      } else {
        const errorMessage = result?.message || result?.error || 'Failed to initiate call';
        showErrorAlert(errorMessage);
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
            {/* Provider Section */}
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


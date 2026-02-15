import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useProfile } from '../hooks/useProfile';
import { tataTeleAPI } from '../lib/tata-tele-api';
import { aiCallingAPI } from '../lib/ai-calling-api';
import { callerdeskAPI } from '../lib/callerdesk-api';
import type { InitiateCallResponse as TataInitiateResponse } from '../lib/tata-tele-api';
import type { AICallInitiateResponse } from '../lib/ai-calling-api';
import type { InitiateCallResponse as CallerDeskInitiateResponse } from '../lib/callerdesk-api';
import { useAIMode } from '../hooks/useAIMode';
import { supabase } from '../../supabase/lib/supabase';
import Swal from 'sweetalert2';

const normalizeForCallerDesk = (input?: string | null): string => {
    if (!input) return '';
    let value = input.trim();
    if (value.startsWith('+91')) value = value.slice(3);
    if (value.startsWith('0')) value = value.slice(1);
    value = value.replace(/\s+/g, '').replace(/[^\d]/g, '');
    if (value.length > 10) value = value.slice(-10);
    return value;
};

interface LeadProfileClickToCallProps {
    leadId: string;
    phoneNumber: string;
    leadName?: string;
    assignedAgentId?: string | null;
    className?: string;
    currentStatus?: string | null;
    onStatusChangeInitiated?: (oldStatus: string, newStatus: string) => void;
    disabled?: boolean;
}

// Advanced States for the Call System
type CallState = 'idle' | 'dialing' | 'ringing' | 'answered' | 'finalizing' | 'failed';

/**
 * A highly accurate, real-time animated click-to-call component.
 * This version uses WebSockets for status synchronization and supports state recovery on refresh.
 */
export default function LeadProfileClickToCall({
    leadId,
    phoneNumber,
    leadName,
    assignedAgentId,
    className = '',
    currentStatus,
    onStatusChangeInitiated,
    disabled
}: LeadProfileClickToCallProps) {
    const { data: user } = useProfile();
    const { aiModeEnabled } = useAIMode();

    // --- Real-time State Management ---
    const [callState, setCallState] = useState<CallState>('idle');
    const [duration, setDuration] = useState(0);
    const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' | 'info' } | null>(null);

    const [configs, setConfigs] = useState({
        tata: false,
        callerdesk: false
    });
    const [showMenu, setShowMenu] = useState(false);
    const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0 });

    const buttonRef = useRef<HTMLButtonElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);
    const timerRef = useRef<NodeJS.Timeout | null>(null);

    // --- 1. STATE RECOVERY: Restore active call on page refresh ---
    const restoreCallState = useCallback(async () => {
        if (!user?.id || !user?.current_call_id) return;

        console.log('🔄 [ClickToCall] Active call detected on profile. Restoring state...', user.current_call_id);

        try {
            const { data: callLog } = await supabase
                .from('call_logs')
                .select('call_status, call_duration, created_at, id')
                .eq('smartflo_call_id', user.current_call_id)
                .eq('calling_platform', 'callerdesk')
                .maybeSingle();

            if (callLog) {
                const terminalStates = ['completed', 'failed', 'busy', 'no_answer', 'missed'];
                const isTerminal = terminalStates.includes(callLog.call_status);

                if (!isTerminal) {

                    // Map DB status to UI state
                    if (callLog.call_status === 'answered') {
                        setCallState('answered');
                        const startTime = callLog.created_at ? new Date(callLog.created_at).getTime() : Date.now();
                        const elapsed = Math.floor((Date.now() - startTime) / 1000);
                        setDuration(elapsed > 0 ? elapsed : 0);

                        // Start timer
                        if (!timerRef.current) {
                            timerRef.current = setInterval(() => setDuration(prev => prev + 1), 1000);
                        }
                    } else if (callLog.call_status === 'ringing') {
                        setCallState('ringing');
                    } else {
                        setCallState('dialing');
                    }
                } else {
                    // If the call is terminal but current_call_id suggests it's active, it's stale
                    console.log('🧹 [ClickToCall] Found stale call reference. Cleaning up...');
                    await supabase.from('users').update({ current_call_id: null }).eq('id', user.id);
                }
            }
        } catch (err) {
            console.warn('⚠️ [ClickToCall] Failed to restore call state:', err);
        }
    }, [user?.id, user?.current_call_id]);

    useEffect(() => {
        restoreCallState();
    }, [restoreCallState]);

    // --- 2. REAL-TIME SOCKET LISTENERS ---
    useEffect(() => {
        const handleStatusUpdate = (event: Event) => {
            const customEvent = event as CustomEvent;
            const { leadId: eventLeadId, callStatus, agentId: eventAgentId } = customEvent.detail;

            // Security: Only react if it's for this lead AND the current agent
            if (eventLeadId !== leadId || (eventAgentId && eventAgentId !== user?.id)) return;

            console.log(`📡 [ClickToCall] Real-time Status: ${callStatus}`);

            // Handle transitions
            if (callStatus === 'ringing') {
                setCallState('ringing');
            } else if (callStatus === 'answered' || callStatus === 'answering') {
                setCallState('answered');
                if (!timerRef.current) {
                    timerRef.current = setInterval(() => setDuration(prev => prev + 1), 1000);
                }
            }
        };

        const handleCallCompleted = (event: Event) => {
            const customEvent = event as CustomEvent;
            const { leadId: eventLeadId, agentId: eventAgentId } = customEvent.detail;
            if (eventLeadId !== leadId || (eventAgentId && eventAgentId !== user?.id)) return;

            console.log('🏁 [ClickToCall] Call Terminal State reached');

            setCallState('finalizing');
            if (timerRef.current) {
                clearInterval(timerRef.current);
                timerRef.current = null;
            }

            // Reset UI after a short delay
            setTimeout(() => {
                setCallState('idle');
                setDuration(0);
            }, 3000);
        };

        window.addEventListener('callStatusUpdate', handleStatusUpdate);
        window.addEventListener('callCompleted', handleCallCompleted);

        return () => {
            window.removeEventListener('callStatusUpdate', handleStatusUpdate);
            window.removeEventListener('callCompleted', handleCallCompleted);
            if (timerRef.current) clearInterval(timerRef.current);
        };
    }, [leadId, user?.id]);

    // --- 3. PLATFORM CONFIGURATION CHECKS ---
    const checkPlatforms = useCallback(async () => {
        if (!user?.id) return;
        const organizationId = user.organization_id || user.id;

        try {
            // Check Tata Tele
            const { data: tataConfig } = await supabase
                .from('organization_tata_tele_config')
                .select('id')
                .eq('organization_id', organizationId)
                .eq('is_active', true)
                .eq('calling_platform', 'tata_tele')
                .maybeSingle();

            // Check CallerDesk
            const { data: callerDeskConfig } = await supabase
                .from('organization_tata_tele_config')
                .select('id')
                .eq('organization_id', organizationId)
                .eq('is_active', true)
                .eq('calling_platform', 'callerdesk')
                .maybeSingle();

            setConfigs({
                tata: !!tataConfig,
                callerdesk: !!callerDeskConfig
            });
        } catch (err) {
            console.error('Error checking platforms:', err);
        }
    }, [user]);

    useEffect(() => {
        checkPlatforms();
    }, [checkPlatforms]);

    // --- 4. CALL INITIATION LOGIC ---
    const handleButtonClick = async () => {
        if (callState !== 'idle' || !phoneNumber || disabled) return;

        await checkPlatforms();

        // Check AI Mode first
        if (aiModeEnabled) {
            handleCall('ai_agent');
            return;
        }

        const availableTata = user?.is_available_for_calls && configs.tata;
        const availableCD = user?.preferences?.is_available_for_callerdesk && configs.callerdesk;

        if (availableTata && availableCD) {
            // Position menu relative to button
            if (buttonRef.current) {
                const rect = buttonRef.current.getBoundingClientRect();
                setMenuPosition({ top: rect.bottom + 8, left: rect.left });
                setShowMenu(true);
            }
        } else if (availableTata) {
            handleCall('tata_tele');
        } else if (availableCD) {
            handleCall('callerdesk');
        } else {
            void Swal.fire({
                title: 'Calling Unavailable',
                text: 'You are not authorized for calling or no provider is configured. Please contact your manager.',
                icon: 'error'
            });
        }
    };

    const handleCall = async (platform: 'tata_tele' | 'callerdesk' | 'ai_agent') => {
        setShowMenu(false);

        if (!user || !assignedAgentId) {
            void Swal.fire('Error', 'Missing user or agent assignment data.', 'error');
            return;
        }

        try {
            setCallState('dialing');
            setMessage(null);

            const orgToken = user.organization_token || user.organization_token_inherited;
            let result: AICallInitiateResponse | TataInitiateResponse | CallerDeskInitiateResponse | null = null;

            if (platform === 'ai_agent') {
                result = await aiCallingAPI.initiateCall({
                    organizationToken: orgToken!,
                    phoneNumber,
                    agentId: assignedAgentId,
                    leadId,
                    leadName
                });
            } else if (platform === 'tata_tele') {
                result = await tataTeleAPI.initiateCall({
                    organizationToken: orgToken!,
                    leadId,
                    phoneNumber,
                    agentId: assignedAgentId
                });
            } else if (platform === 'callerdesk') {
                // Fetch specific config for API keys
                const { data: cdConfig } = await supabase
                    .from('organization_tata_tele_config')
                    .select('*')
                    .eq('organization_id', user.organization_id || user.id)
                    .eq('calling_platform', 'callerdesk')
                    .eq('is_active', true)
                    .maybeSingle();

                if (!cdConfig?.smartflo_api_key || !cdConfig?.smartflo_phone_number) {
                    throw new Error('CallerDesk configuration is incomplete.');
                }

                let memberId = user.callerdesk_member_id;
                if (!memberId) {
                    // Attempt auto-match
                    const userPhone = normalizeForCallerDesk(user.phone);
                    const members = await callerdeskAPI.getMembers(cdConfig.smartflo_api_key);
                    const matched = members.find(m => normalizeForCallerDesk(m.agent_phone) === userPhone);

                    if (matched) {
                        memberId = matched.agent_id;
                        await supabase.from('users').update({ callerdesk_member_id: memberId }).eq('id', user.id);
                    } else {
                        throw new Error(`CallerDesk member not found for your phone (${userPhone}).`);
                    }
                }

                result = await callerdeskAPI.initiateCall({
                    organizationToken: (user.callerdesk_token || orgToken)!,
                    leadId,
                    phoneNumber,
                    agentId: user.id,
                    apiKey: cdConfig.smartflo_api_key,
                    accountPhoneNumber: cdConfig.smartflo_phone_number,
                    memberId: memberId,
                    customerNumber: normalizeForCallerDesk(phoneNumber)
                });
            }

            if (result?.success) {
                setMessage({ text: 'Call initiated!', type: 'success' });
                setTimeout(() => setMessage(null), 5000);

                // Trigger status transition popup if applicable
                const normalizedStatus = (currentStatus || '').toLowerCase();
                const nextMap: Record<string, string> = {
                    'uncontacted': 'Attempted to Contact',
                    'new': 'Attempted to Contact',
                    'not contacted': 'Attempted to Contact',
                    'attempted to contact': 'Contacted',
                    'contacted': 'Follow Up'
                };

                if (onStatusChangeInitiated && nextMap[normalizedStatus]) {
                    setTimeout(() => {
                        onStatusChangeInitiated(currentStatus || 'Not Contacted', nextMap[normalizedStatus]);
                    }, 1000);
                }
            } else {
                throw new Error(result?.message || 'Failed to connect');
            }
        } catch (err: unknown) {
            const error = err as Error;
            console.error('Call initiation error:', error);
            void Swal.fire('Call Failed', error.message || 'Check your connection.', 'error');
            setCallState('idle');
        }
    };

    // Helper for animation classes
    const getAnimationClass = () => {
        switch (callState) {
            case 'dialing': return 'animate-call-dialing'; // Pulse
            case 'ringing': return 'animate-call-ringing'; // Vibe + Pulse
            case 'answered': return 'animate-call-connected'; // Glow
            case 'finalizing': return 'opacity-50 grayscale scale-95';
            default: return '';
        }
    };

    const formatDuration = (seconds: number) => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    };

    return (
        <div className={`relative ${className}`}>
            <button
                ref={buttonRef}
                onClick={handleButtonClick}
                disabled={callState !== 'idle' || disabled}
                className={`w-12 h-12 rounded-full flex items-center justify-center transition-all duration-300 shadow-xl relative 
          ${callState === 'idle'
                        ? 'bg-success text-white hover:bg-success-dark hover:scale-110 cursor-pointer'
                        : 'bg-neutral-300 text-neutral-500 cursor-wait'
                    } ${getAnimationClass()}`}
                title={callState === 'idle' ? 'Start Call' : `Call Progress: ${callState}`}
            >
                <i className={`fas text-xl ${callState === 'idle' ? 'fa-phone' :
                    callState === 'dialing' ? 'fa-spinner fa-spin' :
                        callState === 'ringing' ? 'fa-phone-volume' : 'fa-headset'
                    }`}></i>

                {/* Real-time duration badge */}
                {callState === 'answered' && (
                    <div className="call-timer-badge">
                        {formatDuration(duration)}
                    </div>
                )}
            </button>

            {/* Success Notification */}
            {message && createPortal(
                <div className="fixed top-6 left-1/2 -translate-x-1/2 z-[10000] animate-slide-down">
                    <div className={`px-4 py-2 rounded-lg shadow-2xl flex items-center gap-2 border bg-white ${message.type === 'success' ? 'border-success/30 text-success' : 'border-error/30 text-error'
                        }`}>
                        <i className={`fas fa-${message.type === 'success' ? 'check-circle' : 'exclamation-circle'}`}></i>
                        <span className="text-sm font-semibold">{message.text}</span>
                    </div>
                </div>,
                document.body
            )}

            {/* Provider Selector Menu */}
            {showMenu && createPortal(
                <>
                    <div className="fixed inset-0 z-[9998]" onClick={() => setShowMenu(false)}></div>
                    <div
                        ref={menuRef}
                        style={{ top: menuPosition.top, left: menuPosition.left }}
                        className="fixed z-[9999] bg-white rounded-xl shadow-2xl border border-neutral-100 flex flex-col animate-in fade-in zoom-in duration-200 overflow-hidden w-64"
                    >
                        <div className="bg-neutral-50 px-4 py-2 border-b">
                            <span className="text-xs font-bold text-neutral-400 uppercase tracking-tighter">Choose Provider</span>
                        </div>
                        <div className="p-1">
                            <button
                                onClick={() => handleCall('tata_tele')}
                                className="w-full text-left px-4 py-3 text-sm font-medium rounded-lg hover:bg-primary/5 hover:text-primary transition-colors flex items-center gap-3"
                            >
                                <div className="w-2 h-2 rounded-full bg-success"></div>
                                Tata Tele
                            </button>
                            <button
                                onClick={() => handleCall('callerdesk')}
                                className="w-full text-left px-4 py-3 text-sm font-medium rounded-lg hover:bg-primary/5 hover:text-primary transition-colors flex items-center gap-3"
                            >
                                <div className="w-2 h-2 rounded-full bg-primary"></div>
                                CallerDesk
                            </button>
                        </div>
                    </div>
                </>,
                document.body
            )}
        </div>
    );
}

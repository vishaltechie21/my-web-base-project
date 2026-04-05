import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useProfile } from '../hooks/useProfile';
import { useAIMode } from '../hooks/useAIMode';
import { supabase } from '../../../supabase/lib/supabase';
import Swal from 'sweetalert2';
import { useCall } from '../hooks/useCall';
import { AI_AGENT_TYPE, getAgentType } from '../types/user';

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
    const { currentCall, callStatus, initiateCall } = useCall();

    // Derived state: Is this particular button representing the active call?
    const isThisCallActive = currentCall?.leadId === leadId;
    const effectiveCallState = isThisCallActive ? callStatus : 'idle';

    const [configs, setConfigs] = useState({
        tata: false,
        callerdesk: false
    });
    const [assignedAgentProfileType, setAssignedAgentProfileType] = useState<string | null>(null);
    const [assignedAiProvider, setAssignedAiProvider] = useState<'vobiz' | 'callerdesk' | null>(null);
    const [showMenu, setShowMenu] = useState(false);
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

            const resolvedAgentType = getAgentType(data);
            const rawProvider = String((data?.preferences as Record<string, unknown> | null)?.ai_calling_provider || '').trim().toLowerCase();
            const resolvedProvider: 'vobiz' | 'callerdesk' | null =
                rawProvider === 'vobiz' || rawProvider === 'callerdesk' ? rawProvider : null;

            setAssignedAgentProfileType(resolvedAgentType);
            setAssignedAiProvider(resolvedProvider);
            return resolvedAgentType;
        }, [assignedAgentId]);

    // --- PLATFORM CONFIGURATION CHECKS ---
    const checkPlatforms = useCallback(async () => {
        if (!user?.id) return;
        const organizationId = user.organization_id || user.id;

        try {
            const { data: tataConfig } = await supabase
                .from('organization_tata_tele_config')
                .select('id')
                .eq('organization_id', organizationId)
                .eq('is_active', true)
                .eq('calling_platform', 'tata_tele')
                .maybeSingle();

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

    useEffect(() => {
        void loadAssignedAgentType();
    }, [loadAssignedAgentType]);

    // --- CALL INITIATION LOGIC ---
    const handleButtonClick = async () => {
        if (effectiveCallState !== 'idle' || !phoneNumber || disabled) return;

        await checkPlatforms();
        const resolvedAssignedAgentType = assignedAgentProfileType ?? await loadAssignedAgentType();

        if (resolvedAssignedAgentType === AI_AGENT_TYPE) {
            handleCall('ai_agent');
            return;
        }

        const availableTata = user?.is_available_for_calls && configs.tata;
        const availableCD = user?.preferences?.is_available_for_callerdesk && configs.callerdesk;

        if (availableTata && availableCD) {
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

        // 2. Trigger status transition popup if applicable (Optimistic UI update)
        // We do this BEFORE awaiting initiateCall so it appears immediately for the user
        const normalizedStatus = (currentStatus || '').trim().toLowerCase();
        const nextMap: Record<string, string> = {
            'uncontacted': 'Attempted to Contact',
            'new': 'Attempted to Contact',
            'new lead': 'Attempted to Contact',
            'not contacted': 'Attempted to Contact',
            'fresh': 'Attempted to Contact',
            'attempted to contact': 'Contacted',
            'attempted': 'Contacted',
            'contacted': 'Follow Up',
            'follow up': 'Follow Up',
            'followup': 'Follow Up'
        };

        if (onStatusChangeInitiated && nextMap[normalizedStatus]) {
            console.log(`🚀 [LeadProfileClickToCall] Optimistically triggering status change modal for: ${normalizedStatus} -> ${nextMap[normalizedStatus]}`);
            onStatusChangeInitiated(currentStatus || 'Not Contacted', nextMap[normalizedStatus]);
        }

        try {
            await initiateCall({
                leadId,
                phoneNumber,
                leadName: leadName || 'Unknown Lead',
                assignedAgentId,
                platform,
                aiProvider: platform === 'ai_agent' ? (assignedAiProvider || 'vobiz') : undefined
            });

        } catch (err: unknown) {
            // Error handling is mostly done in Context (Swal alert), but we catch here to prevent crash
            console.error('Call initiation flow failed:', err);
        }
    };

    // Helper for animation classes
    const getAnimationClass = () => {
        switch (effectiveCallState) {
            case 'dialing': return 'animate-call-dialing'; // Pulse
            case 'ringing': return 'animate-call-ringing'; // Vibe + Pulse
            case 'answered': return 'animate-call-connected'; // Glow
            case 'finalizing': return 'opacity-50 grayscale scale-95';
            case 'failed': return 'bg-error text-white';
            default: return '';
        }
    };

    return (
        <div className={`relative ${className}`}>
            <button
                ref={buttonRef}
                onClick={handleButtonClick}
                disabled={effectiveCallState !== 'idle' || disabled}
                className={`w-12 h-12 rounded-full flex items-center justify-center transition-all duration-300 shadow-xl relative 
           ${effectiveCallState === 'idle'
                        ? 'bg-success text-white hover:bg-success-dark hover:scale-110 cursor-pointer'
                        : 'bg-neutral-300 text-neutral-500 cursor-wait'
                    } ${getAnimationClass()}`}
                title={effectiveCallState === 'idle' ? 'Start Call' : `Call Progress: ${effectiveCallState}`}
            >
                <i className={`fas text-xl ${effectiveCallState === 'idle' ? 'fa-phone' :
                    effectiveCallState === 'dialing' ? 'fa-spinner fa-spin' :
                        effectiveCallState === 'ringing' ? 'fa-phone-volume' :
                            effectiveCallState === 'failed' ? 'fa-times' : 'fa-headset'
                    }`}></i>
            </button>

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



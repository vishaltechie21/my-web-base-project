import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useProfile } from '@shared/hooks/useProfile';
import Swal from 'sweetalert2';
import { useCall } from '@crm/calls/hooks/useCall';
import { AI_AGENT_TYPE, getAgentType } from '@shared/types/user';
import { fetchActiveCallingPlatforms } from '@crm/calls/api/callingPlatformApi';
import { fetchUserForAssignment } from '@crm/leads/api/leadsServerApi';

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
        const assigneeId = assignedAgentId || user?.id;
        if (!assigneeId) {
            setAssignedAgentProfileType(null);
            setAssignedAiProvider(null);
            return null;
        }

        try {
            const assignee = await fetchUserForAssignment(assigneeId);
            const resolvedAgentType = getAgentType({
                profile_type: assignee.profile_type ?? null,
                agent_type:
                    assignee.agent_type === 'human' || assignee.agent_type === 'ai'
                        ? assignee.agent_type
                        : null
            });
            const rawProvider = String(
                (assignee.preferences as Record<string, unknown> | null)?.ai_calling_provider || ''
            )
                .trim()
                .toLowerCase();
            const resolvedProvider: 'vobiz' | 'callerdesk' | null =
                rawProvider === 'vobiz' || rawProvider === 'callerdesk' ? rawProvider : null;

            setAssignedAgentProfileType(resolvedAgentType);
            setAssignedAiProvider(resolvedProvider);
            return resolvedAgentType;
        } catch (error) {
            console.error('Error loading assigned user calling profile:', error);
            setAssignedAgentProfileType(null);
            setAssignedAiProvider(null);
            return null;
        }
    }, [assignedAgentId, user?.id]);

    const checkPlatforms = useCallback(async () => {
        if (!user?.id) return;

        try {
            const platforms = await fetchActiveCallingPlatforms();
            setConfigs({
                tata: platforms.tata,
                callerdesk: platforms.callerdesk
            });
        } catch (err) {
            console.error('Error checking platforms:', err);
            setConfigs({ tata: false, callerdesk: false });
        }
    }, [user?.id]);

    useEffect(() => {
        void checkPlatforms();
    }, [checkPlatforms]);

    useEffect(() => {
        void loadAssignedAgentType();
    }, [loadAssignedAgentType]);

    const handleButtonClick = async () => {
        if (effectiveCallState !== 'idle' || !phoneNumber || disabled) return;

        await checkPlatforms();
        const resolvedAssignedAgentType = assignedAgentProfileType ?? (await loadAssignedAgentType());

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
                text: 'Calling is not available. Enable call availability in your profile or ask your administrator to configure a calling provider.',
                icon: 'error'
            });
        }
    };

    const handleCall = async (platform: 'tata_tele' | 'callerdesk' | 'ai_agent') => {
        setShowMenu(false);

        const effectiveAssigneeId = assignedAgentId || user?.id;
        if (!user || !effectiveAssigneeId) {
            void Swal.fire('Error', 'Missing user or lead assignment data.', 'error');
            return;
        }

        const normalizedStatus = (currentStatus || '').trim().toLowerCase();
        const nextMap: Record<string, string> = {
            uncontacted: 'Attempted to Contact',
            new: 'Attempted to Contact',
            'new lead': 'Attempted to Contact',
            'not contacted': 'Attempted to Contact',
            fresh: 'Attempted to Contact',
            'attempted to contact': 'Contacted',
            attempted: 'Contacted',
            contacted: 'Follow Up',
            'follow up': 'Follow Up',
            followup: 'Follow Up'
        };

        if (onStatusChangeInitiated && nextMap[normalizedStatus]) {
            onStatusChangeInitiated(currentStatus || 'Not Contacted', nextMap[normalizedStatus]);
        }

        try {
            await initiateCall({
                leadId,
                phoneNumber,
                leadName: leadName || 'Unknown Lead',
                assignedAgentId: effectiveAssigneeId,
                platform,
                aiProvider: platform === 'ai_agent' ? (assignedAiProvider || 'vobiz') : undefined
            });
        } catch (err: unknown) {
            console.error('Call initiation flow failed:', err);
        }
    };

    const getAnimationClass = () => {
        switch (effectiveCallState) {
            case 'dialing':
                return 'animate-call-dialing';
            case 'ringing':
                return 'animate-call-ringing';
            case 'answered':
                return 'animate-call-connected';
            case 'finalizing':
                return 'opacity-50 grayscale scale-95';
            case 'failed':
                return 'bg-error text-white';
            default:
                return '';
        }
    };

    return (
        <div className={`relative ${className}`}>
            <button
                ref={buttonRef}
                onClick={handleButtonClick}
                disabled={effectiveCallState !== 'idle' || disabled}
                className={`w-9 h-9 rounded-full flex items-center justify-center transition-all duration-300 shadow-md relative 
           ${effectiveCallState === 'idle'
                        ? 'bg-success text-white hover:bg-success-dark hover:scale-110 cursor-pointer'
                        : 'bg-neutral-300 text-neutral-500 cursor-wait'
                    } ${getAnimationClass()}`}
                title={effectiveCallState === 'idle' ? 'Start Call' : `Call Progress: ${effectiveCallState}`}
            >
                <i
                    className={`fas text-base ${effectiveCallState === 'idle'
                        ? 'fa-phone'
                        : effectiveCallState === 'dialing'
                            ? 'fa-spinner fa-spin'
                            : effectiveCallState === 'ringing'
                                ? 'fa-phone-volume'
                                : effectiveCallState === 'failed'
                                    ? 'fa-times'
                                    : 'fa-headset'
                        }`}
                ></i>
            </button>

            {showMenu &&
                createPortal(
                    <>
                        <div className="fixed inset-0 z-[9998]" onClick={() => setShowMenu(false)}></div>
                        <div
                            ref={menuRef}
                            style={{ top: menuPosition.top, left: menuPosition.left }}
                            className="fixed z-[9999] bg-white rounded-xl shadow-2xl border border-neutral-100 flex flex-col animate-in fade-in zoom-in duration-200 overflow-hidden w-64"
                        >
                            <div className="bg-neutral-50 px-4 py-2 border-b">
                                <span className="text-xs font-bold text-neutral-400 uppercase tracking-tighter">
                                    Choose Provider
                                </span>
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

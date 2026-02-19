import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import type { ReactNode } from 'react';
import { supabase } from '../../supabase/lib/supabase';
import { useProfile } from '../hooks/useProfile';
import { tataTeleAPI } from '../lib/tata-tele-api';
import { aiCallingAPI } from '../lib/ai-calling-api';
import { callerdeskAPI } from '../lib/callerdesk-api';
import type { InitiateCallResponse as TataInitiateResponse } from '../lib/tata-tele-api';
import type { AICallInitiateResponse } from '../lib/ai-calling-api';
import type { InitiateCallResponse as CallerDeskInitiateResponse } from '../lib/callerdesk-api';
import Swal from 'sweetalert2';

type CallStatus = 'idle' | 'dialing' | 'ringing' | 'answered' | 'finalizing' | 'failed' | 'completed';

interface ActiveCall {
    leadId: string;
    leadName: string;
    phoneNumber: string;
    platform: 'tata_tele' | 'callerdesk' | 'ai_agent';
    callId?: string;
    startTime?: number; // timestamp
}

interface CallContextType {
    currentCall: ActiveCall | null;
    callStatus: CallStatus;
    initiateCall: (params: {
        leadId: string;
        phoneNumber: string;
        leadName: string;
        assignedAgentId: string;
        platform: 'tata_tele' | 'callerdesk' | 'ai_agent';
    }) => Promise<void>;
    endCall: () => void; // Mostly for UI cleanup since actual hangup might happen elsewhere
}

const CallContext = createContext<CallContextType | undefined>(undefined);

export function CallProvider({ children }: { children: ReactNode }) {
    const { data: user } = useProfile();
    const [currentCall, setCurrentCall] = useState<ActiveCall | null>(null);
    const [callStatus, setCallStatus] = useState<CallStatus>('idle');

    // Restore call state on mount if user has an active call in DB
    useEffect(() => {
        const restoreCall = async () => {
            if (!user?.id || !user?.current_call_id) return;

            // Simplified restore logic for now
            // In a real app, we'd fetch the lead details associated with this call ID
            // For now, we wait for a socket event to potentially populate more info
            // or we just trust the component state if it was persisted (not persisted here yet)
        };
        restoreCall();
    }, [user]);

    // Socket Event Listener for Call Updates
    useEffect(() => {
        const fetchLeadInfoIfNeeded = async (leadId: string) => {
            if (currentCall && currentCall.leadId === leadId) return currentCall;

            // If we have no active call, fetch lead details to populate the overlay
            if (!currentCall) {
                const { data } = await supabase
                    .from('leads')
                    .select('first_name, last_name, full_name, phone')
                    .eq('id', leadId)
                    .maybeSingle();

                if (data) {
                    const name = data.full_name || `${data.first_name || ''} ${data.last_name || ''}`.trim() || 'Lead';
                    const newCall: ActiveCall = {
                        leadId,
                        leadName: name,
                        phoneNumber: data.phone || '',
                        platform: 'tata_tele'
                    };
                    setCurrentCall(newCall);
                    return newCall;
                }
            }
            return currentCall;
        };

        const handleStatusUpdate = async (event: Event) => {
            const customEvent = event as CustomEvent;
            const detail = customEvent.detail;

            // Strict check: Is this even for the current user?
            if (!user?.id || detail.agentId !== user.id) return;

            console.log('Context received status update:', detail);

            // Ensure we have call context logic
            const activeCall = await fetchLeadInfoIfNeeded(detail.leadId);

            if (activeCall && activeCall.leadId !== detail.leadId) {
                // Mismatch? Maybe the user started a call in another tab? 
                return;
            }

            // Map status
            let newStatus: CallStatus = 'idle';
            const rawStatus = detail.callStatus?.toLowerCase();
            if (rawStatus === 'ringing') newStatus = 'ringing';
            else if (rawStatus === 'answered' || rawStatus === 'answering') newStatus = 'answered';
            else if (rawStatus === 'completed') newStatus = 'completed';
            else if (rawStatus === 'failed' || rawStatus === 'busy' || rawStatus === 'no_answer') newStatus = 'failed';
            else newStatus = 'dialing';

            setCallStatus(newStatus);

            if (newStatus === 'answered' && activeCall && !activeCall.startTime) {
                setCurrentCall(prev => prev ? ({ ...prev, startTime: Date.now() }) : null);
            }

            if (newStatus === 'completed' || newStatus === 'failed') {
                setTimeout(() => {
                    setCurrentCall(null);
                    setCallStatus('idle');
                }, 3000); // Keep "Completed" visible for 3s
            }
        };

        const handleCallCompleted = async (event: Event) => {
            const customEvent = event as CustomEvent;
            const detail = customEvent.detail;

            if (!user?.id || detail.agentId !== user.id) return;

            // Ensure we populate lead info if missing so overlay shows name
            await fetchLeadInfoIfNeeded(detail.leadId);

            setCallStatus('completed');
            setTimeout(() => {
                setCurrentCall(null);
                setCallStatus('idle');
            }, 3000);
        };

        window.addEventListener('callStatusUpdate', handleStatusUpdate);
        window.addEventListener('callCompleted', handleCallCompleted);

        return () => {
            window.removeEventListener('callStatusUpdate', handleStatusUpdate);
            window.removeEventListener('callCompleted', handleCallCompleted);
        };
    }, [user, currentCall]);


    const initiateCall = useCallback(async ({
        leadId,
        phoneNumber,
        leadName,
        assignedAgentId,
        platform
    }: {
        leadId: string;
        phoneNumber: string;
        leadName: string;
        assignedAgentId: string;
        platform: 'tata_tele' | 'callerdesk' | 'ai_agent';
    }) => {
        if (!user) {
            Swal.fire('Error', 'User profile not loaded', 'error');
            return;
        }

        // Set immediate optimistic state
        setCurrentCall({
            leadId,
            leadName,
            phoneNumber,
            platform,
            startTime: undefined
        });
        setCallStatus('dialing');

        try {
            const orgToken = user.organization_token || user.organization_token_inherited;
            let result: TataInitiateResponse | AICallInitiateResponse | CallerDeskInitiateResponse | null = null;

            // --- Tata Tele ---
            if (platform === 'tata_tele') {
                if (!orgToken) throw new Error('Organization token missing');
                result = await tataTeleAPI.initiateCall({
                    organizationToken: orgToken,
                    leadId,
                    phoneNumber,
                    agentId: user.id
                });
            }
            // --- AI Agent ---
            else if (platform === 'ai_agent') {
                if (!orgToken) throw new Error('Organization token missing');
                result = await aiCallingAPI.initiateCall({
                    organizationToken: orgToken,
                    phoneNumber,
                    agentId: assignedAgentId,
                    leadId,
                    leadName
                });
            }
            // --- CallerDesk ---
            else if (platform === 'callerdesk') {
                // Fetch Config
                const { data: cdConfig } = await supabase
                    .from('organization_tata_tele_config')
                    .select('*')
                    .eq('organization_id', user.organization_id || user.id)
                    .eq('calling_platform', 'callerdesk')
                    .eq('is_active', true)
                    .maybeSingle();

                if (!cdConfig?.smartflo_api_key || !cdConfig?.smartflo_phone_number) {
                    throw new Error('CallerDesk configuration incomplete');
                }

                const normalizeForCallerDesk = (input?: string | null): string => {
                    if (!input) return '';
                    let value = input.trim();
                    if (value.startsWith('+91')) value = value.slice(3);
                    if (value.startsWith('0')) value = value.slice(1);
                    value = value.replace(/\s+/g, '').replace(/[^\d]/g, '');
                    if (value.length > 10) value = value.slice(-10);
                    return value;
                };

                // ... inside initiateCall ...
                let memberId = user.callerdesk_member_id;
                // Auto-match if missing memberId
                if (!memberId) {
                    const members = await callerdeskAPI.getMembers(cdConfig.smartflo_api_key);
                    const normalizedUserPhone = normalizeForCallerDesk(user.phone);
                    const matched = members.find(m => m.agent_phone && normalizeForCallerDesk(m.agent_phone) === normalizedUserPhone);
                    if (matched) {
                        memberId = matched.agent_id;
                        await supabase.from('users').update({ callerdesk_member_id: memberId }).eq('id', user.id);
                    } else {
                        throw new Error('CallerDesk member not found for your phone number');
                    }
                }

                result = await callerdeskAPI.initiateCall({
                    organizationToken: (user.callerdesk_token || orgToken)!,
                    leadId,
                    phoneNumber,
                    agentId: user.id,
                    apiKey: cdConfig.smartflo_api_key,
                    accountPhoneNumber: cdConfig.smartflo_phone_number,
                    memberId,
                    customerNumber: normalizeForCallerDesk(phoneNumber)
                });
            }

            if (!result || !result.success) {
                throw new Error(result?.message || 'Call initiation failed');
            }

            // If successful, we wait for socket events to update state to 'ringing', etc.
            // But we keep 'dialing' for now.

        } catch (error: any) {
            console.error('Call init error:', error);
            setCallStatus('failed');
            Swal.fire('Call Failed', error.message || 'Unknown error', 'error');
            setTimeout(() => {
                setCurrentCall(null);
                setCallStatus('idle');
            }, 2000);
        }
    }, [user]);

    const endCall = useCallback(() => {
        // This is primarily for UI cleanup. Actual hangup needs API support if available.
        // For now, we assumes calls end naturally or via softphone.
        setCurrentCall(null);
        setCallStatus('idle');
    }, []);

    return (
        <CallContext.Provider value={{ currentCall, callStatus, initiateCall, endCall }}>
            {children}
        </CallContext.Provider>
    );
}

export function useCall() {
    const context = useContext(CallContext);
    if (!context) {
        throw new Error('useCall must be used within a CallProvider');
    }
    return context;
}

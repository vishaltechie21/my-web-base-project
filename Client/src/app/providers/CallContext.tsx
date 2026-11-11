import React, { useState, useEffect, useCallback } from 'react';
import type { ReactNode } from 'react';
import { supabase } from '@core/supabase/client';
import { useProfile } from '@shared/hooks/useProfile';
import { tataTeleAPI } from '@crm/calls/api/tata-tele-api';
import { aiCallingAPI } from '@crm/calls/api/ai-calling-api';
import { callerdeskAPI } from '@crm/calls/api/callerdesk-api';
import type { InitiateCallResponse as TataInitiateResponse } from '@crm/calls/api/tata-tele-api';
import type { AICallInitiateResponse } from '@crm/calls/api/ai-calling-api';
import type { InitiateCallResponse as CallerDeskInitiateResponse } from '@crm/calls/api/callerdesk-api';
import Swal from 'sweetalert2';
import { CallContext, type CallStatus, type ActiveCall } from '@shared/hooks/CallContextDef';
import { API_BASE_URL, getAuthHeaders } from '@core/http/api';

export function CallProvider({ children }: { children: ReactNode }) {
    const { data: user } = useProfile();
    const [currentCall, setCurrentCall] = useState<ActiveCall | null>(null);
    const [callStatus, setCallStatus] = useState<CallStatus>('idle');

    // Restore call state on mount if user has an active call in DB
    useEffect(() => {
        const restoreCall = async () => {
            if (!user?.id || !user?.current_call_id) return;

            try {
                const { data: callData, error } = await supabase
                    .from('call_logs')
                    .select(`
                        id,
                        lead_id,
                        call_start_time,
                        call_status,
                        leads (
                            id,
                            full_name,
                            first_name,
                            last_name,
                            phone
                        )
                    `)
                    .eq('id', user.current_call_id)
                    .single();

                if (error || !callData) return;

                const rawStatus = callData.call_status?.toLowerCase();
                let status: CallStatus = 'idle';

                if (rawStatus === 'ringing') status = 'ringing';
                else if (rawStatus === 'answered' || rawStatus === 'answering' || rawStatus === 'in-progress') status = 'answered';
                else if (rawStatus === 'completed') status = 'completed';
                else if (rawStatus === 'failed' || rawStatus === 'busy' || rawStatus === 'no_answer') status = 'failed';
                else status = 'dialing';

                // If completed/failed, don't restore state as it's done
                if (status === 'completed' || status === 'failed') return;

                const lead = Array.isArray(callData.leads) ? callData.leads[0] : callData.leads;
                const leadName = lead ? (lead.full_name || `${lead.first_name || ''} ${lead.last_name || ''}`).trim() : 'Unknown Lead';

                setCurrentCall({
                    leadId: callData.lead_id || '',
                    leadName: leadName || 'Unknown Lead',
                    phoneNumber: lead?.phone || '',
                    platform: 'tata_tele', // Defaulting since platform isn't strictly tracked in basic logs yet
                    callId: callData.id,
                    startTime: callData.call_start_time ? new Date(callData.call_start_time).getTime() : undefined
                });
                setCallStatus(status);
            } catch (err) {
                console.error('Error restoring call state:', err);
            }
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
            // AI calls have their own lifecycle; don't let generic socket events override them.
            if (currentCall?.platform === 'ai_agent') return;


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
            // AI calls have their own lifecycle; don't let generic socket events override them.
            if (currentCall?.platform === 'ai_agent') return;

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

    // AI Agent call lifecycle polling (backend is SIP-driven, not socket-driven)
    useEffect(() => {
        if (!currentCall || currentCall.platform !== 'ai_agent' || !currentCall.callId) return;

        const aiCallId = currentCall.callId; // capture for closure – guaranteed string here
        let cancelled = false;

        const mapAiStatusToUi = (status: string | undefined): CallStatus => {
            const raw = (status || '').toLowerCase();
            if (raw === 'ringing') return 'ringing';
            if (raw === 'answered') return 'answered';
            if (raw === 'completed') return 'completed';
            if (raw === 'failed' || raw === 'busy' || raw === 'no-answer' || raw === 'no_answer') return 'failed';
            return 'dialing';
        };

        const tick = async () => {
            if (cancelled) return;
            const status = await aiCallingAPI.getCallStatus(aiCallId);
            if (cancelled || !status) return;

            const nextStatus = mapAiStatusToUi(status.status);
            setCallStatus(nextStatus);

            if (nextStatus === 'answered' && !currentCall.startTime) {
                setCurrentCall(prev => prev ? ({ ...prev, startTime: Date.now() }) : null);
            }

            if (nextStatus === 'completed' || nextStatus === 'failed') {
                cancelled = true;
                setTimeout(() => {
                    setCurrentCall(null);
                    setCallStatus('idle');
                }, 3000);
            }
        };

        void tick();
        const intervalId = window.setInterval(() => void tick(), 1500);

        return () => {
            cancelled = true;
            window.clearInterval(intervalId);
        };
    }, [currentCall]);

    const initiateCall = useCallback(async ({
        leadId,
        phoneNumber,
        leadName,
        assignedAgentId,
        platform,
        aiProvider
    }: {
        leadId: string;
        phoneNumber: string;
        leadName: string;
        assignedAgentId: string;
        platform: 'tata_tele' | 'callerdesk' | 'ai_agent';
        aiProvider?: 'vobiz' | 'callerdesk';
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
            startTime: Date.now()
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
                    leadName,
                    provider: aiProvider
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
                let memberId: string | number | null | undefined = user.callerdesk_member_id;
                // Auto-match if missing memberId
                if (!memberId) {
                    const members = await callerdeskAPI.getMembers(cdConfig.smartflo_api_key);
                    const normalizedUserPhone = normalizeForCallerDesk(user.phone);
                    const matched = members.find(m => m.agent_phone && normalizeForCallerDesk(m.agent_phone) === normalizedUserPhone);
                    if (matched) {
                        memberId = matched.agent_id;
                                try {
          const response = await fetch(`${API_BASE_URL}/api/users/callerdesk-member-id`, {
            method: 'PUT',
            headers: getAuthHeaders(),
            body: JSON.stringify({ memberId: matched.agent_id })
          });
          if (!response.ok) {
            console.error('Failed to update CallerDesk Member ID on the server');
          }
        } catch (apiError) {
          console.error('API error updating CallerDesk Member ID:', apiError);
        }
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
                    memberId: memberId?.toString(),
                    customerNumber: normalizeForCallerDesk(phoneNumber)
                });
            }

            if (!result || !result.success) {
                throw new Error(result?.message || 'Call initiation failed');
            }

            // If successful, we wait for socket events to update state to 'ringing', etc.
            // But we keep 'dialing' for now.
            if (platform === 'ai_agent' && 'callSid' in result) {
                setCurrentCall(prev => prev ? ({ ...prev, callId: result.callSid }) : null);
            }

        } catch (error: unknown) {
            console.error('Call init error:', error);
            setCallStatus('failed');
            const errorMessage = error instanceof Error ? error.message : 'Unknown error';
            Swal.fire('Call Failed', errorMessage, 'error');
            setTimeout(() => {
                setCurrentCall(null);
                setCallStatus('idle');
            }, 2000);
        }
    }, [user]);

    const endCall = useCallback(() => {
        const active = currentCall;
        if (active?.platform === 'ai_agent' && active.callId) {
            void aiCallingAPI.endCall(active.callId);
        }
        setCurrentCall(null);
        setCallStatus('idle');
    }, [currentCall]);

    return (
        <CallContext.Provider value={{ currentCall, callStatus, initiateCall, endCall }}>
            {children}
        </CallContext.Provider>
    );
}


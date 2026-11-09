import { createContext } from 'react';

export type CallStatus = 'idle' | 'dialing' | 'ringing' | 'answered' | 'finalizing' | 'failed' | 'completed';

export interface ActiveCall {
    leadId: string;
    leadName: string;
    phoneNumber: string;
    platform: 'tata_tele' | 'callerdesk' | 'ai_agent';
    callId?: string;
    startTime?: number; // timestamp
}

export interface CallContextType {
    currentCall: ActiveCall | null;
    callStatus: CallStatus;
    initiateCall: (params: {
        leadId: string;
        phoneNumber: string;
        leadName: string;
        assignedAgentId: string;
        platform: 'tata_tele' | 'callerdesk' | 'ai_agent';
        aiProvider?: 'vobiz' | 'callerdesk';
    }) => Promise<void>;
    endCall: () => void; // Mostly for UI cleanup since actual hangup might happen elsewhere
}

export const CallContext = createContext<CallContextType | undefined>(undefined);

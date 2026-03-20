import { useEffect, useState, useRef, type ReactNode } from 'react'
import { metaSocket } from '../../lib/socket'
import { useProfile } from '../../hooks/useProfile'
import { SocketContext, type SocketContextType } from './SocketContextDef'

interface SocketProviderProps {
  children: ReactNode
}

export function SocketProvider({ children }: SocketProviderProps) {
  const [isConnected, setIsConnected] = useState(false);
  const { data: profile, loading: profileLoading } = useProfile();
  const profileRef = useRef(profile);
  profileRef.current = profile;

  useEffect(() => {
    if (profileLoading) {
      return;
    }

    if (!profile) {
      metaSocket.disconnect();
      setIsConnected(false);
      return;
    }

    const socketInstance = metaSocket.connect();

    if (!socketInstance) {
      setIsConnected(false);
      return;
    }

    const onConnect = () => {
      setIsConnected(true);
    };

    const onDisconnect = () => {
      setIsConnected(false);
    };

    const onConnectError = () => {
      setIsConnected(false);
    };

    socketInstance.on('connect', onConnect);
    socketInstance.on('disconnect', onDisconnect);
    socketInstance.on('connect_error', onConnectError);

    setIsConnected(socketInstance.connected);

    const onQuotationExpired = (data: {
      leadId: string;
      organizationId: string | null;
      releasedUnits: string[];
      timestamp: string;
    }) => {
      const current = profileRef.current;
      if (current && data.organizationId) {
        const userOrgId = current.role === 'organization' ? current.id : current.organization_id;
        if (userOrgId === data.organizationId) {
          window.dispatchEvent(new CustomEvent('quotationExpired', {
            detail: {
              leadId: data.leadId,
              releasedUnits: data.releasedUnits,
              timestamp: data.timestamp
            }
          }));
        }
      }
    };

    const onCallCompleted = (data: {
      leadId: string;
      agentId: string;
      organizationId: string;
      callId: string;
      callStatus: string;
      callDuration: number;
      recordingUrl?: string | null;
      hangupCause?: string;
      timestamp: string;
    }) => {
      const current = profileRef.current;
      if (current && data.agentId === current.id) {
        window.dispatchEvent(new CustomEvent('callCompleted', {
          detail: {
            leadId: data.leadId,
            agentId: data.agentId,
            callId: data.callId,
            callStatus: data.callStatus,
            callDuration: data.callDuration,
            recordingUrl: data.recordingUrl,
            hangupCause: data.hangupCause,
            timestamp: data.timestamp
          }
        }));
      }
    };

    const onCallStatusUpdate = (data: {
      leadId: string;
      agentId: string;
      organizationId: string;
      callId: string;
      callStatus: string;
      callDuration: number;
      timestamp: string;
    }) => {
      const current = profileRef.current;
      if (current && data.agentId === current.id) {
        window.dispatchEvent(new CustomEvent('callStatusUpdate', {
          detail: data
        }));
      }
    };

    socketInstance.on('quotation-expired', onQuotationExpired);
    socketInstance.on('call-completed', onCallCompleted);
    socketInstance.on('call-status-update', onCallStatusUpdate);

    return () => {
      socketInstance.off('connect', onConnect);
      socketInstance.off('disconnect', onDisconnect);
      socketInstance.off('connect_error', onConnectError);
      socketInstance.off('quotation-expired', onQuotationExpired);
      socketInstance.off('call-completed', onCallCompleted);
      socketInstance.off('call-status-update', onCallStatusUpdate);
    };
  }, [profile, profileLoading]);

  const value: SocketContextType = {
    isConnected,
  };

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

export default SocketProvider;

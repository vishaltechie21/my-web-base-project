import { useEffect, useState, type ReactNode } from 'react'
import { metaSocket } from '../../lib/socket'
import { useProfile } from '../../hooks/useProfile'
import { SocketContext, type SocketContextType } from './SocketContextDef'

interface SocketProviderProps {
  children: ReactNode
}

export function SocketProvider({ children }: SocketProviderProps) {
  const [isConnected, setIsConnected] = useState(false);
  const { data: profile } = useProfile();

  useEffect(() => {
    // Connect to Socket.IO
    const socketInstance = metaSocket.connect();

    if (socketInstance) {
      // Listen for connection events
      socketInstance.on('connect', () => {
        setIsConnected(true);
      });

      socketInstance.on('disconnect', () => {
        setIsConnected(false);
      });

      socketInstance.on('connect_error', (error: Error) => {
        console.error('❌ Socket.IO connection error:', error);
        setIsConnected(false);
      });

      // Listen for quotation expiry events
      socketInstance.on('quotation-expired', (data: {
        leadId: string;
        organizationId: string | null;
        releasedUnits: string[];
        timestamp: string;
      }) => {
        // Only process if it's for the current user's organization
        if (profile && data.organizationId) {
          const userOrgId = profile.role === 'organization' ? profile.id : profile.organization_id;
          if (userOrgId === data.organizationId) {
            // Dispatch custom event for pages to listen and refresh
            window.dispatchEvent(new CustomEvent('quotationExpired', {
              detail: {
                leadId: data.leadId,
                releasedUnits: data.releasedUnits,
                timestamp: data.timestamp
              }
            }));
            console.log(`Quotation expired for lead ${data.leadId}, units released: ${data.releasedUnits.join(', ')}`);
          }
        }
      });

      // Listen for call completion events (when agent and lead had a conversation)
      socketInstance.on('call-completed', (data: {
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
        console.log('📞 [Socket] Received call-completed event:', data);

        // Only process if it's for the current user
        if (profile && data.agentId === profile.id) {
          console.log('✅ [Socket] Call-completed event is for current agent, dispatching custom event');

          // Dispatch custom event for lead profile page to listen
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
        } else {
          console.log('ℹ️ [Socket] Call-completed event is not for current agent, ignoring');
        }
      });
      // Listen for call status update events (ringing, answered, etc.)
      socketInstance.on('call-status-update', (data: {
        leadId: string;
        agentId: string;
        organizationId: string;
        callId: string;
        callStatus: string;
        callDuration: number;
        timestamp: string;
      }) => {
        console.log('📞 [Socket] Received call-status-update event:', data);

        // Only process if it's for the current user
        if (profile && data.agentId === profile.id) {
          window.dispatchEvent(new CustomEvent('callStatusUpdate', {
            detail: data
          }));
        }
      });

      // Listen for inventory update events
      socketInstance.on('inventory-updated', (data: {
        projectId: string;
        plotId?: string;
        action: string;
        senderId: string;
        timestamp: string;
      }) => {
        console.log('🏗️ [Socket] Received inventory-updated event:', data);

        // Dispatch custom event for inventory-related pages to listen and refresh
        window.dispatchEvent(new CustomEvent('inventoryUpdated', {
          detail: data
        }));
      });
    }

    // Cleanup on unmount
    return () => {
      if (socketInstance) {
        socketInstance.off('connect');
        socketInstance.off('disconnect');
        socketInstance.off('connect_error');
        socketInstance.off('quotation-expired');
        socketInstance.off('call-completed');
        socketInstance.off('call-status-update');
        socketInstance.off('inventory-updated');
      }
    };
  }, [profile]);

  const value: SocketContextType = {
    isConnected,
  };

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

export default SocketProvider;
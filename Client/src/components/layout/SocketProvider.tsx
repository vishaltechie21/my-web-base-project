import { useEffect, useState, type ReactNode } from 'react'
import { Socket } from 'socket.io-client'
import { metaSocket } from '../../lib/socket'
import { useProfile } from '../../hooks/useProfile'
import { toast } from 'sonner'

import { SocketContext, type SocketContextType } from './SocketContextDef'

interface SocketProviderProps {
  children: ReactNode
}

export function SocketProvider({ children }: SocketProviderProps) {
  const [isConnected, setIsConnected] = useState(false);
  const [socket, setSocket] = useState<Socket | null>(null);
  const { data: profile } = useProfile();

  useEffect(() => {
    if (!profile?.id) {
      // Disconnect socket and clear state on logout or when not authenticated
      metaSocket.disconnect();
      setSocket(null);
      setIsConnected(false);
      return;
    }

    // Connect to Socket.IO with user ID for targeted notifications
    const socketInstance = metaSocket.connect(profile.id);
    setSocket(socketInstance);


    if (socketInstance) {
      // Listen for connection events
      socketInstance.on('connect', () => {
        setIsConnected(true);
      });

      socketInstance.on('disconnect', () => {
        setIsConnected(false);
      });

      socketInstance.on('connect_error', () => {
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
        // Only process if it's for the current user's organization
        if (profile) {
          const userOrgId = profile.role === 'organization' ? profile.id : profile.organization_id;
          if (userOrgId === data.organizationId) {
            // Dispatch custom event for pages/widgets to listen
            window.dispatchEvent(new CustomEvent('callCompleted', {
              detail: data
            }));
          }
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
        // Only process if it's for the current user's organization
        if (profile) {
          const userOrgId = profile.role === 'organization' ? profile.id : profile.organization_id;
          if (userOrgId === data.organizationId) {
            window.dispatchEvent(new CustomEvent('callStatusUpdate', {
              detail: data
            }));
          }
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

        // Dispatch custom event for inventory-related pages to listen and refresh
        window.dispatchEvent(new CustomEvent('inventoryUpdated', {
          detail: data
        }));
      });

      // Listen for real-time notifications for UI Toasts
      socketInstance.on('notification', (data: {
        id: string;
        title: string;
        body: string;
        type: string;
      }) => {
        console.log('🔔 [Socket] Received notification event:', data);

        // Helper for icons based on notification type
        const getNotificationIcon = (type: string) => {
          switch (type) {
            case 'lead_assigned': return <i className="fas fa-user-plus text-primary"></i>;
            case 'lead_created': return <i className="fas fa-magic text-success"></i>;
            case 'deal_created': return <i className="fas fa-handshake text-info"></i>;
            case 'deal_won': return <i className="fas fa-trophy text-warning"></i>;
            case 'unit_booked': return <i className="fas fa-key text-success"></i>;
            case 'unit_registered': return <i className="fas fa-file-signature text-primary"></i>;
            case 'quotation_expired': return <i className="fas fa-clock text-error"></i>;
            default: return <i className="fas fa-bell text-neutral-500"></i>;
          }
        };

        // Show ultra-premium sonner toast
        toast.custom(() => (
          <div className="animate-in fade-in slide-in-from-top-4 pointer-events-auto flex w-full max-w-sm overflow-hidden rounded-2xl bg-white/95 shadow-2xl ring-1 ring-black/5 backdrop-blur-md border border-white/20">
            {/* Left accent bar */}
            <div className={`w-1 ${data.type === 'deal_won' ? 'bg-success' :
                data.type === 'lead_created' ? 'bg-success' :
                  'bg-primary'
              }`} />

            <div className="flex flex-1 items-center p-4">
              <div className="shrink-0">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-neutral-50 border border-neutral-100 shadow-sm text-xl">
                  {getNotificationIcon(data.type)}
                </div>
              </div>
              <div className="ml-4 flex-1">
                <h3 className="text-sm font-bold text-neutral-900 leading-tight">
                  {data.title}
                </h3>
                <p className="mt-1 text-sm text-neutral-600 line-clamp-2 leading-relaxed">
                  {data.body}
                </p>
              </div>
              <div className="ml-4 shrink-0">
                <button
                  onClick={() => toast.dismiss(data.id)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-neutral-400 hover:bg-neutral-100 hover:text-neutral-600 transition-all duration-200"
                >
                  <i className="fas fa-times"></i>
                </button>
              </div>
            </div>
          </div>
        ), {
          duration: 6000,
          id: data.id,
        });

        // Also show browser push notification if permission is granted
        if ('Notification' in window && Notification.permission === 'granted') {
          try {
            new Notification(data.title, {
              body: data.body,
              icon: '/logo.png',
              tag: `notification-${data.id}`, // Deduplicate
              requireInteraction: false
            });
          } catch (err) {
            console.error('Failed to show browser notification:', err);
          }
        }

        // Dispatch custom event for notification center or other components
        window.dispatchEvent(new CustomEvent('newNotification', {
          detail: data
        }));
      });

      // Listen for session revocation
      // Helper function to perform logout
      const performLogout = (reason: string) => {
        toast.error('Session Expired', {
          description: reason,
          duration: 5000,
        });
        
        console.log(`🔴 Logging out: ${reason}`);
        window.dispatchEvent(new CustomEvent('authError', {
          detail: { status: 403, message: reason }
        }));
      };

      socketInstance.on('session-revoked', (data: { sessionId: string }) => {
        console.log('🔴 [Socket] Session revocation event received');
        console.log(`   Revoked session ID: ${data.sessionId}`);
        
        const savedSession = localStorage.getItem('user_session');
        if (!savedSession) {
          console.log('⚠️  [Socket] No saved session in localStorage - user might already be logged out');
          return;
        }

        try {
          const parsed = JSON.parse(savedSession);
          const currentSessionId = parsed.session_id || parsed.sessionId;
          
          console.log(`   Current session ID: ${currentSessionId || 'NOT SET'}`);
          
          // Check if this revocation applies to the current session
          if (data.sessionId === 'all') {
            console.log('🚨 [Auto-Logout] ALL sessions revoked by administrator');
            performLogout('All sessions revoked by administrator');
            return;
          }
          
          if (data.sessionId === currentSessionId) {
            console.log('🚨 [Auto-Logout] Current session revoked - logging out immediately');
            performLogout('Your session has expired due to inactivity');
            return;
          }
          
          // If the revoked session doesn't match, it might be an old session
          // But we should still verify our current session is valid
          console.log(`ℹ️  [Socket] Revoked session ${data.sessionId.substring(0, 8)}... doesn't match current ${currentSessionId?.substring(0, 8) || 'UNKNOWN'}...`);
          console.log(`   Verifying current session is still valid...`);
          
          // Validate current session with backend
          if (parsed.token) {
            fetch(`${import.meta.env.VITE_API_BASE_URL || window.location.origin}/api/auth/session`, {
              headers: { 'Authorization': `Bearer ${parsed.token}` }
            }).then(res => {
              if (res.status === 403 || res.status === 401) {
                console.log('🚨 [Auto-Logout] Current session validation failed - session is also expired');
                performLogout('Your session has expired');
              } else {
                console.log('✅ [Socket] Current session is still valid - keeping user logged in');
              }
            }).catch(err => {
              console.error('❌ [Socket] Failed to validate session:', err);
            });
          }
        } catch (e) {
          console.error('Error parsing session for revocation check:', e);
        }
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
        socketInstance.off('notification');
        socketInstance.off('session-revoked');
      }

    };
  }, [profile]);

  const value: SocketContextType = {
    isConnected,
    socket,
  };

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

export default SocketProvider;

import { useEffect, useState, type ReactNode } from 'react'
import { Socket } from 'socket.io-client'
import { metaSocket } from './socket'
import { useProfile } from '@shared/hooks/useProfile'
import { API_BASE_URL, readStoredSessionRaw } from '@core/http/api'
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
      metaSocket.disconnect();
      setSocket(null);
      setIsConnected(false);
      return;
    }

    const socketInstance = metaSocket.connect(profile.id);
    setSocket(socketInstance);


    if (socketInstance) {
      socketInstance.on('connect', () => {
        setIsConnected(true);
      });

      socketInstance.on('disconnect', () => {
        setIsConnected(false);
      });

      socketInstance.on('connect_error', () => {
        setIsConnected(false);
      });

      socketInstance.on('quotation-expired', (data: {
        leadId: string;
        organizationId: string | null;
        releasedUnits: string[];
        timestamp: string;
      }) => {
        if (profile && data.organizationId) {
          const userOrgId = profile.role === 'organization' ? profile.id : profile.organization_id;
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
      });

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
        if (profile) {
          const userOrgId = profile.role === 'organization' ? profile.id : profile.organization_id;
          if (userOrgId === data.organizationId) {
            window.dispatchEvent(new CustomEvent('callCompleted', {
              detail: data
            }));
          }
        }
      });

      socketInstance.on('call-status-update', (data: {
        leadId: string;
        agentId: string;
        organizationId: string;
        callId: string;
        callStatus: string;
        callDuration: number;
        timestamp: string;
      }) => {
        if (profile) {
          const userOrgId = profile.role === 'organization' ? profile.id : profile.organization_id;
          if (userOrgId === data.organizationId) {
            window.dispatchEvent(new CustomEvent('callStatusUpdate', {
              detail: data
            }));
          }
        }
      });

      socketInstance.on('inventory-updated', (data: {
        projectId: string;
        plotId?: string;
        action: string;
        senderId: string;
        timestamp: string;
      }) => {

        window.dispatchEvent(new CustomEvent('inventoryUpdated', {
          detail: data
        }));
      });

      socketInstance.on('notification', (data: {
        id: string;
        title: string;
        body: string;
        type: string;
      }) => {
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

        toast.custom(() => (
          <div className="animate-in fade-in slide-in-from-top-4 pointer-events-auto flex w-full max-w-sm overflow-hidden rounded-2xl bg-white/95 shadow-2xl ring-1 ring-black/5 backdrop-blur-md border border-white/20">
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

        if ('Notification' in window && Notification.permission === 'granted') {
          try {
            new Notification(data.title, {
              body: data.body,
              icon: '/icons/icon-192.png',
              tag: `notification-${data.id}`,
              requireInteraction: false
            });
          } catch (_err) {
            void _err
          }
        }

        window.dispatchEvent(new CustomEvent('newNotification', {
          detail: data
        }));
      });

      const performLogout = (reason: string) => {
        toast.error('Session Expired', {
          description: reason,
          duration: 5000,
        });
        
        window.dispatchEvent(new CustomEvent('authError', {
          detail: { status: 401, message: reason }
        }));
      };

      socketInstance.on('session-revoked', (data: { sessionId: string }) => {
        const savedSession = readStoredSessionRaw();
        if (!savedSession) {
          return;
        }

        try {
          const parsed = JSON.parse(savedSession);
          const currentSessionId = parsed.session_id || parsed.sessionId;
          
          if (data.sessionId === 'all') {
            performLogout('All sessions revoked by administrator');
            return;
          }
          
          if (data.sessionId === currentSessionId) {
            performLogout('Your session has expired. Please sign in again.');
            return;
          }
          
          if (parsed.token) {
            fetch(`${API_BASE_URL}/api/auth/session`, {
              headers: { 'Authorization': `Bearer ${parsed.token}` }
            }).then(async (res) => {
              if (res.status === 401) {
                performLogout('Your session has expired');
              } else if (res.status === 403) {
                const body = await res.clone().json().catch(() => null);
                const errText = `${body?.error ?? ''} ${body?.message ?? ''}`;
                if (/revoked|invalid or expired|account is|account_frozen/i.test(errText)) {
                  performLogout('Your session has expired');
                }
              }
            }).catch((_err) => {
              void _err
            });
          }
        } catch (_e) {
          void _e
        }
      });

    }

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

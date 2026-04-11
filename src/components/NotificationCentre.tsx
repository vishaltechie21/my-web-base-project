import { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from '../../supabase/lib/supabase';
import { toast } from 'sonner';
import { NotificationService } from '../services/notificationService';
import { useAuth } from './layout/auth-context';
import type { Notification } from '../types/notification';
import { formatDistanceToNow, parseISO } from 'date-fns';
import { useNavigationGuard } from '../hooks/useNavigationGuard';

interface NotificationCentreProps {
  className?: string;
}

export function NotificationCentre({ className = '' }: NotificationCentreProps) {
  const { user } = useAuth();
  const { attemptNavigation } = useNavigationGuard();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const notificationRef = useRef<HTMLDivElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);

  const loadNotifications = useCallback(async () => {
    if (!user?.id) return;

    setLoading(true);
    try {
      const notificationList = await NotificationService.getNotifications(user.id);
      setNotifications(notificationList);
      setUnreadCount(notificationList.filter(n => !n.read).length);
    } catch (error) {
      console.error('Failed to load notifications:', error);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);
  const getPriorityIcon = (priority: Notification['priority']) => {
    switch (priority) {
      case 'urgent': return 'fa-circle-exclamation';
      case 'high': return 'fa-triangle-exclamation';
      case 'normal': return 'fa-circle-info';
      case 'low': return 'fa-circle';
      default: return 'fa-circle-info';
    }
  };

  const getNotificationRoute = useCallback((notification: Notification): string | null => {
    const meta = notification.metadata ?? {};

    switch (notification.type) {
      // Lead-related
      case 'lead_assigned':
      case 'lead_updated':
      case 'lead_created':
        return notification.lead_id ? `/leads/profile/${notification.lead_id}` : '/leads';

      // Deal-related
      case 'deal_created':
      case 'deal_won':
        return notification.lead_id ? `/leads/profile/${notification.lead_id}` : '/deals';

      case 'unit_booked':
      case 'unit_registered':
        return notification.lead_id ? `/leads/profile/${notification.lead_id}` : null;

      // Leave management
      case 'leave_request':
        return '/hrms/leaves/approvals';
      case 'leave_approved':
      case 'leave_rejected':
        return '/hrms/leaves';

      // Attendance
      case 'attendance_missing':
        return '/hrms/attendance';

      // Onboarding / Offboarding
      case 'onboarding':
      case 'onboarding_task_due':
        return '/hrms/onboarding';
      case 'offboarding_task_due':
        return '/hrms/offboarding';

      // Appraisal
      case 'appraisal_due': {
        const appraisalId = meta.appraisal_id as string | undefined;
        return appraisalId ? `/hrms/appraisal/${appraisalId}` : '/hrms/appraisal';
      }

      // Contract / Documents
      case 'contract_renewal':
        return '/hrms/documents';

      // Task
      case 'task_reminder':
        return '/hrms/tasks';

      // Birthday
      case 'birthday_reminder':
        return '/hrms';

      // User / Permissions
      case 'user_created':
      case 'user_approved':
      case 'permission_granted':
        return '/hrms/employees';

      // System / Integration
      case 'system_alert':
      case 'integration_sync':
      case 'system':
      case 'message':
        return null;

      default:
        return null;
    }
  }, []);

  const handleNotificationClick = useCallback(async (notification: Notification) => {
    // Mark notification as read if it's unread
    if (!notification.read) {
      try {
        await NotificationService.markAsRead(notification.id);
        setNotifications(prev =>
          prev.map(n =>
            n.id === notification.id
              ? { ...n, read: true, read_at: new Date().toISOString() }
              : n
          )
        );
        setUnreadCount(prev => Math.max(0, prev - 1));
      } catch (error) {
        console.error('Failed to mark notification as read:', error);
      }
    }

    // Derive the target route from notification type/metadata
    const route = getNotificationRoute(notification);

    if (route) {
      const navigated = await attemptNavigation(route);
      if (navigated) {
        setIsOpen(false);
      }
    }
  }, [attemptNavigation, getNotificationRoute]);

  // Load notifications
  useEffect(() => {
    if (user?.id) {
      loadNotifications();
    }
  }, [user?.id, loadNotifications]);

  // Realtime notifications listener
  useEffect(() => {
    if (!user?.id) return;


    const channel = supabase
      .channel(`user-notifications-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notification',
          filter: `user_id=eq.${user.id}`
        },
        async (payload) => {
          const newNotification = payload.new as Notification;

          // Update local state
          setNotifications(prev => [newNotification, ...prev]);
          setUnreadCount(prev => prev + 1);

          // Show sonner toast
          toast.info(newNotification.title, {
            description: newNotification.body,
            duration: 5000,
            action: {
              label: 'View',
              onClick: () => handleNotificationClick(newNotification)
            }
          });

          // Also show browser push notification if permission is granted
          if ('Notification' in window && Notification.permission === 'granted') {
            try {
              new Notification(newNotification.title, {
                body: newNotification.body,
                icon: '/logo.png',
                tag: `notif-${newNotification.id}`
              });
            } catch (err) {
              console.error('Failed to show browser notification:', err);
            }
          }
        }
      )
      .subscribe((_status) => {
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id, attemptNavigation, handleNotificationClick]);

  // Handle clicks outside the notification popup
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (!isOpen) return;

      const target = event.target as Node;

      // Check if click is outside both the notification button and the popup
      if (
        notificationRef.current &&
        popupRef.current &&
        !notificationRef.current.contains(target) &&
        !popupRef.current.contains(target)
      ) {
        setIsOpen(false);
      }
    };

    // Add event listener when popup is open
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    // Cleanup event listener
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);


  const handleMarkAllAsRead = async () => {
    if (!user?.id || unreadCount === 0) return;

    try {
      await NotificationService.markAllAsRead(user.id);
      setNotifications(prev =>
        prev.map(n => ({
          ...n,
          read: true,
          read_at: n.read_at || new Date().toISOString()
        }))
      );
      setUnreadCount(0);
    } catch (error) {
      console.error('Failed to mark all notifications as read:', error);
    }
  };

  const formatTimeAgo = (dateString: string) => {
    try {

      // Ensure the timestamp is treated as UTC
      // Supabase might return timestamps without 'Z' suffix
      let utcString = dateString;
      if (!utcString.endsWith('Z') && !utcString.includes('+') && !utcString.includes('-', 10)) {
        utcString = utcString + 'Z';
      }


      // Parse the date string as ISO format (UTC)
      const date = parseISO(utcString);


      // Get the time difference in a human-readable format
      const timeAgo = formatDistanceToNow(date, { addSuffix: true });


      // Customize the output to match the existing format
      if (timeAgo.includes('less than a minute')) {
        return 'Just now';
      }

      return timeAgo;
    } catch (error) {
      console.error('Error formatting date:', error);
      return 'Just now';
    }
  };

  // Note: getPriorityColor function removed - was not being used

  const getPriorityBadgeStyle = (priority: Notification['priority']) => {
    switch (priority) {
      case 'urgent': return 'bg-error-light text-error border-error';
      case 'high': return 'bg-warning-light text-warning border-warning';
      case 'normal': return 'bg-primary-100 text-primary-600 border-primary-300';
      case 'low': return 'bg-neutral-100 text-neutral-700 border-neutral-300';
      default: return 'bg-primary-100 text-primary-600 border-primary-300';
    }
  };


  return (
    <div className={`relative ${className}`} ref={notificationRef}>
      {/* Notification Bell Icon - Enhanced */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="relative p-2.5 text-neutral-600 hover:text-primary hover:bg-primary-50 focus:outline-none focus:ring-2 focus:ring-primary/20 rounded-xl transition-all duration-200 cursor-pointer"
        aria-label="Notifications"
      >
        <i className="fa-solid fa-bell text-xl" aria-hidden></i>

        {/* Unread Count Badge - Enhanced */}
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 bg-error text-white text-xs rounded-full min-w-[20px] h-5 px-1.5 flex items-center justify-center font-bold shadow-lg">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {/* Notification Dropdown - Enhanced */}
      {isOpen && (
        <>
          {/* Backdrop */}
          <div
            className="fixed inset-0 z-[9998]"
            onClick={() => setIsOpen(false)}
          />

          <div
            ref={popupRef}
            className="fixed right-4 top-20 w-96 bg-white rounded-xl shadow-2xl border border-neutral-300 z-[9999] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header - Dashboard style */}
            <div className="bg-gradient-to-r from-primary to-primary-dark p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center">
                  <div className="w-10 h-10 bg-white/20 rounded-lg flex items-center justify-center mr-3">
                    <i className="fa-solid fa-bell text-primary text-lg"></i>
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-primary">Notifications</h3>
                    <p className="text-xs text-primary/80">
                      {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up!'}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setIsOpen(false)}
                  className="text-primary/80 hover:text-primary hover:bg-primary/10 p-2 rounded-lg transition-colors cursor-pointer"
                  aria-label="Close notifications"
                >
                  <i className="fa-solid fa-xmark text-xl"></i>
                </button>
              </div>
            </div>

            {/* Notification List */}
            <div className="max-h-[500px] overflow-y-auto">
              {loading ? (
                <div className="p-8 text-center">
                  <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary mx-auto mb-3"></div>
                  <p className="text-neutral-700 font-semibold">Loading notifications...</p>
                </div>
              ) : notifications.length === 0 ? (
                <div className="p-8 text-center">
                  <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-4">
                    <i className="fa-solid fa-bell-slash text-neutral-500 text-2xl"></i>
                  </div>
                  <p className="text-neutral-800 font-bold mb-1">No notifications yet</p>
                  <p className="text-neutral-600 text-sm">We'll notify you when something happens</p>
                </div>
              ) : (
                <div className="divide-y divide-neutral-200">
                  {notifications.map((notification) => (
                    <div
                      key={notification.id}
                      onClick={() => handleNotificationClick(notification)}
                      className={`p-4 hover:bg-neutral-100 cursor-pointer transition-colors duration-150 ${!notification.read ? 'bg-primary-50/50' : 'bg-white'
                        } ${getNotificationRoute(notification) ? 'hover:bg-primary-50' : ''}`}
                      title={getNotificationRoute(notification) ? 'Click to view details' : undefined}
                    >
                      <div className="flex items-start gap-3">
                        {/* Priority Icon */}
                        <div className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 border-2 ${getPriorityBadgeStyle(notification.priority)}`}>
                          <i className={`fa-solid ${getPriorityIcon(notification.priority)} text-base`}></i>
                        </div>

                        {/* Content */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2 mb-1">
                            <h4 className="text-sm font-bold text-neutral-900 line-clamp-1">
                              {notification.title}
                            </h4>
                            {!notification.read && (
                              <div className="w-2.5 h-2.5 bg-primary rounded-full flex-shrink-0 mt-1.5"></div>
                            )}
                          </div>

                          <p className="text-sm text-neutral-700 line-clamp-2 mb-2 leading-relaxed">
                            {notification.body}
                          </p>

                          {/* Footer */}
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs text-neutral-600 font-medium">
                              <i className="fa-regular fa-clock mr-1 text-neutral-500"></i>
                              {formatTimeAgo(notification.created_at)}
                            </span>

                            {notification.channels.includes('push') && (
                              <span className="text-xs bg-success-light text-success px-2 py-1 rounded-full font-semibold border border-success">
                                <i className="fa-solid fa-paper-plane mr-1"></i>
                                Push
                              </span>
                            )}

                            <span className={`text-xs px-2 py-1 rounded-full font-semibold border ${getPriorityBadgeStyle(notification.priority)}`}>
                              {notification.priority}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Footer - if there are notifications */}
            {!loading && notifications.length > 0 && (
              <div className="border-t border-neutral-300 p-3 bg-neutral-50">
                <button
                  onClick={handleMarkAllAsRead}
                  disabled={unreadCount === 0}
                  className={`w-full text-center text-sm font-semibold transition-colors cursor-pointer ${unreadCount === 0
                    ? 'text-neutral-400 cursor-not-allowed'
                    : 'text-primary hover:text-primary-dark'
                    }`}
                >
                  <i className="fa-solid fa-check-double mr-2"></i>
                  Mark all as read
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export default NotificationCentre;
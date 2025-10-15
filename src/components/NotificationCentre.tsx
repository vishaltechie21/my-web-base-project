import { useState, useEffect } from 'react';
import { NotificationService } from '../services/notificationService';
import { useAuth } from './layout/auth-context';
import type { Notification } from '../types/notification';
import { formatDistanceToNow, parseISO } from 'date-fns';

interface NotificationCentreProps {
  className?: string;
}

export function NotificationCentre({ className = '' }: NotificationCentreProps) {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  // Load notifications
  useEffect(() => {
    if (user?.id) {
      loadNotifications();
    }
  }, [user?.id]);

  const loadNotifications = async () => {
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
  };

  const handleMarkAsRead = async (notification: Notification) => {
    if (notification.read) return;
    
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
  };

  const formatTimeAgo = (dateString: string) => {
    try {
      console.log('🔍 DEBUG formatTimeAgo:', {
        input: dateString,
        currentTime: new Date().toISOString(),
        localTime: new Date().toString()
      });
      
      // Ensure the timestamp is treated as UTC
      // Supabase might return timestamps without 'Z' suffix
      let utcString = dateString;
      if (!utcString.endsWith('Z') && !utcString.includes('+') && !utcString.includes('-', 10)) {
        utcString = utcString + 'Z';
      }
      
      console.log('🔍 DEBUG UTC string:', utcString);
      
      // Parse the date string as ISO format (UTC)
      const date = parseISO(utcString);
      
      console.log('🔍 DEBUG parsed date:', {
        parsed: date.toString(),
        parsedISO: date.toISOString(),
        timezoneOffset: date.getTimezoneOffset()
      });
      
      // Get the time difference in a human-readable format
      const timeAgo = formatDistanceToNow(date, { addSuffix: true });
      
      console.log('🔍 DEBUG timeAgo result:', timeAgo);
      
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

  const getPriorityColor = (priority: Notification['priority']) => {
    switch (priority) {
      case 'urgent': return 'text-error';
      case 'high': return 'text-warning';
      case 'normal': return 'text-primary';
      case 'low': return 'text-neutral-600';
      default: return 'text-primary';
    }
  };

  return (
    <div className={`relative ${className}`}>
      {/* Notification Bell Icon */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="relative p-2 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 focus:outline-none focus:ring-2 focus:ring-primary rounded-lg transition-all duration-200 cursor-pointer"
        aria-label="Notifications"
      >
        <i className="fa-solid fa-bell text-lg" aria-hidden></i>
        
        {/* Unread Count Badge */}
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 bg-error text-white text-xs rounded-full h-5 w-5 flex items-center justify-center font-semibold shadow-sm">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {/* Notification Dropdown */}
      {isOpen && (
        <div className="absolute right-0 top-12 w-80 bg-white rounded-lg shadow-lg border border-neutral-200 z-[9999]">
          <div className="p-4 border-b border-neutral-200">
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-semibold text-neutral-900">Notifications</h3>
              <button
                onClick={() => setIsOpen(false)}
                className="text-neutral-400 hover:text-neutral-600 cursor-pointer"
              >
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                </svg>
              </button>
            </div>
          </div>

          <div className="max-h-96 overflow-y-auto">
            {loading ? (
              <div className="p-4 text-center text-neutral-500">
                Loading notifications...
              </div>
            ) : notifications.length === 0 ? (
              <div className="p-4 text-center text-neutral-500">
                No notifications yet
              </div>
            ) : (
              <div className="divide-y divide-neutral-200">
                {notifications.map((notification) => (
                  <div
                    key={notification.id}
                    onClick={() => handleMarkAsRead(notification)}
                    className={`p-4 hover:bg-neutral-50 cursor-pointer ${
                      !notification.read ? 'bg-primary-100 border-l-4 border-l-primary' : ''
                    }`}
                  >
                    <div className="flex justify-between items-start">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <h4 className="text-sm font-medium text-neutral-900 truncate">
                            {notification.title}
                          </h4>
                          <span className={`ml-2 text-xs font-medium ${getPriorityColor(notification.priority)}`}>
                            {notification.priority}
                          </span>
                        </div>
                        <p className="text-sm text-neutral-600 mt-1 line-clamp-2">
                          {notification.body}
                        </p>
                        <div className="flex items-center justify-between mt-2">
                          <span className="text-xs text-neutral-400">
                            {formatTimeAgo(notification.created_at)}
                          </span>
                          {notification.channels.includes('push') && (
                            <span className="text-xs bg-success-light text-success-dark px-2 py-1 rounded">
                              Push
                            </span>
                          )}
                        </div>
                      </div>
                      {!notification.read && (
                        <div className="ml-2 flex-shrink-0">
                          <div className="w-2 h-2 bg-primary rounded-full"></div>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default NotificationCentre;

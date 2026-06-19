export type NotificationType =
  | 'lead_assigned'
  | 'lead_updated'
  | 'lead_created'
  | 'lead_status_changed'
  | 'lead_deleted'
  | 'user_created'
  | 'user_approved'
  | 'permission_granted'
  | 'system_alert'
  | 'integration_sync'
  | 'task_reminder'
  | 'task_assigned'
  | 'message'
  | 'system'
  | 'birthday_reminder'
  | 'appraisal_due'
  | 'contract_renewal'
  | 'leave_request'
  | 'leave_approved'
  | 'leave_rejected'
  | 'attendance_missing'
  | 'onboarding_task_due'
  | 'offboarding_task_due'
  | 'onboarding'
  | 'deal_created'
  | 'deal_won'
  | 'deal_updated'
  | 'unit_booked'
  | 'unit_registered'
  | 'unit_status_changed';


export type NotificationPriority = 'low' | 'normal' | 'high' | 'urgent';

export type NotificationDeliveryStatus = 'pending' | 'sent' | 'failed' | 'delivered';

export type NotificationChannel = 'in_app' | 'push' | 'email' | 'sms';

export interface Notification {
  id: number;
  user_id: string;
  title: string;
  body: string;
  type: NotificationType;
  priority: NotificationPriority;
  read: boolean;
  read_at: string | null;
  send_at: string | null;
  created_at: string;
  lead_id: string | null;
  organization_id: string | null;
  action_type: string | null;
  metadata: Record<string, unknown>;
  channels: NotificationChannel[];
  sent_at: string | null;
  delivery_status: NotificationDeliveryStatus;
}

export interface CreateNotificationRequest {
  user_id: string;
  title: string;
  body: string;
  type: NotificationType;
  priority?: NotificationPriority;
  channels?: NotificationChannel[];
  send_at?: string;
  lead_id?: string;
  organization_id?: string;
  action_type?: string;
  metadata?: Record<string, unknown>;
}

export type NotificationPermissionState = 'granted' | 'denied' | 'default';

export interface NotificationPermission {
  granted: boolean;
  permission: NotificationPermissionState;
}

// HRMS Notification Utilities
// Functions to send HRMS-related notifications

import { NotificationService } from '@shared/api/notificationService'

/**
 * Notify employee about birthday
 */
export async function notifyBirthday(userId: string): Promise<void> {
  try {
    await NotificationService.createNotification({
      user_id: userId,
      title: 'Happy Birthday!',
      body: 'Wishing you a wonderful birthday!',
      type: 'birthday_reminder',
      priority: 'normal',
      channels: ['in_app', 'push']
    })
  } catch (error) {
    console.error('Error sending birthday notification:', error)
  }
}

/**
 * Notify about upcoming appraisal
 */
export async function notifyAppraisalDue(
  userId: string,
  appraisalId: string
): Promise<void> {
  try {
    await NotificationService.createNotification({
      user_id: userId,
      title: 'Appraisal Due',
      body: 'Your performance appraisal is due. Please complete it.',
      type: 'appraisal_due',
      priority: 'high',
      channels: ['in_app', 'push', 'email'],
      metadata: { appraisal_id: appraisalId }
    })
  } catch (error) {
    console.error('Error sending appraisal notification:', error)
  }
}

/**
 * Notify about contract renewal
 */
export async function notifyContractRenewal(
  userId: string,
  documentId: string
): Promise<void> {
  try {
    await NotificationService.createNotification({
      user_id: userId,
      title: 'Contract Renewal Reminder',
      body: 'Your contract is expiring soon. Please review and renew.',
      type: 'contract_renewal',
      priority: 'high',
      channels: ['in_app', 'push', 'email'],
      metadata: { document_id: documentId }
    })
  } catch (error) {
    console.error('Error sending contract renewal notification:', error)
  }
}

/**
 * Notify about leave request
 */
export async function notifyLeaveRequest(
  leaveRequestId: string,
  approverId: string
): Promise<void> {
  try {
    await NotificationService.createNotification({
      user_id: approverId,
      title: 'Leave Request Pending',
      body: 'A new leave request requires your approval.',
      type: 'leave_request',
      priority: 'normal',
      channels: ['in_app', 'push'],
      metadata: { leave_request_id: leaveRequestId }
    })
  } catch (error) {
    console.error('Error sending leave request notification:', error)
  }
}

/**
 * Notify about leave approval
 */
export async function notifyLeaveApproval(
  userId: string
): Promise<void> {
  try {
    await NotificationService.createNotification({
      user_id: userId,
      title: 'Leave Request Approved',
      body: 'Your leave request has been approved.',
      type: 'leave_approved',
      priority: 'normal',
      channels: ['in_app', 'push']
    })
  } catch (error) {
    console.error('Error sending leave approval notification:', error)
  }
}

/**
 * Notify about missing attendance
 */
export async function notifyAttendanceMissing(
  userId: string,
  date: Date
): Promise<void> {
  try {
    await NotificationService.createNotification({
      user_id: userId,
      title: 'Attendance Missing',
      body: `You haven't marked attendance for ${date.toLocaleDateString()}.`,
      type: 'attendance_missing',
      priority: 'normal',
      channels: ['in_app', 'push'],
      metadata: { date: date.toISOString() }
    })
  } catch (error) {
    console.error('Error sending attendance missing notification:', error)
  }
}

/**
 * Notify about onboarding task due
 */
export async function notifyOnboardingTaskDue(
  userId: string,
  taskTitle: string
): Promise<void> {
  try {
    await NotificationService.createNotification({
      user_id: userId,
      title: 'Onboarding Task Due',
      body: `Please complete: ${taskTitle}`,
      type: 'onboarding_task_due',
      priority: 'normal',
      channels: ['in_app', 'push']
    })
  } catch (error) {
    console.error('Error sending onboarding task notification:', error)
  }
}

/**
 * Notify about offboarding task due
 */
export async function notifyOffboardingTaskDue(
  userId: string,
  taskTitle: string
): Promise<void> {
  try {
    await NotificationService.createNotification({
      user_id: userId,
      title: 'Offboarding Task Due',
      body: `Please complete: ${taskTitle}`,
      type: 'offboarding_task_due',
      priority: 'normal',
      channels: ['in_app', 'push']
    })
  } catch (error) {
    console.error('Error sending offboarding task notification:', error)
  }
}

/**
 * Notify employee about new task assignment
 */
export async function notifyTaskAssigned(
  userId: string,
  taskTitle: string,
  assignedByName: string,
  taskId: string
): Promise<void> {
  try {
    await NotificationService.createNotification({
      user_id: userId,
      title: 'New Task Assigned',
      body: `You have been assigned a new task: "${taskTitle}" by ${assignedByName}.`,
      type: 'task_assigned',
      priority: 'normal',
      channels: ['in_app', 'push'],
      metadata: { task_id: taskId }
    })
  } catch (error) {
    console.error('Error sending task assignment notification:', error)
  }
}


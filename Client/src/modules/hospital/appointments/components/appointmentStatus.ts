/**
 * Appointment status / type presentation and the queue transition rules.
 *
 * The allowed transitions mirror the server's own transition table, so the
 * queue never offers a button the API would reject.
 */
import type { AppointmentStatusAction } from '@shared/api/hospitalApi';
import type { HmsAppointmentStatus, HmsAppointmentType } from '@hospital/types';

/** Props handed straight to the shared StatusBadge. */
export interface AppointmentStatusView {
  label: string;
  status?: string;
  tone?: string;
}

const STATUS_VIEWS: Record<HmsAppointmentStatus, AppointmentStatusView> = {
  scheduled: { label: 'Scheduled', tone: 'blue' },
  confirmed: { label: 'Confirmed', tone: 'teal' },
  checked_in: { label: 'Checked In', tone: 'amber' },
  in_consultation: { label: 'In Consultation', tone: 'purple' },
  completed: { label: 'Completed', status: 'completed' },
  cancelled: { label: 'Cancelled', status: 'cancelled' },
  no_show: { label: 'No Show', tone: 'rose' },
};

export function appointmentStatusView(
  status: HmsAppointmentStatus | string | null | undefined
): AppointmentStatusView {
  if (!status) return { label: 'Unknown', tone: 'neutral' };
  return STATUS_VIEWS[status as HmsAppointmentStatus] ?? { label: String(status), tone: 'neutral' };
}

export function appointmentStatusLabel(
  status: HmsAppointmentStatus | string | null | undefined
): string {
  return appointmentStatusView(status).label;
}

export const APPOINTMENT_STATUSES: HmsAppointmentStatus[] = [
  'scheduled',
  'confirmed',
  'checked_in',
  'in_consultation',
  'completed',
  'cancelled',
  'no_show',
];

/** Queue groups, most urgent first. */
export const QUEUE_GROUPS: HmsAppointmentStatus[] = [
  'in_consultation',
  'checked_in',
  'confirmed',
  'scheduled',
  'completed',
  'no_show',
  'cancelled',
];

const TYPE_LABELS: Record<HmsAppointmentType, string> = {
  consultation: 'Consultation',
  follow_up: 'Follow-up',
  emergency: 'Emergency',
  procedure: 'Procedure',
  teleconsult: 'Teleconsult',
};

export const APPOINTMENT_TYPES: HmsAppointmentType[] = [
  'consultation',
  'follow_up',
  'emergency',
  'procedure',
  'teleconsult',
];

export function appointmentTypeLabel(
  type: HmsAppointmentType | string | null | undefined
): string {
  if (!type) return 'Consultation';
  return TYPE_LABELS[type as HmsAppointmentType] ?? String(type);
}

export interface QueueAction {
  action: AppointmentStatusAction;
  label: string;
  icon: string;
}

/** The one forward step offered for a queue row, or null when it is closed. */
export function nextQueueAction(
  status: HmsAppointmentStatus | string | null | undefined
): QueueAction | null {
  switch (status) {
    case 'scheduled':
    case 'confirmed':
      return { action: 'check_in', label: 'Check in', icon: 'fa-right-to-bracket' };
    case 'checked_in':
      return { action: 'start', label: 'Start', icon: 'fa-play' };
    case 'in_consultation':
      return { action: 'complete', label: 'Complete', icon: 'fa-check' };
    default:
      return null;
  }
}

export function canMarkNoShow(status: HmsAppointmentStatus | string | null | undefined): boolean {
  return status === 'scheduled' || status === 'confirmed' || status === 'checked_in';
}

/** Completed / cancelled / no-show rows can no longer be acted on. */
export function isClosedAppointment(
  status: HmsAppointmentStatus | string | null | undefined
): boolean {
  return status === 'completed' || status === 'cancelled' || status === 'no_show';
}

/**
 * The API client throws a plain Error, so a double-booking (HTTP 409) is
 * recognised from the message the server sends for that constraint.
 */
export function isSlotConflict(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const message = err.message.toLowerCase();
  return (
    message.includes('409') ||
    message.includes('conflict') ||
    message.includes('already has an appointment') ||
    message.includes('already taken') ||
    message.includes('slot is already')
  );
}

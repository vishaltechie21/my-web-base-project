/** Move an appointment to a new date/time. */
import { useState } from 'react';
import { toast } from 'react-toastify';
import { format, isValid } from 'date-fns';
import FormField from '@shared/components/ui/FormField';
import { hospitalAppointmentApi } from '@shared/api/hospitalApi';
import type { HmsAppointment } from '@hospital/types';
import {
  errorMessage,
  formatDateTime,
  INPUT_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  toDate,
} from '@hospital/dashboard/components/hospitalFormat';
import { Modal, ModalActions } from '@shared/components/ui/Modal';
import { isSlotConflict } from '@hospital/appointments/components/appointmentStatus';

export interface RescheduleModalProps {
  isOpen: boolean;
  appointment: HmsAppointment;
  onClose: () => void;
  onRescheduled: (appointment: HmsAppointment) => void;
}

/** `datetime-local` wants `yyyy-MM-ddTHH:mm` in local time. */
function toLocalInputValue(value: string | null | undefined): string {
  const parsed = toDate(value);
  return parsed ? format(parsed, "yyyy-MM-dd'T'HH:mm") : '';
}

export default function RescheduleModal({
  isOpen,
  appointment,
  onClose,
  onRescheduled,
}: RescheduleModalProps) {
  const [scheduledAt, setScheduledAt] = useState(toLocalInputValue(appointment.scheduled_at));
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async () => {
    const parsed = new Date(scheduledAt);
    if (!scheduledAt || !isValid(parsed)) {
      setError('Pick a valid date and time');
      return;
    }
    if (parsed.getTime() <= Date.now()) {
      setError('Pick a time in the future');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const updated = await hospitalAppointmentApi.reschedule(appointment.id, {
        scheduled_at: parsed.toISOString(),
        reason: reason.trim() || undefined,
      });
      toast.success('Appointment rescheduled');
      onRescheduled(updated);
    } catch (err) {
      if (isSlotConflict(err)) {
        toast.error('That slot was just taken');
        setError('That slot was just taken. Choose another time.');
      } else {
        toast.error(errorMessage(err));
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      title="Reschedule Appointment"
      subtitle={`${appointment.appointment_no} · currently ${formatDateTime(
        appointment.scheduled_at
      )}`}
      icon="fa-solid fa-calendar-day"
      size="md"
      onClose={onClose}
      footer={
        <ModalActions>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className={SECONDARY_BUTTON_CLASS}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={saving}
            className={PRIMARY_BUTTON_CLASS}
          >
            {saving && <i className="fa-solid fa-circle-notch fa-spin text-[11px]" aria-hidden />}
            <span>Reschedule</span>
          </button>
        </ModalActions>
      }
    >
      <div className="space-y-3">
        <FormField label="New date and time" required error={error} htmlFor="reschedule-at">
          <input
            id="reschedule-at"
            type="datetime-local"
            min={toLocalInputValue(new Date().toISOString())}
            value={scheduledAt}
            onChange={(event) => setScheduledAt(event.target.value)}
            className={INPUT_CLASS}
          />
        </FormField>

        <FormField label="Reason" hint="Shown on the appointment trail" htmlFor="reschedule-reason">
          <input
            id="reschedule-reason"
            type="text"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Doctor unavailable, patient request..."
            className={INPUT_CLASS}
          />
        </FormField>

        <p className="rounded-lg bg-neutral-50 px-3 py-2 text-[11px] text-neutral-500">
          Patient: <strong className="text-neutral-700">{appointment.patient_name || '—'}</strong>
          {appointment.doctor_name ? ` · Doctor: ${appointment.doctor_name}` : ''}
        </p>
      </div>
    </Modal>
  );
}

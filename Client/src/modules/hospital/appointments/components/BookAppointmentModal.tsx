/**
 * Book an appointment: pick a patient, a doctor and a date, then one of the
 * slots the server reports for that doctor on that date.
 *
 * Slots are never trusted as a reservation -- the server's unique index is the
 * real guard, so a 409 on submit re-fetches the slots and asks for another one.
 */
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { format } from 'date-fns';
import FormField from '@shared/components/ui/FormField';
import EmptyState from '@shared/components/ui/EmptyState';
import {
  hospitalAppointmentApi,
  hospitalDoctorApi,
} from '@shared/api/hospitalApi';
import type {
  HmsAppointment,
  HmsAppointmentType,
  HmsPatient,
  HmsSlot,
} from '@hospital/types';
import {
  errorMessage,
  formatMoney,
  formatTime,
  INPUT_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from '@hospital/dashboard/components/hospitalFormat';
import { Modal, ModalActions } from '@shared/components/ui/Modal';
import {
  APPOINTMENT_TYPES,
  appointmentTypeLabel,
  isSlotConflict,
} from '@hospital/appointments/components/appointmentStatus';
import { CreatableSelect } from '@shared/components/ui/CreatableSelect';
import PatientPicker from '@hospital/shared/components/PatientPicker';
import DoctorSelect from '@hospital/shared/components/selects/DoctorSelect';
import { useDoctorList } from '@hospital/shared/components/selects/useDoctorList';
import { useFormValidation } from '@shared/validation/useFormValidation';
import { bookingSchema } from '@hospital/shared/validation/schemas';
import { FormErrorsContext } from '@shared/components/ui/form-errors';

export interface BookAppointmentModalProps {
  isOpen: boolean;
  /** Pre-selected patient, e.g. when booking from a patient record. */
  initialPatient?: HmsPatient | null;
  onClose: () => void;
  onBooked: (appointment: HmsAppointment) => void;
}

export default function BookAppointmentModal({
  isOpen,
  initialPatient = null,
  onClose,
  onBooked,
}: BookAppointmentModalProps) {
  const [patient, setPatient] = useState<HmsPatient | null>(initialPatient);

  useEffect(() => {
    if (isOpen && initialPatient) {
      setPatient(initialPatient);
    }
  }, [isOpen, initialPatient]);

  const [doctorId, setDoctorId] = useState('');
  const [date, setDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [slots, setSlots] = useState<HmsSlot[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<HmsSlot | null>(null);

  const [appointmentType, setAppointmentType] = useState<HmsAppointmentType>('consultation');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const doctors = useDoctorList();
  const selectedDoctor = doctors.find((item) => item.id === doctorId) ?? null;

  const loadSlots = useCallback(async () => {
    if (!doctorId || !date) {
      setSlots([]);
      return;
    }
    setSlotsLoading(true);
    setSlotsError(null);
    try {
      const result = await hospitalDoctorApi.slots(doctorId, date);
      setSlots(result ?? []);
    } catch (err) {
      const message = errorMessage(err);
      setSlots([]);
      setSlotsError(message);
      toast.error(message);
    } finally {
      setSlotsLoading(false);
    }
  }, [doctorId, date]);

  useEffect(() => {
    setSelectedSlot(null);
    void loadSlots();
  }, [loadSlots]);

  const validation = useFormValidation(bookingSchema, {
    'book-patient': patient?.id ?? '',
    'book-doctor': doctorId,
    'book-date': date,
    'book-slot': selectedSlot?.start_at ?? '',
    'book-reason': reason,
  }, isOpen);

  const handleSubmit = async () => {
    if (!validation.validate() || !patient || !selectedSlot) return;

    setSubmitting(true);
    try {
      const appointment = await hospitalAppointmentApi.create({
        patient_id: patient.id,
        doctor_id: doctorId,
        department_id: selectedDoctor?.department_id ?? null,
        scheduled_at: selectedSlot.start_at,
        duration_minutes: selectedSlot.slot_minutes,
        appointment_type: appointmentType,
        consultation_mode: selectedSlot.consultation_mode === 'online' ? 'online' : 'opd',
        reason: reason.trim() || null,
      });
      toast.success(`Appointment ${appointment.appointment_no} booked`);
      onBooked(appointment);
    } catch (err) {
      if (isSlotConflict(err)) {
        toast.error('That slot was just taken');
        setSelectedSlot(null);
        await loadSlots();
      } else {
        toast.error(errorMessage(err));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      title="Book Appointment"
      subtitle="Patient, doctor, date, then an open slot"
      icon="fa-solid fa-calendar-plus"
      size="lg"
      onClose={onClose}
      footer={
        <ModalActions>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className={SECONDARY_BUTTON_CLASS}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={submitting}
            className={PRIMARY_BUTTON_CLASS}
          >
            {submitting && (
              <i className="fa-solid fa-circle-notch fa-spin text-[11px]" aria-hidden />
            )}
            <span>Book appointment</span>
          </button>
        </ModalActions>
      }
    >
      <FormErrorsContext.Provider value={validation.errors}>
      <div className="space-y-4">
        <FormField label="Patient" required htmlFor="book-patient">
          <PatientPicker inputId="book-patient" value={patient} onChange={setPatient} />
        </FormField>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormField
            label="Doctor"
            required
            htmlFor="book-doctor"
            hint={
              selectedDoctor
                ? `Consultation fee ${formatMoney(selectedDoctor.consultation_fee)}`
                : undefined
            }
          >
            <DoctorSelect id="book-doctor" value={doctorId} onChange={setDoctorId} />
          </FormField>

          <FormField label="Date" required htmlFor="book-date">
            <input
              id="book-date"
              type="date"
              min={format(new Date(), 'yyyy-MM-dd')}
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className={INPUT_CLASS}
            />
          </FormField>

          <FormField label="Appointment type" htmlFor="book-type">
            <CreatableSelect
              id="book-type"
              size="md"
              value={appointmentType}
              onChange={(value) => setAppointmentType(value as HmsAppointmentType)}
              options={APPOINTMENT_TYPES.map((value) => ({ value, label: appointmentTypeLabel(value) }))}
            />
          </FormField>

          <FormField label="Reason" htmlFor="book-reason">
            <input
              id="book-reason"
              type="text"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Fever, follow-up, review..."
              className={INPUT_CLASS}
            />
          </FormField>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-neutral-700">Available slots</span>
            <button
              type="button"
              onClick={() => void loadSlots()}
              disabled={!doctorId || slotsLoading}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-semibold text-primary transition-colors hover:bg-primary-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <i
                className={`fa-solid fa-rotate-right text-[10px] ${slotsLoading ? 'fa-spin' : ''}`}
                aria-hidden
              />
              <span>Refresh</span>
            </button>
          </div>

          {!doctorId ? (
            <p className="rounded-lg border border-dashed border-neutral-300 px-3 py-4 text-center text-xs text-neutral-500">
              Pick a doctor and a date to see the open slots.
            </p>
          ) : slotsLoading ? (
            <p className="rounded-lg border border-dashed border-neutral-300 px-3 py-4 text-center text-xs text-neutral-500">
              Loading slots...
            </p>
          ) : slotsError ? (
            <EmptyState
              compact
              icon="fa-triangle-exclamation"
              title="Could not load slots"
              description={slotsError}
              actionLabel="Try again"
              onAction={() => void loadSlots()}
            />
          ) : slots.length === 0 ? (
            <EmptyState
              compact
              icon="fa-calendar-xmark"
              title="No slots on this date"
              description="This doctor has no published availability for the date you picked."
            />
          ) : (
            <div className="flex flex-wrap gap-2">
              {slots.map((slot) => {
                const isPast = new Date(slot.start_at).getTime() < Date.now() - 60_000;
                const disabled = slot.is_available === false || isPast;
                const isSelected = selectedSlot?.start_at === slot.start_at;
                return (
                  <button
                    key={slot.start_at}
                    type="button"
                    disabled={disabled}
                    onClick={() => setSelectedSlot(slot)}
                    title={
                      isPast
                        ? 'This time slot has already passed'
                        : slot.is_available === false
                          ? 'Already booked'
                          : undefined
                    }
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${
                      disabled
                        ? 'cursor-not-allowed border-neutral-200 bg-neutral-100 text-neutral-400 line-through'
                        : isSelected
                          ? 'cursor-pointer border-primary bg-primary text-white shadow-2xs'
                          : 'cursor-pointer border-neutral-300 bg-white text-neutral-700 hover:border-primary/50 hover:bg-primary-50'
                    }`}
                  >
                    {formatTime(slot.start_at)}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
      </FormErrorsContext.Provider>
    </Modal>
  );
}

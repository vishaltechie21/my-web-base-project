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
import { useDebounce } from '@shared/hooks/useDebounce';
import {
  hospitalAppointmentApi,
  hospitalDoctorApi,
  hospitalPatientApi,
} from '@shared/api/hospitalApi';
import type {
  HmsAppointment,
  HmsAppointmentType,
  HmsDoctor,
  HmsPatient,
  HmsSlot,
} from '@hospital/types';
import {
  ageGenderLabel,
  doctorLabel,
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

export interface BookAppointmentModalProps {
  isOpen: boolean;
  doctors: HmsDoctor[];
  /** Pre-selected patient, e.g. when booking from a patient record. */
  initialPatient?: HmsPatient | null;
  onClose: () => void;
  onBooked: (appointment: HmsAppointment) => void;
}

export default function BookAppointmentModal({
  isOpen,
  doctors,
  initialPatient = null,
  onClose,
  onBooked,
}: BookAppointmentModalProps) {
  const [patientQuery, setPatientQuery] = useState('');
  const debouncedPatientQuery = useDebounce(patientQuery.trim(), 300);
  const [patientResults, setPatientResults] = useState<HmsPatient[]>([]);
  const [patientLoading, setPatientLoading] = useState(false);
  const [patient, setPatient] = useState<HmsPatient | null>(initialPatient);

  const [doctorId, setDoctorId] = useState('');
  const [date, setDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [slots, setSlots] = useState<HmsSlot[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<HmsSlot | null>(null);

  const [appointmentType, setAppointmentType] = useState<HmsAppointmentType>('consultation');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const selectedDoctor = doctors.find((item) => item.id === doctorId) ?? null;

  // Patient lookup is server-side: the register is far too large to filter here.
  useEffect(() => {
    if (patient || debouncedPatientQuery.length < 2) {
      setPatientResults([]);
      return;
    }
    let cancelled = false;
    const run = async () => {
      setPatientLoading(true);
      try {
        const result = await hospitalPatientApi.list({
          page: 1,
          limit: 8,
          search: debouncedPatientQuery,
        });
        if (!cancelled) setPatientResults(result.data ?? []);
      } catch (err) {
        if (!cancelled) {
          setPatientResults([]);
          toast.error(errorMessage(err));
        }
      } finally {
        if (!cancelled) setPatientLoading(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [debouncedPatientQuery, patient]);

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

  const handleSubmit = async () => {
    if (!patient) {
      toast.error('Pick a patient first');
      return;
    }
    if (!doctorId) {
      toast.error('Pick a doctor first');
      return;
    }
    if (!selectedSlot) {
      toast.error('Pick a slot first');
      return;
    }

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
            disabled={submitting || !patient || !doctorId || !selectedSlot}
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
      <div className="space-y-4">
        <FormField label="Patient" required htmlFor="book-patient">
          {patient ? (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-primary/40 bg-primary-50/60 px-3 py-2">
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-neutral-900">{patient.full_name}</p>
                <p className="truncate text-[11px] text-neutral-600">
                  <span className="font-mono">{patient.uhid}</span>
                  {' · '}
                  {ageGenderLabel(patient)}
                  {' · '}
                  {patient.mobile}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPatient(null);
                  setPatientQuery('');
                }}
                className="shrink-0 cursor-pointer rounded-lg px-2 py-1 text-[11px] font-semibold text-neutral-600 transition-colors hover:bg-white"
              >
                Change
              </button>
            </div>
          ) : (
            <>
              <input
                id="book-patient"
                type="search"
                value={patientQuery}
                onChange={(event) => setPatientQuery(event.target.value)}
                placeholder="Search by name, UHID or mobile..."
                className={INPUT_CLASS}
                autoComplete="off"
              />
              {debouncedPatientQuery.length >= 2 && (
                <div className="mt-1.5 max-h-48 overflow-y-auto rounded-lg border border-neutral-200">
                  {patientLoading ? (
                    <p className="px-3 py-3 text-xs text-neutral-500">Searching...</p>
                  ) : patientResults.length === 0 ? (
                    <p className="px-3 py-3 text-xs text-neutral-500">
                      No patient matches that search.
                    </p>
                  ) : (
                    <ul className="divide-y divide-neutral-100">
                      {patientResults.map((result) => (
                        <li key={result.id}>
                          <button
                            type="button"
                            onClick={() => setPatient(result)}
                            className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left transition-colors hover:bg-primary-50/60"
                          >
                            <span className="min-w-0">
                              <span className="block truncate text-xs font-semibold text-neutral-900">
                                {result.full_name}
                              </span>
                              <span className="block truncate text-[11px] text-neutral-500">
                                <span className="font-mono">{result.uhid}</span>
                                {' · '}
                                {result.mobile}
                              </span>
                            </span>
                            <i
                              className="fa-solid fa-chevron-right text-[10px] text-neutral-400"
                              aria-hidden
                            />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </>
          )}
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
            <select
              id="book-doctor"
              value={doctorId}
              onChange={(event) => setDoctorId(event.target.value)}
              className={INPUT_CLASS}
            >
              <option value="">Select a doctor</option>
              {doctors.map((doctor) => (
                <option key={doctor.id} value={doctor.id}>
                  {doctorLabel(doctor)}
                </option>
              ))}
            </select>
          </FormField>

          <FormField label="Date" required htmlFor="book-date">
            <input
              id="book-date"
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className={INPUT_CLASS}
            />
          </FormField>

          <FormField label="Appointment type" htmlFor="book-type">
            <select
              id="book-type"
              value={appointmentType}
              onChange={(event) =>
                setAppointmentType(event.target.value as HmsAppointmentType)
              }
              className={INPUT_CLASS}
            >
              {APPOINTMENT_TYPES.map((type) => (
                <option key={type} value={type}>
                  {appointmentTypeLabel(type)}
                </option>
              ))}
            </select>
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
                const disabled = slot.is_available === false;
                const isSelected = selectedSlot?.start_at === slot.start_at;
                return (
                  <button
                    key={slot.start_at}
                    type="button"
                    disabled={disabled}
                    onClick={() => setSelectedSlot(slot)}
                    title={disabled ? 'Already booked' : undefined}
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
    </Modal>
  );
}

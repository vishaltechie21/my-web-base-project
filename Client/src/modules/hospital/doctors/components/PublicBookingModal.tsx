import { useState } from 'react';
import { Alert } from '@shared/components/ui/Alert';
import { Button } from '@shared/components/ui/Button';
import { FormField } from '@shared/components/ui/FormField';
import { Input, Textarea } from '@shared/components/ui/Input';
import { Modal, ModalActions } from '@shared/components/ui/Modal';
import {
  PublicBookingError,
  publicHospitalDoctorApi,
  type PublicBooking,
  type PublicDoctorSlot,
} from '@shared/api/publicHospitalDoctorApi';

interface PublicBookingModalProps {
  doctorId: string;
  doctorName: string;
  hospitalName: string;
  feeLabel: string;
  /** e.g. "28 Dec at 10:30 AM". */
  whenLabel: string;
  /** The chosen time; null keeps the form closed. */
  slot: PublicDoctorSlot | null;
  onClose: () => void;
  onBooked: () => void;
  /** The time went while the form was open; the list needs reloading. */
  onSlotTaken: (message: string) => void;
}

const GENDERS = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'other', label: 'Other' },
];
const MODES = [
  { value: 'opd' as const, label: 'Visit clinic' },
  { value: 'online' as const, label: 'Online video' },
];

function Choices<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Array<{ value: T; label: string }>;
  value: string;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex gap-2">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={`min-h-10 flex-1 cursor-pointer rounded-lg border px-2 text-xs font-semibold transition ${
            value === option.value
              ? 'border-primary bg-primary text-white'
              : 'border-neutral-300 bg-white text-neutral-700 hover:border-primary'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** The patient's details for one chosen time, then the confirmation. */
export function PublicBookingModal({
  doctorId,
  doctorName,
  hospitalName,
  feeLabel,
  whenLabel,
  slot,
  onClose,
  onBooked,
  onSlotTaken,
}: PublicBookingModalProps) {
  const [values, setValues] = useState({
    full_name: '',
    mobile: '',
    age_years: '',
    gender: '',
    reason: '',
  });
  const [mode, setMode] = useState<'opd' | 'online'>('opd');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [booking, setBooking] = useState<PublicBooking | null>(null);

  const setField = (field: keyof typeof values, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: '' }));
  };

  const close = () => {
    setBooking(null);
    setFormError(null);
    onClose();
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!slot || saving) return;

    const found: Record<string, string> = {};
    if (values.full_name.trim().length < 2) found.full_name = 'Enter the patient name';
    if (!/^[6-9]\d{9}$/.test(values.mobile)) found.mobile = 'Enter a 10-digit mobile number';
    if (!values.age_years || Number(values.age_years) > 130) found.age_years = 'Enter the age';
    if (!values.gender) found.gender = 'Choose one';
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length > 0) return;

    setSaving(true);
    try {
      const saved = await publicHospitalDoctorApi.book(doctorId, {
        ...values,
        start_at: slot.start_at,
        consultation_mode: mode,
      });
      setBooking(saved);
      setValues((current) => ({ ...current, reason: '' }));
      onBooked();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not book the appointment';
      if (err instanceof PublicBookingError && err.slotTaken) onSlotTaken(message);
      else setFormError(message);
    } finally {
      setSaving(false);
    }
  };

  if (booking) {
    return (
      <Modal
        isOpen={Boolean(slot)}
        onClose={close}
        title="Appointment booked"
        icon="fa-solid fa-circle-check"
        size="sm"
        footer={
          <ModalActions>
            <Button onClick={close}>Done</Button>
          </ModalActions>
        }
      >
        <dl className="divide-y divide-neutral-100 text-sm">
          {[
            ['Appointment no.', booking.appointment_no],
            ['Doctor', doctorName],
            ['When', whenLabel],
            ['Visit', booking.consultation_mode === 'online' ? 'Online video' : hospitalName],
            ['Fee', feeLabel],
          ].map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 py-2">
              <dt className="shrink-0 text-neutral-500">{label}</dt>
              <dd className="text-right font-semibold text-neutral-900">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-neutral-500">
          Take a screenshot of this page. To change or cancel, call {hospitalName}.
        </p>
      </Modal>
    );
  }

  return (
    <Modal
      isOpen={Boolean(slot)}
      onClose={close}
      title="Patient details"
      subtitle={`${doctorName} · ${whenLabel}`}
      size="sm"
      disableDismiss={saving}
      closeOnBackdrop={false}
      footer={
        <ModalActions>
          <Button type="submit" form="public-booking" loading={saving}>
            Confirm appointment
          </Button>
        </ModalActions>
      }
    >
      <form id="public-booking" onSubmit={submit} noValidate className="space-y-3">
        {formError && <Alert tone="error">{formError}</Alert>}

        <FormField label="Patient name" htmlFor="pb-name" required error={errors.full_name}>
          <Input
            id="pb-name"
            autoComplete="name"
            maxLength={120}
            value={values.full_name}
            onChange={(event) => setField('full_name', event.target.value)}
          />
        </FormField>

        <div className="grid grid-cols-[1fr_6rem] gap-3">
          <FormField label="Mobile number" htmlFor="pb-mobile" required error={errors.mobile}>
            <Input
              id="pb-mobile"
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              prefix="+91"
              value={values.mobile}
              onChange={(event) => {
                // Autofill and paste often bring the country code or a leading 0.
                const digits = event.target.value.replace(/\D/g, '');
                setField('mobile', (digits.length > 10 ? digits.replace(/^(91|0)/, '') : digits).slice(0, 10));
              }}
            />
          </FormField>
          <FormField label="Age" htmlFor="pb-age" required error={errors.age_years}>
            <Input
              id="pb-age"
              inputMode="numeric"
              value={values.age_years}
              onChange={(event) => setField('age_years', event.target.value.replace(/\D/g, '').slice(0, 3))}
            />
          </FormField>
        </div>

        <FormField label="Gender" required error={errors.gender}>
          <Choices
            label="Gender"
            options={GENDERS}
            value={values.gender}
            onChange={(value) => setField('gender', value)}
          />
        </FormField>

        {slot?.consultation_mode === 'both' && (
          <FormField label="Visit type">
            <Choices label="Visit type" options={MODES} value={mode} onChange={setMode} />
          </FormField>
        )}

        <FormField label="Reason for visit" htmlFor="pb-reason">
          <Textarea
            id="pb-reason"
            rows={2}
            maxLength={300}
            placeholder="Optional"
            value={values.reason}
            onChange={(event) => setField('reason', event.target.value)}
          />
        </FormField>
      </form>
    </Modal>
  );
}

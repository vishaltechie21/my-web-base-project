import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { toast } from 'react-toastify';
import {
  hospitalAppointmentApi,
  hospitalPrescriptionApi,
} from '@shared/api/hospitalApi';
import type {
  HmsAppointment,
  HmsDoctor,
  HmsPrescription,
  HmsPrescriptionStatus,
} from '@hospital/types';
import FormField from '@shared/components/ui/FormField';
import PatientPicker from '@hospital/shared/components/PatientPicker';
import MedicationRowsEditor from './MedicationRowsEditor';
import {
  emptyMedicationRow,
  medicationRowFromItem,
  medicationRowsToItems,
  type MedicationRow,
  type PrescriptionItemInput,
} from './medicationRows';
import { formatDate, todayInputValue } from './prescriptionFormat';
import { doctorIdentity } from '@hospital/doctors/components/doctorFormat';

interface PrescriptionFormModalProps {
  isOpen: boolean;
  /** Null writes a new prescription; otherwise this one is replaced wholesale. */
  prescription: HmsPrescription | null;
  doctors: HmsDoctor[];
  onClose: () => void;
  onSaved: (prescription: HmsPrescription) => void;
}

interface HeaderFormState {
  patient_id: string;
  doctor_id: string;
  appointment_id: string;
  prescribed_on: string;
  diagnosis: string;
  condition_name: string;
  symptoms: string;
  advice: string;
  instructions: string;
  follow_up_days: string;
  status: HmsPrescriptionStatus;
}

/**
 * What the write endpoints accept. It differs from `HmsPrescription` in one
 * place that matters: `items` are *inputs*, with no id, line_no or timestamps.
 */
interface PrescriptionWritePayload {
  patient_id: string;
  doctor_id: string | null;
  appointment_id: string | null;
  prescribed_on: string;
  diagnosis: string | null;
  condition_name: string | null;
  symptoms: string | null;
  advice: string | null;
  instructions: string | null;
  follow_up_days: number | null;
  status: HmsPrescriptionStatus;
  items: PrescriptionItemInput[];
}

const INPUT_CLASS =
  'w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary';

function emptyHeader(): HeaderFormState {
  return {
    patient_id: '',
    doctor_id: '',
    appointment_id: '',
    prescribed_on: todayInputValue(),
    diagnosis: '',
    condition_name: '',
    symptoms: '',
    advice: '',
    instructions: '',
    follow_up_days: '',
    status: 'active',
  };
}

function headerFromPrescription(prescription: HmsPrescription): HeaderFormState {
  return {
    patient_id: prescription.patient_id,
    doctor_id: prescription.doctor_id ?? '',
    appointment_id: prescription.appointment_id ?? '',
    prescribed_on: prescription.prescribed_on.slice(0, 10),
    diagnosis: prescription.diagnosis ?? '',
    condition_name: prescription.condition_name ?? '',
    symptoms: prescription.symptoms ?? '',
    advice: prescription.advice ?? '',
    instructions: prescription.instructions ?? '',
    follow_up_days:
      prescription.follow_up_days === null ? '' : String(prescription.follow_up_days),
    status: prescription.status,
  };
}

export default function PrescriptionFormModal({
  isOpen,
  prescription,
  doctors,
  onClose,
  onSaved,
}: PrescriptionFormModalProps) {
  const [header, setHeader] = useState<HeaderFormState>(emptyHeader);
  const [rows, setRows] = useState<MedicationRow[]>([emptyMedicationRow()]);
  const [patientLabel, setPatientLabel] = useState<string | null>(null);
  const [appointments, setAppointments] = useState<HmsAppointment[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    if (prescription) {
      setHeader(headerFromPrescription(prescription));
      setPatientLabel(prescription.patient_name ?? 'Selected patient');
      const items = prescription.items ?? [];
      setRows(items.length > 0 ? items.map(medicationRowFromItem) : [emptyMedicationRow()]);
    } else {
      setHeader(emptyHeader());
      setPatientLabel(null);
      setRows([emptyMedicationRow()]);
    }
  }, [isOpen, prescription]);

  const loadAppointments = useCallback(async (patientId: string) => {
    if (!patientId) {
      setAppointments([]);
      return;
    }
    try {
      const result = await hospitalAppointmentApi.list({ patientId, limit: 20 });
      setAppointments(result.data);
    } catch (err) {
      setAppointments([]);
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    void loadAppointments(header.patient_id);
  }, [isOpen, header.patient_id, loadAppointments]);

  if (!isOpen) return null;

  const patch = (changes: Partial<HeaderFormState>) => setHeader({ ...header, ...changes });

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!header.patient_id) {
      toast.error('Select a patient');
      return;
    }

    let followUpDays: number | null = null;
    if (header.follow_up_days.trim() !== '') {
      const parsed = Number(header.follow_up_days.trim());
      // The database refuses a follow-up of zero days, so blank means "none".
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 3650) {
        toast.error('Follow-up must be a whole number of days between 1 and 3650');
        return;
      }
      followUpDays = parsed;
    }

    const itemsResult = medicationRowsToItems(rows);
    if (!itemsResult.ok) {
      toast.error(itemsResult.error);
      return;
    }

    const payload: PrescriptionWritePayload = {
      patient_id: header.patient_id,
      doctor_id: header.doctor_id || null,
      appointment_id: header.appointment_id || null,
      prescribed_on: header.prescribed_on,
      diagnosis: header.diagnosis.trim() || null,
      condition_name: header.condition_name.trim() || null,
      symptoms: header.symptoms.trim() || null,
      advice: header.advice.trim() || null,
      instructions: header.instructions.trim() || null,
      follow_up_days: followUpDays,
      status: header.status,
      items: itemsResult.items,
    };

    setSaving(true);
    try {
      // `Partial<HmsPrescription>` types `items` as stored rows; these are
      // inputs, so the payload is handed over as the API's own write shape.
      const body = payload as unknown as Partial<HmsPrescription>;
      const saved = prescription
        ? await hospitalPrescriptionApi.update(prescription.id, body)
        : await hospitalPrescriptionApi.create(body);
      toast.success(prescription ? 'Prescription updated' : 'Prescription created');
      onSaved(saved);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[9000] bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="prescription-modal-title"
    >
      <div className="bg-white w-full sm:max-w-4xl rounded-t-2xl sm:rounded-2xl shadow-2xl border border-neutral-200 max-h-[94vh] flex flex-col overflow-hidden">
        <div className="flex items-start justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-neutral-200">
          <div className="min-w-0">
            <h2 id="prescription-modal-title" className="text-base font-bold text-neutral-900">
              {prescription ? `Edit ${prescription.prescription_no}` : 'New prescription'}
            </h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              {prescription
                ? 'Saving replaces the whole medication list with what is shown below.'
                : 'Record the consultation and the medications prescribed.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="text-neutral-400 hover:text-neutral-700 cursor-pointer p-1 rounded-lg shrink-0"
          >
            <i className="fa-solid fa-xmark text-lg" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-5">
          <section className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wide text-neutral-500">
              Consultation
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField label="Patient" required className="sm:col-span-2">
                <PatientPicker
                  value={header.patient_id}
                  initialLabel={patientLabel}
                  disabled={saving || Boolean(prescription)}
                  onChange={(patient) => {
                    setPatientLabel(patient ? `${patient.full_name} · ${patient.uhid}` : null);
                    setHeader({ ...header, patient_id: patient?.id ?? '', appointment_id: '' });
                  }}
                />
              </FormField>

              <FormField label="Doctor" htmlFor="prescription-doctor">
                <select
                  id="prescription-doctor"
                  value={header.doctor_id}
                  disabled={saving}
                  onChange={(e) => patch({ doctor_id: e.target.value })}
                  className={INPUT_CLASS}
                >
                  <option value="">Not recorded</option>
                  {doctors.map((doctor) => (
                    <option key={doctor.id} value={doctor.id}>
                      {doctorIdentity(doctor).name}
                      {doctor.specialization ? ` — ${doctor.specialization}` : ''}
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField
                label="Appointment"
                htmlFor="prescription-appointment"
                hint={
                  header.patient_id
                    ? 'Recent appointments for this patient'
                    : 'Pick a patient first'
                }
              >
                <select
                  id="prescription-appointment"
                  value={header.appointment_id}
                  disabled={saving || appointments.length === 0}
                  onChange={(e) => patch({ appointment_id: e.target.value })}
                  className={INPUT_CLASS}
                >
                  <option value="">Not linked</option>
                  {appointments.map((appointment) => (
                    <option key={appointment.id} value={appointment.id}>
                      {appointment.appointment_no} · {formatDate(appointment.scheduled_at)}
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField label="Prescribed on" htmlFor="prescription-date">
                <input
                  id="prescription-date"
                  type="date"
                  value={header.prescribed_on}
                  disabled={saving}
                  onChange={(e) => patch({ prescribed_on: e.target.value })}
                  className={INPUT_CLASS}
                />
              </FormField>

              <FormField label="Status" htmlFor="prescription-status">
                <select
                  id="prescription-status"
                  value={header.status}
                  disabled={saving}
                  onChange={(e) => patch({ status: e.target.value as HmsPrescriptionStatus })}
                  className={INPUT_CLASS}
                >
                  <option value="draft">Draft</option>
                  <option value="active">Active</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </FormField>

              <FormField label="Diagnosis" htmlFor="prescription-diagnosis">
                <input
                  id="prescription-diagnosis"
                  type="text"
                  value={header.diagnosis}
                  disabled={saving}
                  onChange={(e) => patch({ diagnosis: e.target.value })}
                  placeholder="e.g. Acute bronchitis"
                  className={INPUT_CLASS}
                />
              </FormField>

              <FormField label="Condition" htmlFor="prescription-condition">
                <input
                  id="prescription-condition"
                  type="text"
                  value={header.condition_name}
                  disabled={saving}
                  onChange={(e) => patch({ condition_name: e.target.value })}
                  placeholder="Longer-running condition, if any"
                  className={INPUT_CLASS}
                />
              </FormField>

              <FormField
                label="Follow-up in (days)"
                htmlFor="prescription-follow-up"
                hint="Leave blank when no follow-up is needed"
              >
                <input
                  id="prescription-follow-up"
                  type="number"
                  min={1}
                  max={3650}
                  value={header.follow_up_days}
                  disabled={saving}
                  onChange={(e) => patch({ follow_up_days: e.target.value })}
                  className={INPUT_CLASS}
                />
              </FormField>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <FormField label="Symptoms" htmlFor="prescription-symptoms">
                <textarea
                  id="prescription-symptoms"
                  rows={3}
                  value={header.symptoms}
                  disabled={saving}
                  onChange={(e) => patch({ symptoms: e.target.value })}
                  className={INPUT_CLASS}
                />
              </FormField>
              <FormField label="Advice" htmlFor="prescription-advice">
                <textarea
                  id="prescription-advice"
                  rows={3}
                  value={header.advice}
                  disabled={saving}
                  onChange={(e) => patch({ advice: e.target.value })}
                  placeholder="Diet, rest, tests to run"
                  className={INPUT_CLASS}
                />
              </FormField>
              <FormField label="General instructions" htmlFor="prescription-instructions">
                <textarea
                  id="prescription-instructions"
                  rows={3}
                  value={header.instructions}
                  disabled={saving}
                  onChange={(e) => patch({ instructions: e.target.value })}
                  className={INPUT_CLASS}
                />
              </FormField>
            </div>
          </section>

          <section>
            <MedicationRowsEditor rows={rows} onChange={setRows} disabled={saving} />
          </section>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-3.5 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-100 rounded-lg cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary hover:bg-primary-dark text-white text-xs font-semibold shadow-2xs cursor-pointer disabled:opacity-50"
            >
              {saving && <i className="fa-solid fa-circle-notch fa-spin" aria-hidden="true" />}
              <span>{prescription ? 'Save prescription' : 'Create prescription'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

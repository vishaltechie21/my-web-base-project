import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { toast } from 'react-toastify';
import { Modal } from '@shared/components/ui/Modal';
import { FormActions } from '@shared/components/ui/FormActions';
import {
  hospitalAppointmentApi,
  hospitalPatientApi,
  hospitalPharmacyApi,
  hospitalPrescriptionApi,
} from '@shared/api/hospitalApi';
import type {
  HmsAppointment,
  HmsDoctor,
  HmsInventoryItem,
  HmsPatient,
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
import { CreatableSelect } from '@shared/components/ui/CreatableSelect';
import DoctorSelect from '@hospital/shared/components/selects/DoctorSelect';
import { Form } from '@shared/components/ui/FormLayout';
import { useFormValidation } from '@shared/validation/useFormValidation';
import { prescriptionSchema } from '@hospital/shared/validation/schemas';

interface PrescriptionFormModalProps {
  isOpen: boolean;
  /** Null writes a new prescription; otherwise this one is replaced wholesale. */
  prescription: HmsPrescription | null;
  doctors: HmsDoctor[];
  /** Starts a new prescription from this visit: its patient, doctor and link. */
  appointment?: HmsAppointment | null;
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
  appointment = null,
  onClose,
  onSaved,
}: PrescriptionFormModalProps) {
  const [header, setHeader] = useState<HeaderFormState>(emptyHeader);
  const [rows, setRows] = useState<MedicationRow[]>([emptyMedicationRow()]);
  const [patientLabel, setPatientLabel] = useState<string | null>(null);
  const [selectedPatient, setSelectedPatient] = useState<HmsPatient | null>(null);
  const [inventoryItems, setInventoryItems] = useState<HmsInventoryItem[]>([]);
  const [appointments, setAppointments] = useState<HmsAppointment[]>([]);
  const [saving, setSaving] = useState(false);

  // Load pharmacy inventory items once when modal opens so prescriber sees stock & links item IDs
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    hospitalPharmacyApi
      .listItems({ limit: 500, sortBy: 'name', sortOrder: 'asc' })
      .then((res) => {
        if (!cancelled) setInventoryItems(res?.data ?? []);
      })
      .catch(() => {
        if (!cancelled) setInventoryItems([]);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  // Load full patient profile for allergy, chronic condition & current medications safety banner
  useEffect(() => {
    if (!isOpen || !header.patient_id) {
      setSelectedPatient(null);
      return;
    }
    let cancelled = false;
    hospitalPatientApi
      .getById(header.patient_id)
      .then((p) => {
        if (!cancelled) setSelectedPatient(p);
      })
      .catch(() => {
        if (!cancelled) setSelectedPatient(null);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, header.patient_id]);

  useEffect(() => {
    if (!isOpen) return;

    if (prescription) {
      setHeader(headerFromPrescription(prescription));
      setPatientLabel(prescription.patient_name ?? 'Selected patient');
      const items = prescription.items ?? [];
      setRows(items.length > 0 ? items.map(medicationRowFromItem) : [emptyMedicationRow()]);
    } else {
      setHeader({
        ...emptyHeader(),
        patient_id: appointment?.patient_id ?? '',
        doctor_id: appointment?.doctor_id ?? '',
        appointment_id: appointment?.id ?? '',
      });
      setPatientLabel(appointment?.patient_name ?? null);
      setRows([emptyMedicationRow()]);
    }
  }, [isOpen, prescription, appointment]);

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

  const validation = useFormValidation(prescriptionSchema, {
    'prescription-patient': header.patient_id,
    'prescription-date': header.prescribed_on,
    'prescription-follow-up': header.follow_up_days,
  }, isOpen);

  if (!isOpen) return null;

  const patch = (changes: Partial<HeaderFormState>) => setHeader({ ...header, ...changes });

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!validation.validate()) return;

    // Blank means none.
    const followUpDays = header.follow_up_days.trim() ? Number(header.follow_up_days) : null;

    const itemsResult = medicationRowsToItems(rows, header.status !== 'draft');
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
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={prescription ? `Edit ${prescription.prescription_no}` : 'New prescription'}
      subtitle={prescription
          ? 'Saving replaces the whole medication list with what is shown below.'
          : 'Record the consultation and the medications prescribed.'}
      icon="fa-solid fa-file-prescription"
      size="xl"
      disableDismiss={saving}
      footer={
        <FormActions
          formId="prescription-form"
          submitLabel={prescription ? 'Save prescription' : 'Create prescription'}
          onCancel={onClose}
          saving={saving}
        />
      }
    >
      <Form unstyled errors={validation.errors} id="prescription-form" onSubmit={handleSubmit} className="space-y-4">
          {selectedPatient &&
            (selectedPatient.allergies ||
              selectedPatient.chronic_conditions ||
              selectedPatient.current_medications) && (
              <div
                role="alert"
                className="rounded-xl border-2 border-rose-300 bg-rose-50 p-3.5 text-xs text-rose-900 space-y-1.5"
              >
                <p className="font-bold uppercase tracking-wide text-rose-700 flex items-center gap-1.5">
                  <i className="fa-solid fa-triangle-exclamation" aria-hidden />
                  Patient Clinical Alerts
                </p>
                {selectedPatient.allergies && (
                  <p>
                    <strong>Allergies:</strong> {selectedPatient.allergies}
                  </p>
                )}
                {selectedPatient.chronic_conditions && (
                  <p>
                    <strong>Chronic conditions:</strong> {selectedPatient.chronic_conditions}
                  </p>
                )}
                {selectedPatient.current_medications && (
                  <p>
                    <strong>Current medications:</strong> {selectedPatient.current_medications}
                  </p>
                )}
              </div>
            )}
          <section className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wide text-neutral-500">
              Consultation
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField label="Patient" required htmlFor="prescription-patient" className="sm:col-span-2">
                <PatientPicker
                  inputId="prescription-patient"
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
                <DoctorSelect
                  id="prescription-doctor"
                  value={header.doctor_id}
                  disabled={saving}
                  onChange={(value) => patch({ doctor_id: value })}
                  restrictTo={doctors.map((doctor) => doctor.id)}
                  emptyLabel="Not recorded"
                />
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
                <CreatableSelect
                  id="prescription-appointment"
                  size="md"
                  value={header.appointment_id}
                  onChange={(value) => patch({ appointment_id: value })}
                  emptyLabel="Not linked"
                  disabled={saving || appointments.length === 0}
                  options={appointments.map((appointment) => ({
                    value: appointment.id,
                    label: `${appointment.appointment_no} · ${formatDate(appointment.scheduled_at)}`,
                  }))}
                />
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
                <CreatableSelect
                  id="prescription-status"
                  size="md"
                  value={header.status}
                  onChange={(value) => patch({ status: value as HmsPrescriptionStatus })}
                  disabled={saving}
                  options={[
                    { value: 'draft', label: 'Draft' },
                    { value: 'active', label: 'Active' },
                    { value: 'completed', label: 'Completed' },
                    { value: 'cancelled', label: 'Cancelled' },
                  ]}
                />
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
            <MedicationRowsEditor
              rows={rows}
              onChange={setRows}
              disabled={saving}
              inventoryItems={inventoryItems}
              patientAllergies={selectedPatient?.allergies ?? null}
            />
          </section>
      </Form>
    </Modal>
  );
}

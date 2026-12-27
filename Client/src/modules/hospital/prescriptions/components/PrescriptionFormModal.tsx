import { useCallback, useEffect, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { Modal } from '@shared/components/ui/Modal';
import {
  hospitalAppointmentApi,
  hospitalPatientApi,
  hospitalPharmacyApi,
  hospitalPrescriptionApi,
} from '@shared/api/hospitalApi';
import type {
  HmsAppointment,
  HmsDoctor,
  HmsPrescribableMedicine,
  HmsPatient,
  HmsPrescription,
  HmsPrescriptionStatus,
} from '@hospital/types';
import PatientPicker from '@hospital/shared/components/PatientPicker';
import LabTestPicker from '@hospital/lab/components/LabTestPicker';
import { usePermissions } from '@core/auth/permissions-context';
import MedicationRowsEditor from './MedicationRowsEditor';
import {
  FOLLOW_UP_PRESETS,
  computeFollowUpDateLabel,
  emptyMedicationRow,
  medicationRowFromItem,
  medicationRowsToItems,
  type MedicationRow,
  type PrescriptionItemInput,
} from './medicationRows';
import { formatDate, todayInputValue } from './prescriptionFormat';
import { CreatableSelect } from '@shared/components/ui/CreatableSelect';
import { useDefaultOwnDoctor } from '@hospital/shared/hooks/useDefaultOwnDoctor';
import DoctorSelect from '@hospital/shared/components/selects/DoctorSelect';
import { SuggestInput } from '@shared/components/ui/SuggestInput';
import { CLINICAL_TERMS_KEY, useClinicalTerms } from '@hospital/shared/hooks/useClinicalTerms';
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
  lab_test_ids?: string[];
}

const INPUT_CLASS =
  'w-full h-9 px-2.5 text-xs border border-neutral-300 rounded-lg bg-white text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary disabled:bg-neutral-50 disabled:text-neutral-500';

const TEXTAREA_CLASS =
  'w-full px-2.5 py-2 text-xs border border-neutral-300 rounded-lg bg-white text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary disabled:bg-neutral-50 disabled:text-neutral-500 resize-y';

/** Always renders top-aligned labels so inline & dialog surfaces never clip or squeeze textareas. */
function RxField({
  label,
  htmlFor,
  required,
  error,
  className = '',
  children,
}: {
  label: string;
  htmlFor?: string;
  required?: boolean;
  error?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`flex flex-col gap-1 min-w-0 ${className}`}>
      <label
        htmlFor={htmlFor}
        className="text-[11px] font-semibold text-neutral-700 leading-none"
      >
        {label}
        {required && <span className="ml-0.5 text-error">*</span>}
      </label>
      {children}
      {error && <span className="text-[10px] font-medium text-error">{error}</span>}
    </div>
  );
}

/** Picking a suggestion leaves ", " ready for the next one. */
const withoutLastComma = (value: string) => value.trim().replace(/[\s,]+$/, '');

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
  /** Tests still to be ordered. Ordered ones are on their lab order. */
  const [labTestIds, setLabTestIds] = useState<string[]>([]);
  const canSeeLab = usePermissions().hasPermission('access_hospital_lab');
  const [patientLabel, setPatientLabel] = useState<string | null>(null);
  const [selectedPatient, setSelectedPatient] = useState<HmsPatient | null>(null);
  const [inventoryItems, setInventoryItems] = useState<HmsPrescribableMedicine[]>([]);
  const [appointments, setAppointments] = useState<HmsAppointment[]>([]);
  const [saving, setSaving] = useState(false);
  const queryClient = useQueryClient();
  const terms = useClinicalTerms(isOpen);

  // Load pharmacy inventory items once when modal opens
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    hospitalPharmacyApi
      .listMedicines()
      .then((medicines) => {
        if (!cancelled) setInventoryItems(medicines ?? []);
      })
      .catch(() => {
        if (!cancelled) setInventoryItems([]);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  // Load full patient profile for clinical banner & allergy warnings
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
    setLabTestIds(prescription?.lab_test_ids ?? []);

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

  useDefaultOwnDoctor(isOpen && !prescription && !appointment, (doctorId) =>
    setHeader((current) => (current.doctor_id ? current : { ...current, doctor_id: doctorId })),
  );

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

  const validation = useFormValidation(
    prescriptionSchema,
    {
      'prescription-patient': header.patient_id,
      'prescription-date': header.prescribed_on,
      'prescription-follow-up': header.follow_up_days,
    },
    isOpen,
  );

  if (!isOpen) return null;

  const patch = (changes: Partial<HeaderFormState>) => setHeader((prev) => ({ ...prev, ...changes }));

  const savePrescription = async (statusOverride?: HmsPrescriptionStatus) => {
    if (!validation.validate()) return;

    const effectiveStatus = statusOverride ?? header.status;
    const followUpDays = header.follow_up_days.trim() ? Number(header.follow_up_days) : null;

    const itemsResult = medicationRowsToItems(rows, effectiveStatus !== 'draft');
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
      condition_name: withoutLastComma(header.condition_name) || null,
      symptoms: withoutLastComma(header.symptoms) || null,
      advice: header.advice.trim() || null,
      instructions: header.instructions.trim() || null,
      follow_up_days: followUpDays,
      status: effectiveStatus,
      items: itemsResult.items,
      ...(canSeeLab && { lab_test_ids: labTestIds }),
    };

    setSaving(true);
    try {
      const body = payload as unknown as Partial<HmsPrescription>;
      const saved = prescription
        ? await hospitalPrescriptionApi.update(prescription.id, body)
        : await hospitalPrescriptionApi.create(body);
      toast.success(
        prescription
          ? 'Prescription updated'
          : effectiveStatus === 'draft'
            ? 'Draft saved'
            : 'Prescription created',
      );
      if (saved.lab_order_error) toast.warning(`Lab tests are not ordered yet: ${saved.lab_order_error}`);
      void queryClient.invalidateQueries({ queryKey: [...CLINICAL_TERMS_KEY, 'used'] });
      onSaved(saved);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await savePrescription();
  };

  const followUpDateLabel = computeFollowUpDateLabel(header.prescribed_on, header.follow_up_days);
  const hasClinicalAlerts = Boolean(
    selectedPatient &&
      (selectedPatient.allergies ||
        selectedPatient.chronic_conditions ||
        selectedPatient.current_medications),
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={prescription ? `Edit ${prescription.prescription_no}` : 'New prescription'}
      subtitle={
        prescription
          ? 'Saving replaces the whole medication list shown below.'
          : 'OPD e-prescription pad — compact consultation & Rx entry.'
      }
      icon="fa-solid fa-file-prescription"
      size="full"
      className="sm:max-w-6xl"
      disableDismiss={saving}
      footer={
        <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => setRows((prev) => [...prev, emptyMedicationRow()])}
            className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 transition-colors cursor-pointer disabled:opacity-50"
          >
            <i className="fa-solid fa-plus text-[10px]" aria-hidden />
            <span>Add medicine</span>
          </button>

          <div className="flex flex-wrap items-center gap-2 ml-auto">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="inline-flex h-9 items-center rounded-lg border border-neutral-200 bg-white px-3 text-xs font-semibold text-neutral-600 hover:bg-neutral-100 transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void savePrescription('draft')}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-300 bg-neutral-100 px-3 text-xs font-semibold text-neutral-800 hover:bg-neutral-200 transition-colors cursor-pointer disabled:opacity-50"
            >
              <i className="fa-regular fa-floppy-disk text-[11px]" aria-hidden />
              <span>Save Draft</span>
            </button>
            <button
              type="submit"
              form="prescription-form"
              disabled={saving}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-white hover:bg-primary-dark shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
            >
              {saving ? (
                <>
                  <i className="fa-solid fa-circle-notch fa-spin text-[11px]" aria-hidden />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <i className="fa-solid fa-check text-[11px]" aria-hidden />
                  <span>{prescription ? 'Save Prescription' : 'Create Prescription'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      }
    >
      <Form
        unstyled
        errors={validation.errors}
        id="prescription-form"
        onSubmit={handleSubmit}
        className="space-y-3.5"
      >
        {/* ── 1. Patient Picker + Slim Summary / Allergy Strip ── */}
        <div className="space-y-2">
          <RxField
            label="Patient"
            htmlFor="prescription-patient"
            required
            error={validation.errors['prescription-patient']}
          >
            <PatientPicker
              inputId="prescription-patient"
              value={header.patient_id}
              initialLabel={patientLabel}
              disabled={saving || Boolean(prescription)}
              onChange={(patient) => {
                setPatientLabel(patient ? `${patient.full_name} · ${patient.uhid}` : null);
                setHeader((prev) => ({
                  ...prev,
                  patient_id: patient?.id ?? '',
                  appointment_id: '',
                }));
              }}
            />
          </RxField>

          {selectedPatient && (
            <div
              role={hasClinicalAlerts ? 'alert' : undefined}
              className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border px-3 py-2 text-xs ${
                hasClinicalAlerts
                  ? 'border-rose-300 bg-rose-50 text-rose-900'
                  : 'border-neutral-200 bg-neutral-50 text-neutral-700'
              }`}
            >
              <span className="font-bold text-neutral-900">{selectedPatient.full_name}</span>
              <span className="text-neutral-400">·</span>
              <span className="font-mono text-[11px] text-neutral-600">
                {selectedPatient.uhid}
              </span>
              {(selectedPatient.age_years !== null || selectedPatient.gender) && (
                <span className="text-[11px] text-neutral-600">
                  {selectedPatient.age_years !== null ? `${selectedPatient.age_years}y` : ''}
                  {selectedPatient.age_years !== null && selectedPatient.gender ? ' / ' : ''}
                  {selectedPatient.gender ? selectedPatient.gender : ''}
                </span>
              )}
              {selectedPatient.blood_group && (
                <span className="rounded bg-white border border-neutral-200 px-1.5 py-0.5 text-[10px] font-bold text-neutral-700">
                  {selectedPatient.blood_group}
                </span>
              )}
              {selectedPatient.allergies && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white">
                  <i className="fa-solid fa-triangle-exclamation text-[9px]" aria-hidden />
                  Allergy: {selectedPatient.allergies}
                </span>
              )}
              {selectedPatient.chronic_conditions && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                  Chronic: {selectedPatient.chronic_conditions}
                </span>
              )}
              {selectedPatient.current_medications && (
                <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-semibold text-sky-800">
                  Current: {selectedPatient.current_medications}
                </span>
              )}
            </div>
          )}
        </div>

        {/* ── 2. Compact 2–4 Column Consultation Grid ── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <RxField label="Doctor" htmlFor="prescription-doctor">
            <DoctorSelect
              id="prescription-doctor"
              value={header.doctor_id}
              disabled={saving}
              onChange={(value) => patch({ doctor_id: value })}
              restrictTo={doctors.map((doctor) => doctor.id)}
              emptyLabel="Not recorded"
            />
          </RxField>

          <RxField label="Appointment" htmlFor="prescription-appointment">
            <CreatableSelect
              id="prescription-appointment"
              size="sm"
              value={header.appointment_id}
              onChange={(value) => patch({ appointment_id: value })}
              emptyLabel={header.patient_id ? 'Not linked' : 'Pick patient'}
              disabled={saving || appointments.length === 0}
              options={appointments.map((appt) => ({
                value: appt.id,
                label: `${appt.appointment_no} · ${formatDate(appt.scheduled_at)}`,
              }))}
            />
          </RxField>

          <RxField
            label="Prescribed on"
            htmlFor="prescription-date"
            error={validation.errors['prescription-date']}
          >
            <input
              id="prescription-date"
              type="date"
              value={header.prescribed_on}
              disabled={saving}
              onChange={(e) => patch({ prescribed_on: e.target.value })}
              className={INPUT_CLASS}
            />
          </RxField>

          <RxField label="Status" htmlFor="prescription-status">
            <CreatableSelect
              id="prescription-status"
              size="sm"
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
          </RxField>
        </div>

        {/* ── 3. Clinical Context Row ── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          <RxField label="Diagnosis" htmlFor="prescription-diagnosis">
            <SuggestInput
              id="prescription-diagnosis"
              index={terms.diagnosis}
              value={header.diagnosis}
              disabled={saving}
              onChange={(value) => patch({ diagnosis: value })}
              placeholder="e.g. Acute bronchitis"
              className={INPUT_CLASS}
            />
          </RxField>

          <RxField label="Condition / Chronic" htmlFor="prescription-condition">
            <SuggestInput
              id="prescription-condition"
              index={terms.condition}
              multiple
              value={header.condition_name}
              disabled={saving}
              onChange={(value) => patch({ condition_name: value })}
              placeholder="Longer-running condition, if any"
              className={INPUT_CLASS}
            />
          </RxField>

          <RxField
            label="Symptoms / Chief Complaints"
            htmlFor="prescription-symptoms"
            className="sm:col-span-2 lg:col-span-1"
          >
            <SuggestInput
              id="prescription-symptoms"
              index={terms.symptoms}
              multiple
              value={header.symptoms}
              disabled={saving}
              onChange={(value) => patch({ symptoms: value })}
              placeholder="e.g. Fever, cough × 3 days"
              className={INPUT_CLASS}
            />
          </RxField>
        </div>

        {/* ── 4. Dense Inline Rx Table (Desktop) / Compact 2-Row Cards (Mobile) ── */}
        <section className="border-t border-neutral-200/80 pt-3">
          <MedicationRowsEditor
            rows={rows}
            onChange={setRows}
            disabled={saving}
            inventoryItems={inventoryItems}
            patientAllergies={selectedPatient?.allergies ?? null}
          />
        </section>

        {canSeeLab && (
          <section className="border-t border-neutral-200/80 pt-3">
            <RxField label="Lab tests" htmlFor="prescription-tests">
              <LabTestPicker id="prescription-tests" value={labTestIds} onChange={setLabTestIds} disabled={saving} />
              <p className="text-[11px] text-neutral-500">
                {prescription?.lab_orders?.length
                  ? `Already ordered: ${prescription.lab_orders.flatMap((order) => order.tests).join(', ')}`
                  : 'The lab gets the order when you save. A draft only keeps them.'}
              </p>
            </RxField>
          </section>
        )}

        {/* ── 5. Advice & General Instructions (2-col Desktop / Stacked Mobile) ── */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 border-t border-neutral-200/80 pt-3">
          <RxField label="Advice" htmlFor="prescription-advice">
            <textarea
              id="prescription-advice"
              rows={2}
              value={header.advice}
              disabled={saving}
              onChange={(e) => patch({ advice: e.target.value })}
              placeholder="Diet, rest, hydration..."
              className={TEXTAREA_CLASS}
            />
          </RxField>

          <RxField label="General instructions" htmlFor="prescription-instructions">
            <textarea
              id="prescription-instructions"
              rows={2}
              value={header.instructions}
              disabled={saving}
              onChange={(e) => patch({ instructions: e.target.value })}
              placeholder="Warning signs, review instructions, precautions..."
              className={TEXTAREA_CLASS}
            />
          </RxField>
        </div>

        {/* ── 6. Follow-up with 1-Click Quick Chips ── */}
        <div className="flex flex-wrap items-end gap-2.5">
          <RxField
            label="Follow-up in (days)"
            htmlFor="prescription-follow-up"
            error={validation.errors['prescription-follow-up']}
            className="w-32"
          >
            <input
              id="prescription-follow-up"
              type="number"
              min={1}
              max={3650}
              value={header.follow_up_days}
              disabled={saving}
              onChange={(e) => patch({ follow_up_days: e.target.value })}
              placeholder="None"
              className={`${INPUT_CLASS} tabular-nums`}
            />
          </RxField>

          <div className="flex flex-wrap items-center gap-1.5 pb-1">
            {FOLLOW_UP_PRESETS.map((preset) => {
              const active = header.follow_up_days.trim() === String(preset.days);
              return (
                <button
                  key={preset.label}
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    patch({ follow_up_days: active ? '' : String(preset.days) })
                  }
                  className={`h-7 px-2.5 rounded-md text-[11px] font-bold border transition-colors cursor-pointer disabled:opacity-50 ${
                    active
                      ? 'bg-primary text-white border-primary'
                      : 'bg-white text-neutral-600 border-neutral-200 hover:border-primary/50 hover:text-primary-700'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
            {followUpDateLabel && (
              <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary-700">
                <i className="fa-regular fa-calendar text-[10px]" aria-hidden />
                {followUpDateLabel}
              </span>
            )}
          </div>
        </div>
      </Form>
    </Modal>
  );
}

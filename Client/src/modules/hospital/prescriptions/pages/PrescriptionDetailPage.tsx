import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  hospitalDoctorApi,
  hospitalLabApi,
  hospitalPatientApi,
  hospitalPrescriptionApi,
} from '@shared/api/hospitalApi';
import type {
  HmsDoctor,
  HmsPatient,
  HmsPrescription,
  HmsPrescriptionStatus,
} from '@hospital/types';
import PageHeader from '@shared/components/ui/PageHeader';
import { EntryPanel } from '@shared/components/workbench';
import StatusBadge from '@shared/components/ui/StatusBadge';
import EmptyState from '@shared/components/ui/EmptyState';
import ConfirmDialog from '@shared/components/ui/ConfirmDialog';
import Loader from '@shared/components/Loader';
import PrescriptionFormModal from '@hospital/prescriptions/components/PrescriptionFormModal';
import {
  PRESCRIPTION_STATUS_LABELS,
  formatDate,
  statusBadgeVariant,
} from '@hospital/prescriptions/components/prescriptionFormat';
import { statusMeta as labStatusMeta } from '@hospital/lab/components/labFormat';
import { doctorIdentity } from '@hospital/doctors/components/doctorFormat';
import { useLabTests } from '@hospital/lab/useLabTests';
import { Alert } from '@shared/components/ui/Alert';
import { Button } from '@shared/components/ui/Button';
import { WhatsAppButton } from '@shared/components/ui';
import { usePermissions } from '@core/auth/permissions-context';
import { PrintSheet, sectionClass, usePrintFormat } from '@shared/print';

interface DetailRowProps {
  label: string;
  value: string;
}

function DetailRow({ label, value }: DetailRowProps) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-neutral-500">{label}</p>
      <p className="text-xs font-semibold text-neutral-900 break-words">{value}</p>
    </div>
  );
}

export default function PrescriptionDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const format = usePrintFormat('hospital_prescription');
  const { hasPermission } = usePermissions();
  const canBill = hasPermission('dispense_hospital_pharmacy');

  const [prescription, setPrescription] = useState<HmsPrescription | null>(null);
  const [patient, setPatient] = useState<HmsPatient | null>(null);
  const [doctor, setDoctor] = useState<HmsDoctor | null>(null);
  const [doctors, setDoctors] = useState<HmsDoctor[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const labTestIds = prescription?.lab_test_ids ?? [];
  const { byId: labTests } = useLabTests(labTestIds.length > 0);
  const [orderingTests, setOrderingTests] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [pendingStatus, setPendingStatus] = useState<HmsPrescriptionStatus | null>(null);
  const [changingStatus, setChangingStatus] = useState(false);

  const loadPrescription = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const result = await hospitalPrescriptionApi.getById(id);
      setPrescription(result);
      setFailed(false);
    } catch (err) {
      setPrescription(null);
      setFailed(true);
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadPrescription();
  }, [loadPrescription]);

  // The patient and doctor records fill in the printed header; the prescription
  // itself only carries their names.
  useEffect(() => {
    const patientId = prescription?.patient_id;
    if (!patientId) return;
    const loadPatient = async () => {
      try {
        setPatient(await hospitalPatientApi.getById(patientId));
      } catch (err) {
        setPatient(null);
        toast.error(err instanceof Error ? err.message : 'Something went wrong');
      }
    };
    void loadPatient();
  }, [prescription?.patient_id]);

  useEffect(() => {
    const doctorId = prescription?.doctor_id;
    if (!doctorId) {
      setDoctor(null);
      return;
    }
    const loadDoctor = async () => {
      try {
        setDoctor(await hospitalDoctorApi.getById(doctorId));
      } catch (err) {
        setDoctor(null);
        toast.error(err instanceof Error ? err.message : 'Something went wrong');
      }
    };
    void loadDoctor();
  }, [prescription?.doctor_id]);

  useEffect(() => {
    const loadDoctors = async () => {
      try {
        const result = await hospitalDoctorApi.list({ limit: 100 });
        setDoctors(result.data);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Something went wrong');
      }
    };
    void loadDoctors();
  }, []);

  const handleStatusChange = async () => {
    if (!prescription || !pendingStatus) return;
    setChangingStatus(true);
    try {
      const updated = await hospitalPrescriptionApi.setStatus(prescription.id, pendingStatus);
      setPrescription(updated);
      if (updated.lab_order_error) toast.warning(`Lab tests are not ordered yet: ${updated.lab_order_error}`);
      toast.success(`Prescription marked ${PRESCRIPTION_STATUS_LABELS[pendingStatus]}`);
      setPendingStatus(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setChangingStatus(false);
    }
  };

  /** For tests that could not be ordered when the prescription was saved. */
  const orderTests = async () => {
    if (!prescription) return;
    setOrderingTests(true);
    try {
      const order = await hospitalLabApi.createOrder({
        patient_id: prescription.patient_id,
        doctor_id: prescription.doctor_id,
        appointment_id: prescription.appointment_id,
        prescription_id: prescription.id,
        test_ids: labTestIds,
      });
      toast.success(`Lab order ${order.order_no} made`);
      await loadPrescription();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setOrderingTests(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-4xl pb-6">
        <Loader embedded label="Loading prescription..." />
      </div>
    );
  }

  if (failed || !prescription) {
    return (
      <div className="mx-auto w-full max-w-4xl pb-6">
        <EmptyState
          icon="fa-file-prescription"
          title="Prescription not found"
          description="It may have been removed, or it belongs to another organization."
          actionLabel="Back to prescriptions"
          onAction={() => navigate('/hospital/prescriptions')}
        />
      </div>
    );
  }

  const items = prescription.items ?? [];
  const labOrders = prescription.lab_orders ?? [];
  const notOrdered = labTestIds.flatMap((testId) => labTests.get(testId)?.name ?? []);
  const testsAdvised = [...labOrders.flatMap((order) => order.tests), ...notOrdered];
  const doctorNameOnFile = doctor ? doctorIdentity(doctor).name : prescription.doctor_name;
  const patientAge = patient?.computed_age ?? patient?.age_years ?? null;

  const statusActions: HmsPrescriptionStatus[] = (
    ['draft', 'active', 'completed', 'cancelled'] as HmsPrescriptionStatus[]
  ).filter((status) => status !== prescription.status);

  return (
    <div className="mx-auto w-full max-w-4xl pb-6">
      <div>
        <PageHeader
          title={prescription.prescription_no}
          subtitle={`${prescription.patient_name || 'Unknown patient'} · ${formatDate(
            prescription.prescribed_on
          )}`}
          icon="fa-solid fa-file-prescription"
          onBack={() => navigate('/hospital/prescriptions')}
          actions={
            <>
              <Button
                variant="secondary"
                size="sm"
                iconOnly
                icon="fa-solid fa-print"
                aria-label="Print"
                onClick={() => window.print()}
              />
              <WhatsAppButton
                iconOnly
                label="Send on WhatsApp"
                phone={prescription.patient_mobile}
                message={() =>
                  [
                    `Hello ${prescription.patient_name || ''}, your prescription ${prescription.prescription_no} from ${format.name || 'our hospital'}:`,
                    ...(prescription.items ?? []).map((item) =>
                      `- ${[item.drug_name, item.strength, item.dosage, item.frequency, item.duration_days ? `${item.duration_days} days` : ''].filter(Boolean).join(', ')}`,
                    ),
                    testsAdvised.length > 0 ? `Tests: ${testsAdvised.join(', ')}` : '',
                    prescription.follow_up_date ? `Next visit: ${formatDate(prescription.follow_up_date)}` : '',
                  ].filter(Boolean).join('\n')
                }
              />
              {canBill && prescription.status === 'active' && (
                <Button variant="secondary" size="sm" icon="fa-solid fa-cash-register" to={`/hospital/pharmacy/pos?prescription=${prescription.id}`}>
                  Bill medicines
                </Button>
              )}
              <button
                type="button"
                onClick={() => setEditOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary hover:bg-primary-dark text-white text-xs font-semibold shadow-2xs cursor-pointer"
              >
                <i className="fa-solid fa-pen text-[11px]" aria-hidden="true" />
                <span>Edit</span>
              </button>
            </>
          }
        />

      <EntryPanel open={editOpen}>
        <PrescriptionFormModal
          isOpen={editOpen}
          prescription={prescription}
          doctors={doctors}
          onClose={() => setEditOpen(false)}
          onSaved={(updated) => {
            setEditOpen(false);
            setPrescription(updated);
          }}
        />
      </EntryPanel>

        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-neutral-200 bg-white px-3 py-2.5 shadow-2xs">
          <span className="text-xs font-semibold text-neutral-700">Status</span>
          <StatusBadge
            status={prescription.is_partially_dispensed ? 'in_progress' : statusBadgeVariant(prescription.status)}
            label={prescription.is_partially_dispensed ? 'Partially Dispensed' : PRESCRIPTION_STATUS_LABELS[prescription.status]}
            size="md"
          />
          <span className="text-neutral-300" aria-hidden="true">
            |
          </span>
          {statusActions.map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setPendingStatus(status)}
              className="px-2.5 py-1 rounded-md border border-neutral-200 bg-white hover:bg-neutral-50 text-[11px] font-semibold text-neutral-700 cursor-pointer"
            >
              Mark {PRESCRIPTION_STATUS_LABELS[status].toLowerCase()}
            </button>
          ))}
          {labOrders.map((order) => {
            const meta = labStatusMeta(order);
            return (
              <Link
                key={order.id}
                to={`/hospital/lab/orders/${order.id}`}
                className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-semibold text-primary hover:underline"
              >
                <i className="fa-solid fa-vials text-[10px]" aria-hidden />
                Lab order {order.order_no}
                <StatusBadge tone={meta.tone} label={meta.label} size="sm" />
              </Link>
            );
          })}
        </div>
        {labTestIds.length > 0 && prescription.status !== 'draft' && (
          <Alert
            tone="warning"
            className="mb-4"
            action={
              hasPermission('manage_hospital_lab') && (
                <Button size="xs" icon="fa-solid fa-vials" loading={orderingTests} onClick={() => void orderTests()}>
                  Order tests
                </Button>
              )
            }
          >
            These tests are not sent to the lab yet: {notOrdered.join(', ')}
          </Alert>
        )}
      </div>

      <PrintSheet
        format={format}
        reference={
          <>
            <p className="font-mono text-neutral-700">{prescription.prescription_no}</p>
            <p>Dated {formatDate(prescription.prescribed_on)}</p>
          </>
        }
        signedBy={doctorNameOnFile || 'Attending doctor'}
        className="rounded-2xl border border-neutral-200/80 bg-white shadow-2xs p-5 sm:p-7"
      >
        {(patient?.allergies || patient?.chronic_conditions || patient?.current_medications || (prescription.allergy_alerts && prescription.allergy_alerts.length > 0)) && (
          <div className={`mt-4 rounded-xl border-2 border-rose-300 bg-rose-50 p-3.5 text-xs text-rose-900 space-y-1 ${sectionClass(format, 'alerts')}`}>
            <p className="font-bold uppercase tracking-wide text-rose-700 flex items-center gap-1.5">
              <i className="fa-solid fa-triangle-exclamation" aria-hidden />
              Clinical Safety Alerts
            </p>
            {patient?.allergies && (
              <p><strong>Allergies:</strong> {patient.allergies}</p>
            )}
            {patient?.chronic_conditions && (
              <p><strong>Chronic conditions:</strong> {patient.chronic_conditions}</p>
            )}
            {patient?.current_medications && (
              <p><strong>Current medications:</strong> {patient.current_medications}</p>
            )}
            {prescription.allergy_alerts && prescription.allergy_alerts.length > 0 && (
              <p className="font-bold text-rose-700 pt-1">
                Allergy conflict detected with prescribed medicine(s): {prescription.allergy_alerts.join(', ')}
              </p>
            )}
          </div>
        )}

        <section className={`pt-4 ${sectionClass(format, 'doctor')}`}>
            <p className="text-lg font-bold text-neutral-900 leading-tight">
              {doctorNameOnFile || 'Attending doctor'}
            </p>
            <p className="text-xs text-neutral-600">
              {doctor?.specialization || prescription.doctor_specialization || 'General consultation'}
            </p>
            {doctor?.qualifications && doctor.qualifications.length > 0 && (
              <p className="text-[11px] text-neutral-500 mt-0.5">
                {doctor.qualifications.map((entry) => entry.degree).join(', ')}
              </p>
            )}
            {(doctor?.registration_no || prescription.doctor_registration_no) && (
              <p className="text-[11px] text-neutral-600 font-medium">
                Reg. no <span className="font-mono font-bold">{doctor?.registration_no || prescription.doctor_registration_no}</span>
              </p>
            )}
        </section>

        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-4 border-b border-neutral-200">
          <DetailRow label="Patient" value={patient?.full_name || prescription.patient_name || '—'} />
          <DetailRow label="UHID" value={patient?.uhid || '—'} />
          <DetailRow
            label="Age / sex"
            value={
              patient
                ? `${patientAge === null ? '—' : `${patientAge} yrs`} · ${patient.gender}`
                : '—'
            }
          />
          <DetailRow label="Mobile" value={patient?.mobile || '—'} />
        </section>

        {(prescription.diagnosis || prescription.condition_name || prescription.symptoms) && (
          <section className={`py-4 border-b border-neutral-200 space-y-2 ${sectionClass(format, 'clinical')}`}>
            {prescription.diagnosis && (
              <p className="text-xs text-neutral-800">
                <span className="font-bold uppercase tracking-wide text-[10px] text-neutral-500 mr-1.5">
                  Diagnosis
                </span>
                {prescription.diagnosis}
              </p>
            )}
            {prescription.condition_name && (
              <p className="text-xs text-neutral-800">
                <span className="font-bold uppercase tracking-wide text-[10px] text-neutral-500 mr-1.5">
                  Condition
                </span>
                {prescription.condition_name}
              </p>
            )}
            {prescription.symptoms && (
              <p className="text-xs text-neutral-800">
                <span className="font-bold uppercase tracking-wide text-[10px] text-neutral-500 mr-1.5">
                  Symptoms
                </span>
                {prescription.symptoms}
              </p>
            )}
          </section>
        )}

        <section className="py-4">
          <p className="text-2xl font-bold text-neutral-900 leading-none mb-3" aria-hidden="true">
            &#8478;
          </p>

          {items.length === 0 ? (
            <p className="text-xs text-neutral-500">No medicines on this prescription.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-neutral-300">
                    <th className="py-2 pr-2 font-bold text-neutral-700 w-8">#</th>
                    <th className="py-2 pr-2 font-bold text-neutral-700">Medicine</th>
                    <th className="py-2 pr-2 font-bold text-neutral-700">Dosage</th>
                    <th className="py-2 pr-2 font-bold text-neutral-700">Frequency</th>
                    <th className="py-2 pr-2 font-bold text-neutral-700">Route</th>
                    <th className="py-2 pr-2 font-bold text-neutral-700 text-right">Duration</th>
                    <th className="py-2 font-bold text-neutral-700 text-right">Qty</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, index) => (
                    <tr key={item.id || index} className="border-b border-neutral-100 align-top">
                      <td className="py-2 pr-2 tabular-nums text-neutral-600">{index + 1}</td>
                      <td className="py-2 pr-2">
                        <span className="block font-semibold text-neutral-900">
                          {item.drug_name}
                          {item.strength ? ` ${item.strength}` : ''}
                        </span>
                        {(item.form || item.instructions) && (
                          <span className="block text-[11px] text-neutral-500">
                            {[item.form, item.instructions].filter(Boolean).join(' · ')}
                          </span>
                        )}
                      </td>
                      <td className="py-2 pr-2 text-neutral-700">{item.dosage || '—'}</td>
                      <td className="py-2 pr-2 text-neutral-700">{item.frequency || '—'}</td>
                      <td className="py-2 pr-2 text-neutral-700">{item.route || '—'}</td>
                      <td className="py-2 pr-2 text-right tabular-nums text-neutral-700">
                        {item.duration_days === null ? '—' : `${item.duration_days} d`}
                      </td>
                      <td className="py-2 text-right tabular-nums text-neutral-700">
                        <div>{item.quantity === null ? '—' : item.quantity}</div>
                        {typeof item.dispensed_quantity === 'number' && item.dispensed_quantity > 0 && item.quantity !== null && (
                          <div className={`text-[10px] font-semibold ${item.dispensed_quantity >= item.quantity ? 'text-emerald-700' : 'text-amber-700'}`}>
                            Dispensed {item.dispensed_quantity}/{item.quantity}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {testsAdvised.length > 0 && (
          <section className={`print-block py-4 border-t border-neutral-200 ${sectionClass(format, 'tests')}`}>
            <p className="text-[10px] font-bold uppercase tracking-wide text-neutral-500">Lab tests advised</p>
            <ul className="mt-1 list-disc pl-4 text-xs text-neutral-900">
              {testsAdvised.map((name) => <li key={name}>{name}</li>)}
            </ul>
          </section>
        )}

        {(prescription.advice || prescription.instructions) && (
          <section className={`py-4 border-t border-neutral-200 space-y-2 ${sectionClass(format, 'advice')}`}>
            {prescription.advice && (
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wide text-neutral-500">
                  Advice
                </p>
                <p className="text-xs text-neutral-800 whitespace-pre-line">
                  {prescription.advice}
                </p>
              </div>
            )}
            {prescription.instructions && (
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wide text-neutral-500">
                  Instructions
                </p>
                <p className="text-xs text-neutral-800 whitespace-pre-line">
                  {prescription.instructions}
                </p>
              </div>
            )}
          </section>
        )}

        <section className={`pt-4 border-t border-neutral-200 ${sectionClass(format, 'follow_up')}`}>
            <p className="text-[10px] font-bold uppercase tracking-wide text-neutral-500">
              Follow-up
            </p>
            <p className="text-xs font-semibold text-neutral-900">
              {prescription.follow_up_date
                ? `Review on ${formatDate(prescription.follow_up_date)}${
                    prescription.follow_up_days ? ` (in ${prescription.follow_up_days} days)` : ''
                  }`
                : 'No follow-up scheduled'}
            </p>
        </section>
      </PrintSheet>

      <ConfirmDialog
        isOpen={pendingStatus !== null}
        title={`Mark this prescription ${
          pendingStatus ? PRESCRIPTION_STATUS_LABELS[pendingStatus].toLowerCase() : ''
        }?`}
        message={
          pendingStatus === 'cancelled'
            ? 'A cancelled prescription stops appearing in follow-up lists and should not be dispensed.'
            : 'The status change is recorded against this prescription straight away.'
        }
        confirmLabel="Update status"
        variant={pendingStatus === 'cancelled' ? 'danger' : 'primary'}
        loading={changingStatus}
        onConfirm={() => void handleStatusChange()}
        onCancel={() => setPendingStatus(null)}
      />
    </div>
  );
}

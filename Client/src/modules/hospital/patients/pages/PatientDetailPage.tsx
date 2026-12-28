/**
 * Patient record: identity header plus the clinical history tabs.
 *
 * The history endpoint returns appointments, prescriptions, lab orders and
 * invoices in one response, so it is fetched once and sliced per tab --
 * switching tabs never hits the network again.
 */
import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import type { ReactNode } from 'react';
import { usePermissions } from '@core/auth/permissions-context';
import type { OrganizationPermission } from '@shared/types/user';
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable';
import EmptyState from '@shared/components/ui/EmptyState';
import Loader from '@shared/components/Loader';
import PageHeader from '@shared/components/ui/PageHeader';
import StatusBadge from '@shared/components/ui/StatusBadge';
import { WhatsAppButton } from '@shared/components/ui';
import { hospitalLabApi, hospitalPatientApi, type PatientHistory } from '@shared/api/hospitalApi';
import { statusMeta as labStatusMeta } from '@hospital/lab/components/labFormat';
import type {
  HmsAppointment,
  HmsInvoice,
  HmsLabOrder,
  HmsPatient,
  HmsPrescription,
} from '@hospital/types';
import {
  ageGenderLabel,
  DASH,
  errorMessage,
  formatDate,
  formatDateTime,
  formatMoney,
  genderLabel,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from '@hospital/dashboard/components/hospitalFormat';
import {
  appointmentStatusView,
  appointmentTypeLabel,
} from '@hospital/appointments/components/appointmentStatus';

type TabKey = 'overview' | 'appointments' | 'prescriptions' | 'lab' | 'invoices';

const EMPTY_HISTORY: PatientHistory = {
  appointments: [],
  prescriptions: [],
  lab_orders: [],
  invoices: [],
};

interface BadgeView {
  label: string;
  status?: string;
  tone?: string;
}

const PRESCRIPTION_VIEWS: Record<string, BadgeView> = {
  draft: { label: 'Draft', tone: 'neutral' },
  active: { label: 'Active', status: 'active' },
  completed: { label: 'Completed', status: 'completed' },
  cancelled: { label: 'Cancelled', status: 'cancelled' },
};

const PAYMENT_VIEWS: Record<string, BadgeView> = {
  unpaid: { label: 'Unpaid', tone: 'rose' },
  partial: { label: 'Partially Paid', tone: 'amber' },
  paid: { label: 'Paid', status: 'completed' },
  refunded: { label: 'Refunded', tone: 'purple' },
  cancelled: { label: 'Cancelled', status: 'cancelled' },
};

const TAB_PERMISSIONS: Record<Exclude<TabKey, 'overview'>, OrganizationPermission[]> = {
  appointments: ['access_hospital_appointments', 'manage_hospital_appointments'],
  prescriptions: ['access_hospital_prescriptions', 'manage_hospital_prescriptions'],
  lab: ['access_hospital_lab', 'manage_hospital_lab'],
  invoices: ['access_hospital_billing', 'manage_hospital_billing'],
};

function badgeView(map: Record<string, BadgeView>, key: string | null | undefined): BadgeView {
  if (!key) return { label: 'Unknown', tone: 'neutral' };
  return map[key] ?? { label: String(key), tone: 'neutral' };
}

function Detail({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[10px] font-bold uppercase tracking-wide text-neutral-500">{label}</dt>
      <dd className="mt-0.5 break-words text-xs font-medium text-neutral-800">{value || DASH}</dd>
    </div>
  );
}

function Panel({ title, icon, children }: { title: string; icon: string; children: ReactNode }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-neutral-200/80 bg-white shadow-2xs">
      <header className="flex items-center gap-2 border-b border-neutral-100 px-4 py-3">
        <i className={`fa-solid ${icon} text-xs text-primary`} aria-hidden />
        <h2 className="text-sm font-bold text-neutral-900">{title}</h2>
      </header>
      <div className="p-4">{children}</div>
    </section>
  );
}

export default function PatientDetailPage() {
  const navigate = useNavigate();
  const { hasPermission } = usePermissions();
  const { id } = useParams<{ id: string }>();

  const [patient, setPatient] = useState<HmsPatient | null>(null);
  const [history, setHistory] = useState<PatientHistory>(EMPTY_HISTORY);
  const [labOrders, setLabOrders] = useState<HmsLabOrder[]>([]);
  const [labTotal, setLabTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabKey>('overview');

  const load = useCallback(async () => {
    if (!id) {
      setError('No patient id in the URL');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      // One round trip for the record and one for the whole history.
      const [patientResult, historyResult, labResult] = await Promise.allSettled([
        hospitalPatientApi.getById(id),
        hospitalPatientApi.history(id),
        hospitalLabApi.listOrders({ patientId: id, page: 1, limit: 100 }),
      ]);

      if (patientResult.status === 'fulfilled') {
        setPatient(patientResult.value);
      } else {
        const message = errorMessage(patientResult.reason);
        setPatient(null);
        setError(message);
        toast.error(message);
      }

      if (historyResult.status === 'fulfilled') {
        const nextHistory = {
          appointments: historyResult.value?.appointments ?? [],
          prescriptions: historyResult.value?.prescriptions ?? [],
          lab_orders: historyResult.value?.lab_orders ?? [],
          invoices: historyResult.value?.invoices ?? [],
        };
        setHistory(nextHistory);
        if (labResult.status === 'fulfilled') {
          setLabOrders(labResult.value.data ?? []);
          setLabTotal(labResult.value.total ?? (labResult.value.data?.length ?? 0));
        } else {
          setLabOrders(nextHistory.lab_orders);
          setLabTotal(nextHistory.lab_orders.length);
        }
      } else {
        setHistory(EMPTY_HISTORY);
        setLabOrders(labResult.status === 'fulfilled' ? labResult.value.data ?? [] : []);
        setLabTotal(labResult.status === 'fulfilled' ? labResult.value.total ?? 0 : 0);
        toast.error(errorMessage(historyResult.reason));
      }
    } catch (err) {
      const message = errorMessage(err);
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const appointmentColumns: DataTableColumn<HmsAppointment>[] = [
    {
      key: 'appointment_no',
      header: 'Appointment',
      icon: 'fa-hashtag',
      cell: (item) => (
        <span className="font-mono text-xs font-bold text-primary">{item.appointment_no}</span>
      ),
    },
    {
      key: 'scheduled_at',
      header: 'Scheduled',
      icon: 'fa-clock',
      cell: (item) => (
        <span className="whitespace-nowrap text-neutral-700">
          {formatDateTime(item.scheduled_at)}
        </span>
      ),
    },
    {
      key: 'doctor_name',
      header: 'Doctor',
      icon: 'fa-user-doctor',
      cell: (item) => <span>{item.doctor_name || DASH}</span>,
    },
    {
      key: 'appointment_type',
      header: 'Type',
      icon: 'fa-stethoscope',
      cell: (item) => <span>{appointmentTypeLabel(item.appointment_type)}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      icon: 'fa-circle-info',
      cell: (item) => <StatusBadge {...appointmentStatusView(item.status)} />,
    },
    {
      key: 'consultation_fee',
      header: 'Fee',
      icon: 'fa-indian-rupee-sign',
      align: 'right',
      cell: (item) => (
        <span className="whitespace-nowrap font-semibold text-neutral-900">
          {formatMoney(item.consultation_fee)}
        </span>
      ),
    },
  ];

  const prescriptionColumns: DataTableColumn<HmsPrescription>[] = [
    {
      key: 'prescription_no',
      header: 'Prescription',
      icon: 'fa-hashtag',
      cell: (item) => (
        <span className="font-mono text-xs font-bold text-primary">{item.prescription_no}</span>
      ),
    },
    {
      key: 'prescribed_on',
      header: 'Prescribed',
      icon: 'fa-calendar',
      cell: (item) => (
        <span className="whitespace-nowrap">{formatDate(item.prescribed_on)}</span>
      ),
    },
    {
      key: 'doctor_name',
      header: 'Doctor',
      icon: 'fa-user-doctor',
      cell: (item) => <span>{item.doctor_name || DASH}</span>,
    },
    {
      key: 'diagnosis',
      header: 'Diagnosis',
      icon: 'fa-notes-medical',
      cell: (item) => (
        <span className="line-clamp-2">{item.diagnosis || item.condition_name || DASH}</span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      icon: 'fa-circle-info',
      cell: (item) => <StatusBadge {...badgeView(PRESCRIPTION_VIEWS, item.status)} />,
    },
  ];

  const labColumns: DataTableColumn<HmsLabOrder>[] = [
    {
      key: 'order_no',
      header: 'Order',
      icon: 'fa-hashtag',
      cell: (item) => (
        <span className="font-mono text-xs font-bold text-primary">{item.order_no}</span>
      ),
    },
    {
      key: 'ordered_at',
      header: 'Ordered',
      icon: 'fa-calendar',
      cell: (item) => (
        <span className="whitespace-nowrap">{formatDateTime(item.ordered_at)}</span>
      ),
    },
    {
      key: 'priority',
      header: 'Priority',
      icon: 'fa-flag',
      cell: (item) => (
        <span className="text-xs font-semibold uppercase text-neutral-600">
          {item.priority || DASH}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      icon: 'fa-circle-info',
      cell: (item) => {
        const meta = labStatusMeta(item);
        return <StatusBadge tone={meta.tone} label={meta.label} />;
      },
    },
    {
      key: 'total_amount',
      header: 'Amount',
      icon: 'fa-indian-rupee-sign',
      align: 'right',
      cell: (item) => (
        <span className="whitespace-nowrap font-semibold text-neutral-900">
          {formatMoney(item.total_amount)}
        </span>
      ),
    },
  ];

  const invoiceColumns: DataTableColumn<HmsInvoice>[] = [
    {
      key: 'invoice_no',
      header: 'Invoice',
      icon: 'fa-file-invoice',
      cell: (item) => (
        <span className="font-mono text-xs font-bold text-primary">{item.invoice_no}</span>
      ),
    },
    {
      key: 'invoice_date',
      header: 'Date',
      icon: 'fa-calendar',
      cell: (item) => <span className="whitespace-nowrap">{formatDate(item.invoice_date)}</span>,
    },
    {
      key: 'grand_total',
      header: 'Total',
      icon: 'fa-indian-rupee-sign',
      align: 'right',
      cell: (item) => (
        <span className="whitespace-nowrap font-semibold text-neutral-900">
          {formatMoney(item.grand_total)}
        </span>
      ),
    },
    {
      key: 'amount_paid',
      header: 'Paid',
      align: 'right',
      cell: (item) => (
        <span className="whitespace-nowrap text-emerald-700">{formatMoney(item.amount_paid)}</span>
      ),
    },
    {
      key: 'amount_due',
      header: 'Due',
      align: 'right',
      cell: (item) => (
        <span className="whitespace-nowrap font-semibold text-rose-600">
          {formatMoney(item.amount_due)}
        </span>
      ),
    },
    {
      key: 'payment_status',
      header: 'Payment',
      icon: 'fa-circle-info',
      cell: (item) => <StatusBadge {...badgeView(PAYMENT_VIEWS, item.payment_status)} />,
    },
  ];

  if (loading) {
    return (
      <div className="pt-2 sm:p-6">
        <Loader label="Loading patient record..." embedded />
      </div>
    );
  }

  if (!patient) {
    return (
      <div className="mx-auto max-w-7xl pt-2 sm:p-6">
        <PageHeader
          title="Patient"
          icon="fa-solid fa-hospital-user"
        />
        <div className="rounded-2xl border border-neutral-200/80 bg-white shadow-2xs">
          <EmptyState
            icon="fa-triangle-exclamation"
            title="Could not load this patient"
            description={error ?? 'The patient record is not available.'}
            actionLabel="Back to patients"
            onAction={() => navigate('/hospital/patients')}
          />
        </div>
      </div>
    );
  }

  const allTabs: Array<{ key: TabKey; label: string; icon: string; count?: number }> = [
    { key: 'overview', label: 'Overview', icon: 'fa-user' },
    {
      key: 'appointments',
      label: 'Appointments',
      icon: 'fa-calendar-check',
      count: history.appointments.length,
    },
    {
      key: 'prescriptions',
      label: 'Prescriptions',
      icon: 'fa-prescription',
      count: history.prescriptions.length,
    },
    { key: 'lab', label: 'Lab Orders', icon: 'fa-flask', count: labTotal || history.lab_orders.length },
    {
      key: 'invoices',
      label: 'Invoices',
      icon: 'fa-file-invoice-dollar',
      count: history.invoices.length,
    },
  ];
  // The server leaves out sections this login may not see; an empty tab would
  // read as "this patient has none".
  const tabs = allTabs.filter(
    ({ key }) => key === 'overview' || TAB_PERMISSIONS[key].some(hasPermission)
  );

  return (
    <div className="mx-auto max-w-7xl space-y-4 pt-2 sm:p-6">
      <PageHeader
        title={patient.full_name}
        subtitle={`${patient.uhid} · ${ageGenderLabel(patient)} · ${patient.mobile}`}
        icon="fa-solid fa-hospital-user"
        onBack={() => navigate('/hospital/patients')}
        actions={
          <>
            <WhatsAppButton iconOnly label="Message on WhatsApp" phone={patient.mobile} message={() => `Hello ${patient.full_name},`} />
            {hasPermission('manage_hospital_appointments') && (
              <button
                type="button"
                onClick={() =>
                  navigate('/hospital/appointments?mode=entry', {
                    state: { prefillPatient: patient },
                  })
                }
                className={SECONDARY_BUTTON_CLASS}
              >
                <i className="fa-solid fa-calendar-plus text-[11px]" aria-hidden />
                <span>Book</span>
              </button>
            )}
            {hasPermission('manage_hospital_patients') && (
              <button
                type="button"
                onClick={() => navigate(`/hospital/patients/new?id=${patient.id}`)}
                className={PRIMARY_BUTTON_CLASS}
              >
                <i className="fa-solid fa-user-pen text-[11px]" aria-hidden />
                <span>Edit</span>
              </button>
            )}
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-neutral-200/80 bg-white px-4 py-3 shadow-2xs">
        <span className="inline-flex items-center gap-1.5 rounded-lg bg-primary-50 px-2.5 py-1 font-mono text-xs font-bold text-primary">
          <i className="fa-solid fa-id-card text-[11px]" aria-hidden />
          {patient.uhid}
        </span>
        {patient.blood_group && (
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700">
            <i className="fa-solid fa-droplet text-[11px]" aria-hidden />
            {patient.blood_group}
          </span>
        )}
        <StatusBadge status={patient.is_active ? 'active' : 'inactive'} />
        <span className="text-[11px] text-neutral-500">
          Registered {formatDate(patient.created_at)}
        </span>
      </div>

      {patient.allergies && (
        <div
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
          role="alert"
        >
          <i className="fa-solid fa-triangle-exclamation mt-0.5 shrink-0" aria-hidden />
          <span>
            <strong className="font-bold">Allergies: </strong>
            {patient.allergies}
          </span>
        </div>
      )}

      <div
        className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1"
        role="tablist"
        aria-label="Patient record sections"
      >
        {tabs.map((item) => {
          const isActive = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setTab(item.key)}
              className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${
                isActive
                  ? 'border-primary bg-primary text-white'
                  : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50'
              }`}
            >
              <i className={`fa-solid ${item.icon} text-[11px]`} aria-hidden />
              <span>{item.label}</span>
              {typeof item.count === 'number' && (
                <span
                  className={`rounded-full px-1.5 text-[10px] font-bold leading-4 ${
                    isActive ? 'bg-white/20 text-white' : 'bg-neutral-100 text-neutral-600'
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {tab === 'overview' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-4">
            <Panel title="Demographics" icon="fa-user">
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
                <Detail label="Full name" value={patient.full_name} />
                <Detail label="UHID" value={patient.uhid} />
                <Detail label="Gender" value={genderLabel(patient.gender)} />
                <Detail label="Date of birth" value={formatDate(patient.date_of_birth)} />
                <Detail label="Age" value={ageGenderLabel(patient)} />
                <Detail label="Blood group" value={patient.blood_group} />
                <Detail label="Mobile" value={patient.mobile} />
                <Detail label="Alternate mobile" value={patient.alternate_mobile} />
                <Detail label="WhatsApp" value={patient.whatsapp_number} />
                <Detail label="Email" value={patient.email} />
                <Detail label="Marital status" value={patient.marital_status} />
                <Detail label="Occupation" value={patient.occupation} />
              </dl>
            </Panel>

            <Panel title="Address" icon="fa-location-dot">
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
                <Detail label="Address" value={patient.address_line} />
                <Detail label="City" value={patient.city} />
                <Detail label="District" value={patient.district} />
                <Detail label="State" value={patient.state} />
                <Detail label="PIN code" value={patient.postal_code} />
                <Detail label="Country" value={patient.country} />
              </dl>
            </Panel>

            <Panel title="Medical History" icon="fa-notes-medical">
              <dl className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
                <Detail label="Allergies" value={patient.allergies} />
                <Detail label="Chronic conditions" value={patient.chronic_conditions} />
                <Detail label="Current medications" value={patient.current_medications} />
                <Detail label="Previous surgeries" value={patient.previous_surgeries} />
                <Detail label="Family history" value={patient.family_medical_history} />
                <Detail
                  label="Insurance"
                  value={
                    patient.insurance_provider
                      ? `${patient.insurance_provider}${
                          patient.insurance_policy_number
                            ? ` · ${patient.insurance_policy_number}`
                            : ''
                        }`
                      : null
                  }
                />
              </dl>
            </Panel>
          </div>

          <Panel title="Emergency Contacts" icon="fa-user-shield">
            {patient.contacts && patient.contacts.length > 0 ? (
              <ul className="space-y-2.5">
                {patient.contacts.map((contact) => (
                  <li
                    key={contact.id}
                    className="rounded-xl border border-neutral-200 bg-neutral-50/60 p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-neutral-900">
                          {contact.name}
                        </p>
                        <p className="truncate text-[11px] text-neutral-500">{contact.relation}</p>
                      </div>
                      {contact.is_primary && <StatusBadge tone="teal" label="Primary" />}
                    </div>
                    <a
                      href={`tel:${contact.phone}`}
                      className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                    >
                      <i className="fa-solid fa-phone text-[10px]" aria-hidden />
                      {contact.phone}
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                compact
                icon="fa-user-shield"
                title="No emergency contacts"
                description="Add next of kin so the desk knows who to call."
                actionLabel="Add contact"
                onAction={() => navigate(`/hospital/patients/new?id=${patient.id}`)}
              />
            )}
          </Panel>
        </div>
      )}

      {tab === 'appointments' && (
        <DataTable<HmsAppointment>
          title="Appointments"
          data={history.appointments}
          columns={appointmentColumns}
          showSearch={false}
          showItemsPerPageSelector={false}
          defaultItemsPerPage={10}
          emptyState={
            <EmptyState
              icon="fa-calendar-check"
              title="No appointments yet"
              description="This patient has not been booked in for a consultation."
              actionLabel="Book Appointment"
              onAction={() =>
                navigate('/hospital/appointments?mode=entry', {
                  state: { prefillPatient: patient },
                })
              }
            />
          }
        />
      )}

      {tab === 'prescriptions' && (
        <DataTable<HmsPrescription>
          title="Prescriptions"
          data={history.prescriptions}
          columns={prescriptionColumns}
          showSearch={false}
          showItemsPerPageSelector={false}
          defaultItemsPerPage={10}
          onRowClick={(item) => navigate(`/hospital/prescriptions/${item.id}`)}
          emptyState={
            <EmptyState
              icon="fa-prescription"
              title="No prescriptions yet"
              description="Prescriptions written during a consultation will appear here."
            />
          }
        />
      )}

      {tab === 'lab' && (
        <div className="space-y-2">
          <DataTable<HmsLabOrder>
            title={`Lab Orders${labTotal > 0 ? ` (${labTotal})` : ''}`}
            data={labOrders}
            columns={labColumns}
            showSearch={false}
            showItemsPerPageSelector={false}
            defaultItemsPerPage={25}
            onRowClick={(item) => navigate(`/hospital/lab/orders/${item.id}`)}
            emptyState={
              <EmptyState
                icon="fa-flask"
                title="No lab orders yet"
                description="Tests ordered for this patient will be listed here."
              />
            }
          />
          {labOrders.length < labTotal && (
            <div className="flex justify-center">
              <button
                type="button"
                className={SECONDARY_BUTTON_CLASS}
                onClick={async () => {
                  try {
                    const nextPage = Math.floor(labOrders.length / 100) + 1;
                    const more = await hospitalLabApi.listOrders({ patientId: id, page: nextPage, limit: 100 });
                    setLabOrders((prev) => {
                      const seen = new Set(prev.map((row) => row.id));
                      return [...prev, ...(more.data ?? []).filter((row) => !seen.has(row.id))];
                    });
                    setLabTotal(more.total ?? labTotal);
                  } catch (err) {
                    toast.error(errorMessage(err));
                  }
                }}
              >
                Load more reports ({labTotal - labOrders.length} remaining)
              </button>
            </div>
          )}
        </div>
      )}

      {tab === 'invoices' && (
        <DataTable<HmsInvoice>
          title="Invoices"
          data={history.invoices}
          columns={invoiceColumns}
          showSearch={false}
          showItemsPerPageSelector={false}
          defaultItemsPerPage={10}
          onRowClick={(item) => navigate(`/hospital/billing/invoices/${item.id}`)}
          emptyState={
            <EmptyState
              icon="fa-file-invoice-dollar"
              title="No invoices yet"
              description="Billing raised against this patient will be listed here."
            />
          }
        />
      )}
    </div>
  );
}

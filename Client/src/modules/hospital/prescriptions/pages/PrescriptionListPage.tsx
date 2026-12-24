import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { hospitalDoctorApi, hospitalPrescriptionApi } from '@shared/api/hospitalApi';
import type { HmsDoctor, HmsListQuery, HmsPrescription } from '@hospital/types';
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable';
import PageHeader from '@shared/components/ui/PageHeader';
import StatusBadge from '@shared/components/ui/StatusBadge';
import EmptyState from '@shared/components/ui/EmptyState';
import { FilterBar } from '@shared/components/ui/FilterBar';
import HmsPagination from '@hospital/prescriptions/components/HmsPagination';
import PatientPicker from '@hospital/prescriptions/components/PatientPicker';
import PrescriptionFormModal from '@hospital/prescriptions/components/PrescriptionFormModal';
import {
  PRESCRIPTION_STATUSES,
  PRESCRIPTION_STATUS_LABELS,
  formatDate,
  statusBadgeVariant,
} from '@hospital/prescriptions/components/prescriptionFormat';
import { doctorIdentity } from '@hospital/doctors/components/doctorFormat';

const PAGE_SIZE = 20;

export default function PrescriptionListPage() {
  const navigate = useNavigate();

  const [prescriptions, setPrescriptions] = useState<HmsPrescription[]>([]);
  const [doctors, setDoctors] = useState<HmsDoctor[]>([]);
  const [loading, setLoading] = useState(true);

  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [patientId, setPatientId] = useState('');
  const [patientLabel, setPatientLabel] = useState<string | null>(null);
  const [doctorId, setDoctorId] = useState('all');
  const [status, setStatus] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    setPage(1);
  }, [patientId, doctorId, status, fromDate, toDate]);

  const loadPrescriptions = useCallback(async () => {
    setLoading(true);
    try {
      const query: HmsListQuery = { page, limit: PAGE_SIZE };
      if (patientId) query.patientId = patientId;
      if (doctorId !== 'all') query.doctorId = doctorId;
      if (status !== 'all') query.status = status;
      if (fromDate) query.from = fromDate;
      if (toDate) query.to = toDate;

      const result = await hospitalPrescriptionApi.list(query);
      setPrescriptions(result.data);
      setTotal(result.total);
      setTotalPages(Math.max(result.totalPages, 1));
    } catch (err) {
      setPrescriptions([]);
      setTotal(0);
      setTotalPages(1);
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }, [page, patientId, doctorId, status, fromDate, toDate]);

  useEffect(() => {
    void loadPrescriptions();
  }, [loadPrescriptions]);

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

  const columns = useMemo<DataTableColumn<HmsPrescription>[]>(
    () => [
      {
        key: 'prescription_no',
        header: 'Prescription no',
        icon: 'fa-file-prescription',
        isTitle: true,
        cell: (prescription) => (
          <span className="font-mono text-xs font-bold text-primary">
            {prescription.prescription_no}
          </span>
        ),
      },
      {
        key: 'prescribed_on',
        header: 'Date',
        inDl: true,
        cell: (prescription) => (
          <span className="text-xs text-neutral-700 whitespace-nowrap">
            {formatDate(prescription.prescribed_on)}
          </span>
        ),
      },
      {
        key: 'patient_name',
        header: 'Patient',
        inDl: true,
        cell: (prescription) => (
          <span className="text-xs font-semibold text-neutral-900 truncate">
            {prescription.patient_name || 'Unknown patient'}
          </span>
        ),
      },
      {
        key: 'doctor_name',
        header: 'Doctor',
        inDl: true,
        cell: (prescription) => (
          <span className="text-xs text-neutral-700 truncate">
            {prescription.doctor_name || 'Not recorded'}
          </span>
        ),
      },
      {
        key: 'diagnosis',
        header: 'Diagnosis',
        inDl: true,
        cell: (prescription) => (
          <span className="text-xs text-neutral-600 line-clamp-2">
            {prescription.diagnosis || prescription.condition_name || '—'}
          </span>
        ),
      },
      {
        key: 'items',
        header: 'Items',
        align: 'center',
        inDl: true,
        cell: (prescription) => (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-neutral-200 bg-neutral-50 px-2 py-0.5 text-[11px] font-semibold text-neutral-700 tabular-nums">
            <i className="fa-solid fa-pills text-[9px] text-primary" aria-hidden="true" />
            {prescription.items?.length ?? 0}
          </span>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        align: 'center',
        isBadge: true,
        cell: (prescription) => (
          <StatusBadge
            status={statusBadgeVariant(prescription.status)}
            label={PRESCRIPTION_STATUS_LABELS[prescription.status]}
          />
        ),
      },
      {
        key: 'follow_up_date',
        header: 'Follow-up',
        inDl: true,
        cell: (prescription) => (
          <span className="text-xs text-neutral-700 whitespace-nowrap">
            {prescription.follow_up_date ? formatDate(prescription.follow_up_date) : 'None'}
          </span>
        ),
      },
    ],
    []
  );

  const hasActiveFilters =
    Boolean(patientId) ||
    doctorId !== 'all' ||
    status !== 'all' ||
    Boolean(fromDate) ||
    Boolean(toDate);

  const resetFilters = () => {
    setPatientId('');
    setPatientLabel(null);
    setDoctorId('all');
    setStatus('all');
    setFromDate('');
    setToDate('');
  };

  return (
    <div className="mx-auto w-full max-w-7xl pb-6">
      <PageHeader
        title="Prescriptions"
        subtitle="Every prescription written across the hospital"
        icon="fa-solid fa-file-prescription"
        breadcrumbs={[
          { label: 'Hospital', href: '/hospital/dashboard' },
          { label: 'Prescriptions' },
        ]}
        actions={
          <>
            <button
              type="button"
              onClick={() => navigate('/hospital/prescriptions/follow-ups')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-700 cursor-pointer"
            >
              <i className="fa-solid fa-calendar-check text-[11px]" aria-hidden="true" />
              <span>Follow-ups due</span>
            </button>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary hover:bg-primary-dark text-white text-xs font-semibold shadow-2xs cursor-pointer"
            >
              <i className="fa-solid fa-plus text-[11px]" aria-hidden="true" />
              <span>New Prescription</span>
            </button>
          </>
        }
      />

      <FilterBar
        statusValue={status}
        onStatusChange={setStatus}
        statusOptions={[
          { value: 'all', label: 'All statuses' },
          ...PRESCRIPTION_STATUSES.map((value) => ({
            value,
            label: PRESCRIPTION_STATUS_LABELS[value],
          })),
        ]}
        selectFilters={[
          {
            id: 'doctor',
            label: 'Doctor',
            value: doctorId,
            onChange: setDoctorId,
            allLabel: 'All doctors',
            options: doctors.map((doctor) => ({
              value: doctor.id,
              label: doctorIdentity(doctor).name,
            })),
          },
        ]}
        startDate={fromDate}
        onStartDateChange={setFromDate}
        endDate={toDate}
        onEndDateChange={setToDate}
        extraFilters={
          <div className="min-w-[220px] flex-1 sm:max-w-xs">
            <PatientPicker
              compact
              value={patientId}
              initialLabel={patientLabel}
              placeholder="Filter by patient"
              onChange={(nextPatientId, patient) => {
                setPatientId(nextPatientId);
                setPatientLabel(patient ? `${patient.full_name} · ${patient.uhid}` : null);
              }}
            />
          </div>
        }
        hasActiveFilters={hasActiveFilters}
        onReset={resetFilters}
      />

      <DataTable<HmsPrescription>
        title="Prescription register"
        subtitle={
          loading
            ? 'Loading prescriptions...'
            : `${total} prescription${total === 1 ? '' : 's'} match the current filters`
        }
        data={prescriptions}
        columns={columns}
        loading={loading}
        onRowClick={(prescription) => navigate(`/hospital/prescriptions/${prescription.id}`)}
        showSearch={false}
        showItemsPerPageSelector={false}
        defaultItemsPerPage={PAGE_SIZE}
        defaultDensity="compact"
        stickyHeader
        mobileFallback
        emptyState={
          <EmptyState
            icon="fa-file-prescription"
            title={
              hasActiveFilters ? 'No prescriptions match these filters' : 'No prescriptions yet'
            }
            description={
              hasActiveFilters
                ? 'Try widening the date range, or clearing the patient and doctor filters.'
                : 'Write the first prescription to start the register.'
            }
            actionLabel={hasActiveFilters ? 'Clear filters' : 'New Prescription'}
            onAction={hasActiveFilters ? resetFilters : () => setModalOpen(true)}
          />
        }
      />

      <HmsPagination
        page={page}
        totalPages={totalPages}
        total={total}
        limit={PAGE_SIZE}
        loading={loading}
        onPageChange={setPage}
      />

      <PrescriptionFormModal
        isOpen={modalOpen}
        prescription={null}
        doctors={doctors}
        onClose={() => setModalOpen(false)}
        onSaved={(prescription) => {
          setModalOpen(false);
          navigate(`/hospital/prescriptions/${prescription.id}`);
        }}
      />
    </div>
  );
}

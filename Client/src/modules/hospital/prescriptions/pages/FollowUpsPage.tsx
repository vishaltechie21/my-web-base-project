import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { hospitalPatientApi, hospitalPrescriptionApi } from '@shared/api/hospitalApi';
import type { HmsPrescription } from '@hospital/types';
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable';
import PageHeader from '@shared/components/ui/PageHeader';
import EmptyState from '@shared/components/ui/EmptyState';
import HmsPagination from '@hospital/prescriptions/components/HmsPagination';
import {
  daysOverdue,
  formatDate,
} from '@hospital/prescriptions/components/prescriptionFormat';

const PAGE_SIZE = 20;

export default function FollowUpsPage() {
  const navigate = useNavigate();

  const [prescriptions, setPrescriptions] = useState<HmsPrescription[]>([]);
  const [mobiles, setMobiles] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  /**
   * Mobile numbers live on the patient, not on the prescription, and the
   * follow-up endpoint returns only names -- so the page's patients are
   * resolved one by one. A failed lookup just leaves the cell blank.
   */
  const loadMobiles = useCallback(async (rows: HmsPrescription[]) => {
    const patientIds = Array.from(new Set(rows.map((row) => row.patient_id)));
    if (patientIds.length === 0) {
      setMobiles({});
      return;
    }

    const results = await Promise.allSettled(
      patientIds.map((patientId) => hospitalPatientApi.getById(patientId))
    );

    const next: Record<string, string> = {};
    results.forEach((result) => {
      if (result.status === 'fulfilled' && result.value.mobile) {
        next[result.value.id] = result.value.mobile;
      }
    });
    setMobiles(next);
  }, []);

  const loadFollowUps = useCallback(async () => {
    setLoading(true);
    try {
      const result = await hospitalPrescriptionApi.followUps({ page, limit: PAGE_SIZE });
      setPrescriptions(result.data);
      setTotal(result.total);
      setTotalPages(Math.max(result.totalPages, 1));
      await loadMobiles(result.data);
    } catch (err) {
      setPrescriptions([]);
      setMobiles({});
      setTotal(0);
      setTotalPages(1);
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }, [page, loadMobiles]);

  useEffect(() => {
    void loadFollowUps();
  }, [loadFollowUps]);

  const overdueCount = useMemo(
    () =>
      prescriptions.filter((prescription) => {
        const overdue = daysOverdue(prescription.follow_up_date);
        return overdue !== null && overdue > 0;
      }).length,
    [prescriptions]
  );

  const bookFollowUp = (prescription: HmsPrescription) => {
    navigate('/hospital/appointments', {
      state: {
        patientId: prescription.patient_id,
        patientName: prescription.patient_name ?? null,
        doctorId: prescription.doctor_id,
        prescriptionId: prescription.id,
        followUpDate: prescription.follow_up_date,
        appointmentType: 'follow_up',
      },
    });
  };

  const columns = useMemo<DataTableColumn<HmsPrescription>[]>(
    () => [
      {
        key: 'patient_name',
        header: 'Patient',
        icon: 'fa-user-injured',
        isTitle: true,
        cell: (prescription) => (
          <div className="min-w-0">
            <p className="font-semibold text-neutral-900 truncate">
              {prescription.patient_name || 'Unknown patient'}
            </p>
            <p className="font-mono text-[11px] text-neutral-500 truncate">
              {prescription.prescription_no}
            </p>
          </div>
        ),
      },
      {
        key: 'mobile',
        header: 'Mobile',
        inDl: true,
        cell: (prescription) => {
          const mobile = mobiles[prescription.patient_id];
          return mobile ? (
            <a
              href={`tel:${mobile}`}
              onClick={(event) => event.stopPropagation()}
              className="text-xs font-medium text-primary hover:underline whitespace-nowrap"
            >
              {mobile}
            </a>
          ) : (
            <span className="text-xs text-neutral-400">—</span>
          );
        },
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
        key: 'follow_up_date',
        header: 'Follow-up date',
        inDl: true,
        cell: (prescription) => (
          <span className="text-xs font-semibold text-neutral-900 whitespace-nowrap">
            {formatDate(prescription.follow_up_date)}
          </span>
        ),
      },
      {
        key: 'days_overdue',
        header: 'Overdue',
        align: 'right',
        isBadge: true,
        inDl: true,
        cell: (prescription) => {
          const overdue = daysOverdue(prescription.follow_up_date);
          if (overdue === null) return <span className="text-xs text-neutral-400">—</span>;
          if (overdue <= 0) {
            return (
              <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 whitespace-nowrap">
                Due today
              </span>
            );
          }
          return (
            <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-800 tabular-nums whitespace-nowrap">
              <i className="fa-solid fa-clock text-[9px]" aria-hidden="true" />
              {overdue} day{overdue === 1 ? '' : 's'}
            </span>
          );
        },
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
    ],
    [mobiles]
  );

  return (
    <div className="mx-auto w-full max-w-7xl pb-6">
      <PageHeader
        title="Follow-ups due"
        subtitle="Active prescriptions whose review date has arrived"
        icon="fa-solid fa-calendar-check"
        breadcrumbs={[
          { label: 'Hospital', href: '/hospital/dashboard' },
          { label: 'Prescriptions', href: '/hospital/prescriptions' },
          { label: 'Follow-ups' },
        ]}
        actions={
          <>
            <button
              type="button"
              onClick={() => void loadFollowUps()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-700 cursor-pointer disabled:opacity-50"
            >
              <i
                className={`fa-solid fa-rotate text-[11px] ${loading ? 'fa-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/hospital/prescriptions')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-700 cursor-pointer"
            >
              <i className="fa-solid fa-file-prescription text-[11px]" aria-hidden="true" />
              <span>All prescriptions</span>
            </button>
          </>
        }
      />

      {!loading && overdueCount > 0 && (
        <p
          role="status"
          className="mb-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-900"
        >
          <i className="fa-solid fa-triangle-exclamation mt-0.5" aria-hidden="true" />
          <span>
            {overdueCount} of the {prescriptions.length} follow-ups on this page are already past
            their review date.
          </span>
        </p>
      )}

      <DataTable<HmsPrescription>
        title="Patients to call back"
        subtitle={
          loading ? 'Loading follow-ups...' : `${total} follow-up${total === 1 ? '' : 's'} due`
        }
        data={prescriptions}
        columns={columns}
        loading={loading}
        onRowClick={(prescription) => navigate(`/hospital/prescriptions/${prescription.id}`)}
        rowClassName={(prescription) => {
          const overdue = daysOverdue(prescription.follow_up_date);
          return overdue !== null && overdue > 0 ? 'bg-rose-50/60' : '';
        }}
        rowActions={(prescription) => (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              bookFollowUp(prescription);
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-primary hover:bg-primary-dark text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <i className="fa-solid fa-calendar-plus text-[10px]" aria-hidden="true" />
            <span>Book follow-up</span>
          </button>
        )}
        showSearch={false}
        showItemsPerPageSelector={false}
        defaultItemsPerPage={PAGE_SIZE}
        defaultDensity="compact"
        stickyHeader
        mobileFallback
        emptyState={
          <EmptyState
            icon="fa-calendar-check"
            title="No follow-ups due"
            description="Every active prescription with a review date is still ahead of schedule."
            actionLabel="Back to prescriptions"
            onAction={() => navigate('/hospital/prescriptions')}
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
    </div>
  );
}

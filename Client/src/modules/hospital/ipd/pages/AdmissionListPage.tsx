/**
 * IPD — the admissions register.
 *
 * Defaults to currently admitted patients, because that is the question a
 * ward asks all day. The history is a filter away.
 */
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'react-toastify'
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable'
import PageHeader from '@shared/components/ui/PageHeader'
import { EntrySearch } from '@shared/components/workbench'
import { useEntrySearch } from '@shared/hooks/useEntrySearch'
import { usePermissions } from '@core/auth/permissions-context'
import StatusBadge from '@shared/components/ui/StatusBadge'
import { FilterBar } from '@shared/components/ui/FilterBar'
import { Pagination } from '@shared/components/ui'
import { admissionQueries, wardQueries } from '@hospital/ipd/hooks/ipdQueries'
import AdmitModal from '@hospital/ipd/components/AdmitModal'
import TransferModal from '@hospital/ipd/components/TransferModal'
import DischargeModal from '@hospital/ipd/components/DischargeModal'
import {
  ADMISSION_STATUS_LABELS,
  ADMISSION_TYPE_LABELS,
  type HmsAdmission,
  type HmsAdmissionListQuery,
  type HmsAdmissionStatus,
} from '@hospital/ipd/types'
import { errorMessage, formatDateTime } from '@shared/utils/formatters'

const PAGE_SIZE = 20

function statusTone(status: HmsAdmissionStatus): string {
  switch (status) {
    case 'admitted':
      return 'teal'
    case 'discharged':
      return 'blue'
    case 'expired':
      return 'rose'
    case 'absconded':
      return 'amber'
    default:
      return 'neutral'
  }
}

export default function AdmissionListPage() {
  const navigate = useNavigate()

  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [status, setStatus] = useState<string>('admitted')
  const [wardId, setWardId] = useState('all')

  const entry = useEntrySearch<HmsAdmission>()
  const canManage = usePermissions().hasPermission('admit_hospital_patients')
  const canDischarge = usePermissions().hasPermission('discharge_hospital_patients')

  useEffect(() => {
    const handle = setTimeout(() => setDebouncedSearch(search.trim()), 300)
    return () => clearTimeout(handle)
  }, [search])

  useEffect(() => {
    setPage(1)
  }, [debouncedSearch, status, wardId])

  // The filters ARE the cache key, so a slow response can only ever update
  // the entry it belongs to — never overwrite the page now on screen.
  const query = useMemo<HmsAdmissionListQuery>(() => {
    const next: HmsAdmissionListQuery = { page, limit: PAGE_SIZE }
    if (debouncedSearch) next.search = debouncedSearch
    if (status !== 'all') next.status = status as HmsAdmissionStatus
    if (wardId !== 'all') next.wardId = wardId
    return next
  }, [page, debouncedSearch, status, wardId])

  const admissionsQuery = admissionQueries.useList(query)
  const admissions = useMemo(() => admissionsQuery.data?.data ?? [], [admissionsQuery.data])
  const total = admissionsQuery.data?.total ?? 0
  const loading = admissionsQuery.isPending

  const wardsQuery = wardQueries.useList({ limit: 100, is_active: true })
  const wards = useMemo(() => wardsQuery.data?.data ?? [], [wardsQuery.data])

  const loadError = admissionsQuery.error ?? wardsQuery.error
  useEffect(() => {
    if (loadError) toast.error(errorMessage(loadError))
  }, [loadError])

  const columns = useMemo<DataTableColumn<HmsAdmission>[]>(
    () => [
      {
        key: 'admission_no',
        header: 'Admission',
        cell: (admission) => (
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-neutral-800">
              {admission.admission_no}
            </p>
            <p className="truncate text-[11px] text-neutral-500">
              {ADMISSION_TYPE_LABELS[admission.admission_type] ?? admission.admission_type}
            </p>
          </div>
        ),
      },
      {
        key: 'patient_name',
        header: 'Patient',
        cell: (admission) => (
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-neutral-800">
              {admission.patient_name ?? '—'}
            </p>
            <p className="truncate text-[11px] text-neutral-500">
              {admission.patient_uhid ?? '—'}
            </p>
          </div>
        ),
      },
      {
        key: 'bed_number',
        header: 'Bed',
        cell: (admission) =>
          admission.bed_number ? (
            <span className="text-xs text-neutral-700">
              {admission.ward_name ? `${admission.ward_name} / ` : ''}
              {admission.bed_number}
            </span>
          ) : (
            // Worth calling out rather than showing a dash: this patient is
            // admitted and waiting for a bed.
            <span className="text-[11px] font-medium text-amber-700">Awaiting bed</span>
          ),
      },
      {
        key: 'doctor_name',
        header: 'Doctor',
        cell: (admission) => (
          <span className="text-xs text-neutral-700">{admission.doctor_name ?? '—'}</span>
        ),
      },
      {
        key: 'admitted_at',
        header: 'Admitted',
        cell: (admission) => (
          <div className="min-w-0">
            <p className="truncate text-xs text-neutral-700">
              {formatDateTime(admission.admitted_at)}
            </p>
            <p className="text-[11px] text-neutral-500">
              {admission.length_of_stay_days} day{admission.length_of_stay_days === 1 ? '' : 's'}
            </p>
          </div>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        cell: (admission) => (
          <StatusBadge
            label={ADMISSION_STATUS_LABELS[admission.status] ?? admission.status}
            tone={statusTone(admission.status)}
            size="sm"
          />
        ),
      },
    ],
    []
  )


  return (
    <div className="mx-auto w-full max-w-7xl pb-6">
      <PageHeader
        title="Admissions"
        subtitle="In-patient admissions, bed moves and discharges"
        icon="fa-solid fa-bed-pulse"
        breadcrumbs={[{ label: 'Hospital', href: '/hospital/dashboard' }, { label: 'Admissions' }]}
        actions={
          <>
            <button
              type="button"
              onClick={() => navigate('/hospital/ipd/beds')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
            >
              <i className="fa-solid fa-grip text-[11px]" aria-hidden="true" />
              <span>Bed board</span>
            </button>
          </>
        }
      />

      <EntrySearch
        state={entry}
        canCreate={canManage}
        newLabel="Admit patient"
        entry={
          entry.kind === 'transfer' ? (
            <TransferModal isOpen onClose={entry.close} admission={entry.record} />
          ) : entry.kind === 'discharge' ? (
            <DischargeModal isOpen onClose={entry.close} admission={entry.record} />
          ) : (
            <AdmitModal isOpen onClose={entry.close} />
          )
        }
      >
      <FilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by admission no, patient name or UHID"
        statusValue={status}
        onStatusChange={setStatus}
        statusOptions={[
          { value: 'all', label: 'All statuses' },
          ...Object.entries(ADMISSION_STATUS_LABELS).map(([value, label]) => ({ value, label })),
        ]}
        selectFilters={[
          {
            id: 'ward',
            label: 'Ward',
            value: wardId,
            onChange: setWardId,
            allLabel: 'All wards',
            options: wards.map((ward) => ({ value: ward.id, label: ward.name })),
          },
        ]}
      />

      <DataTable<HmsAdmission>
        title="Admissions"
        subtitle={
          loading
            ? 'Loading admissions...'
            : `${total} admission${total === 1 ? '' : 's'} match the current filters`
        }
        data={admissions}
        columns={columns}
        loading={loading}
        showItemsPerPageSelector={false}
        defaultItemsPerPage={PAGE_SIZE}
        defaultDensity="compact"
        stickyHeader
        mobileFallback
        emptyMessage={
          status === 'admitted' ? 'Nobody is admitted right now' : 'No admissions match these filters'
        }
        onRowClick={(admission) => navigate(`/hospital/ipd/admissions/${admission.id}`)}
        rowActions={(admission) =>
          // Only an open stay can be moved or closed.
          admission.status === 'admitted' ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={!canManage}
                onClick={(event) => {
                  event.stopPropagation()
                  entry.open(admission, 'transfer')
                }}
                title="Transfer to another bed"
                className="rounded-md px-2 py-1 text-[11px] font-semibold text-neutral-600 hover:bg-neutral-100 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
              >
                <i className="fa-solid fa-right-left" aria-hidden="true" />
                <span className="ml-1 hidden sm:inline">Transfer</span>
              </button>
              <button
                type="button"
                disabled={!canDischarge}
                onClick={(event) => {
                  event.stopPropagation()
                  entry.open(admission, 'discharge')
                }}
                title="Discharge"
                className="rounded-md px-2 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
              >
                <i className="fa-solid fa-door-open" aria-hidden="true" />
                <span className="ml-1 hidden sm:inline">Discharge</span>
              </button>
            </div>
          ) : null
        }
      />

      <Pagination
        page={page}
        total={total}
        limit={PAGE_SIZE}
        loading={loading}
        onPageChange={setPage}
      />
      </EntrySearch>
    </div>
  )
}

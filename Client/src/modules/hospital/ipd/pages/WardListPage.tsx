/**
 * IPD — wards and their occupancy.
 *
 * The counts come from the server, derived from the admissions table. No
 * screen writes an occupancy number, so this cannot disagree with the bed
 * board or with who is actually admitted.
 */
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'react-toastify'
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable'
import PageHeader from '@shared/components/ui/PageHeader'
import StatusBadge from '@shared/components/ui/StatusBadge'
import ConfirmDialog from '@shared/components/ui/ConfirmDialog'
import { wardQueries } from '@hospital/ipd/hooks/ipdQueries'
import WardFormModal from '@hospital/ipd/components/WardFormModal'
import { WARD_TYPE_LABELS, type HmsWard } from '@hospital/ipd/types'
import { errorMessage } from '@shared/utils/formatters'

/** Red once a ward is effectively full; amber as it gets there. */
function occupancyTone(rate: number): string {
  if (rate >= 90) return 'text-rose-600'
  if (rate >= 70) return 'text-amber-600'
  return 'text-emerald-600'
}

export default function WardListPage() {
  const navigate = useNavigate()

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<HmsWard | null>(null)
  const [pendingDeactivate, setPendingDeactivate] = useState<HmsWard | null>(null)
  const [blockedMessage, setBlockedMessage] = useState<string | null>(null)

  const wardsQuery = wardQueries.useList({ limit: 100 })
  const wards = useMemo(() => wardsQuery.data?.data ?? [], [wardsQuery.data])
  const loading = wardsQuery.isPending

  const deactivate = wardQueries.useRemove()

  useEffect(() => {
    if (wardsQuery.error) toast.error(errorMessage(wardsQuery.error))
  }, [wardsQuery.error])

  const handleDeactivate = async () => {
    if (!pendingDeactivate) return
    try {
      await deactivate.mutateAsync(pendingDeactivate.id)
      toast.success(`${pendingDeactivate.name} deactivated`)
      setPendingDeactivate(null)
    } catch (err) {
      // The server answers 409 while patients are still in the ward. That is
      // a workflow problem, not a failure, so it gets a banner rather than a
      // toast that disappears before it can be acted on.
      const message = errorMessage(err)
      setPendingDeactivate(null)
      if (message.toLowerCase().includes('occupied')) {
        setBlockedMessage(message)
      } else {
        toast.error(message)
      }
    }
  }

  const columns = useMemo<DataTableColumn<HmsWard>[]>(
    () => [
      {
        key: 'name',
        header: 'Ward',
        icon: 'fa-hospital',
        isTitle: true,
        cell: (ward) => (
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-neutral-900">{ward.name}</p>
            <p className="truncate text-[11px] text-neutral-500">
              {ward.code ? `${ward.code} · ` : ''}
              {WARD_TYPE_LABELS[ward.ward_type] ?? ward.ward_type}
            </p>
          </div>
        ),
      },
      {
        key: 'floor',
        header: 'Floor',
        inDl: true,
        cell: (ward) => <span className="text-xs text-neutral-700">{ward.floor || '—'}</span>,
      },
      {
        key: 'department_name',
        header: 'Department',
        inDl: true,
        cell: (ward) => (
          <span className="text-xs text-neutral-700">{ward.department_name || '—'}</span>
        ),
      },
      {
        key: 'total_beds',
        header: 'Beds',
        inDl: true,
        cell: (ward) => (
          <span className="text-xs font-semibold text-neutral-800">{ward.total_beds ?? 0}</span>
        ),
      },
      {
        key: 'occupied_beds',
        header: 'Occupancy',
        inDl: true,
        cell: (ward) => {
          const rate = ward.occupancy_rate ?? 0
          return (
            <div className="min-w-0">
              <p className={`text-xs font-bold ${occupancyTone(rate)}`}>{rate}%</p>
              <p className="text-[11px] text-neutral-500">
                {ward.occupied_beds ?? 0} in · {ward.available_beds ?? 0} free
                {ward.unavailable_beds ? ` · ${ward.unavailable_beds} out` : ''}
              </p>
            </div>
          )
        },
      },
      {
        key: 'is_active',
        header: 'Status',
        inDl: true,
        cell: (ward) => (
          <StatusBadge
            label={ward.is_active ? 'Active' : 'Inactive'}
            tone={ward.is_active ? 'teal' : 'neutral'}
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
        title="Wards"
        subtitle="Wards, their beds and how full they are"
        icon="fa-solid fa-hospital"
        breadcrumbs={[{ label: 'Hospital', href: '/hospital/dashboard' }, { label: 'Wards' }]}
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
            <button
              type="button"
              onClick={() => {
                setEditing(null)
                setModalOpen(true)
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-primary-dark cursor-pointer"
            >
              <i className="fa-solid fa-plus text-[11px]" aria-hidden="true" />
              <span>New Ward</span>
            </button>
          </>
        }
      />

      {blockedMessage && (
        <div
          role="alert"
          className="mb-4 flex items-start justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5"
        >
          <p className="flex items-start gap-2 text-xs font-medium text-amber-900">
            <i className="fa-solid fa-triangle-exclamation mt-0.5" aria-hidden="true" />
            <span>{blockedMessage}</span>
          </p>
          <button
            type="button"
            onClick={() => setBlockedMessage(null)}
            aria-label="Dismiss"
            className="shrink-0 text-amber-700 hover:text-amber-900 cursor-pointer"
          >
            <i className="fa-solid fa-xmark text-xs" aria-hidden="true" />
          </button>
        </div>
      )}

      <DataTable<HmsWard>
        title="All wards"
        data={wards}
        columns={columns}
        loading={loading}
        showSearch
        searchPlaceholder="Search by name, code or floor"
        searchKeys={['name', 'code', 'floor']}
        defaultItemsPerPage={10}
        itemsPerPageOptions={[10, 25, 50]}
        defaultDensity="compact"
        stickyHeader
        mobileFallback
        rowActions={(ward) => (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation()
                navigate(`/hospital/ipd/beds?ward=${ward.id}`)
              }}
              title="Open bed board"
              className="rounded-md px-2 py-1 text-[11px] font-semibold text-neutral-600 hover:bg-neutral-100 cursor-pointer"
            >
              <i className="fa-solid fa-grip" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation()
                setEditing(ward)
                setModalOpen(true)
              }}
              title="Edit ward"
              className="rounded-md px-2 py-1 text-[11px] font-semibold text-neutral-600 hover:bg-neutral-100 cursor-pointer"
            >
              <i className="fa-solid fa-pen" aria-hidden="true" />
            </button>
            {ward.is_active && (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation()
                  setPendingDeactivate(ward)
                }}
                title="Deactivate ward"
                className="rounded-md px-2 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
              >
                <i className="fa-solid fa-ban" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      />

      <WardFormModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        ward={editing}
        onSaved={() => void wardsQuery.refetch()}
      />

      <ConfirmDialog
        isOpen={pendingDeactivate !== null}
        onConfirm={() => void handleDeactivate()}
        onCancel={() => setPendingDeactivate(null)}
        title="Deactivate ward"
        message={`${pendingDeactivate?.name ?? 'This ward'} will be hidden from new admissions. Its history is kept.`}
        confirmLabel="Deactivate"
        variant="danger"
        loading={deactivate.isPending}
      />
    </div>
  )
}

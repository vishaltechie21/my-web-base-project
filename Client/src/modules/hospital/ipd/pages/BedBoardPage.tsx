/**
 * IPD — the bed board.
 *
 * A grid rather than a table on purpose: the question this screen answers is
 * "what is free right now", which is a shape you scan, not a list you read.
 *
 * Occupancy comes from the server, derived from the admissions table. A bed
 * tile never stores whether someone is in it.
 */
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'react-toastify'
import PageHeader from '@shared/components/ui/PageHeader'
import EmptyState from '@shared/components/ui/EmptyState'
import { Select } from '@shared/components/ui/Input'
import { bedQueries, wardQueries } from '@hospital/ipd/hooks/ipdQueries'
import BedFormModal from '@hospital/ipd/components/BedFormModal'
import { BED_STATUS_LABELS, type HmsBed } from '@hospital/ipd/types'
import { errorMessage, formatMoney } from '@shared/utils/formatters'

/**
 * One tile's colours. Occupied wins over status: a patient in a bed matters
 * more than how the bed is labelled.
 */
function tileClasses(bed: HmsBed): string {
  if (bed.is_occupied) return 'border-rose-200 bg-rose-50 hover:border-rose-300'
  if (bed.status === 'maintenance' || bed.status === 'blocked') {
    return 'border-neutral-200 bg-neutral-100 hover:border-neutral-300'
  }
  if (bed.status === 'reserved') return 'border-amber-200 bg-amber-50 hover:border-amber-300'
  return 'border-emerald-200 bg-emerald-50 hover:border-emerald-300'
}

function tileLabel(bed: HmsBed): string {
  if (bed.is_occupied) return 'Occupied'
  return BED_STATUS_LABELS[bed.status] ?? bed.status
}

export default function BedBoardPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  // The ward lives in the URL so a board can be linked to and reloaded.
  const wardId = searchParams.get('ward') ?? 'all'
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<HmsBed | null>(null)

  const wardsQuery = wardQueries.useList({ limit: 100, is_active: true })
  const wards = useMemo(() => wardsQuery.data?.data ?? [], [wardsQuery.data])

  const bedsQuery = bedQueries.useList({
    limit: 500,
    is_active: true,
    ...(wardId !== 'all' ? { wardId } : {}),
  })
  const beds = useMemo(() => bedsQuery.data?.data ?? [], [bedsQuery.data])
  const total = bedsQuery.data?.total ?? 0
  const loading = bedsQuery.isPending

  const loadError = bedsQuery.error ?? wardsQuery.error
  useEffect(() => {
    if (loadError) toast.error(errorMessage(loadError))
  }, [loadError])

  const counts = useMemo(() => {
    let occupied = 0
    let free = 0
    let out = 0
    for (const bed of beds) {
      if (bed.is_occupied) occupied += 1
      else if (bed.status === 'maintenance' || bed.status === 'blocked') out += 1
      else free += 1
    }
    return { occupied, free, out }
  }, [beds])

  /** Grouped so a board covering every ward still reads ward by ward. */
  const grouped = useMemo(() => {
    const map = new Map<string, { name: string; beds: HmsBed[] }>()
    for (const bed of beds) {
      const key = bed.ward_id
      const entry = map.get(key) ?? { name: bed.ward_name ?? 'Unassigned ward', beds: [] }
      entry.beds.push(bed)
      map.set(key, entry)
    }
    return Array.from(map.entries())
  }, [beds])

  const setWard = (value: string) => {
    if (value === 'all') setSearchParams({})
    else setSearchParams({ ward: value })
  }

  return (
    <div className="mx-auto w-full max-w-7xl pb-6">
      <PageHeader
        title="Bed board"
        subtitle="Every bed and who is in it, right now"
        icon="fa-solid fa-grip"
        breadcrumbs={[
          { label: 'Hospital', href: '/hospital/dashboard' },
          { label: 'Wards', href: '/hospital/ipd/wards' },
          { label: 'Bed board' },
        ]}
        actions={
          <>
            <button
              type="button"
              onClick={() => navigate('/hospital/ipd/admissions')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
            >
              <i className="fa-solid fa-bed-pulse text-[11px]" aria-hidden="true" />
              <span>Admissions</span>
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
              <span>Add Bed</span>
            </button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <div className="min-w-52 max-w-xs">
            <Select
              aria-label="Ward"
              value={wardId}
              onChange={(e) => setWard(e.target.value)}
            >
              <option value="all">All wards</option>
              {wards.map((ward) => (
                <option key={ward.id} value={ward.id}>
                  {ward.name}
                </option>
              ))}
            </Select>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
            {counts.free} free
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700">
            {counts.occupied} occupied
          </span>
          {counts.out > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-neutral-200 bg-neutral-100 px-2.5 py-1 text-[11px] font-semibold text-neutral-600">
              {counts.out} out of service
            </span>
          )}
        </div>
      </div>

      {total > beds.length && (
        <p className="mb-3 text-xs font-medium text-amber-700">
          Showing {beds.length} of {total} beds. Choose a ward to see the rest.
        </p>
      )}

      {loading && (
        <p className="py-10 text-center text-xs text-neutral-500">Loading beds...</p>
      )}

      {!loading && beds.length === 0 && (
        <EmptyState
          icon="fa-solid fa-bed"
          title="No beds yet"
          description={
            wards.length === 0
              ? 'Create a ward first, then add its beds.'
              : 'Add beds to this ward to start admitting patients.'
          }
        />
      )}

      {!loading &&
        grouped.map(([id, group]) => (
          <section key={id} className="mb-6">
            <h2 className="mb-2 text-xs font-bold uppercase tracking-wide text-neutral-500">
              {group.name}
              <span className="ml-2 font-medium normal-case text-neutral-400">
                {group.beds.length} bed{group.beds.length === 1 ? '' : 's'}
              </span>
            </h2>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {group.beds.map((bed) => (
                <button
                  key={bed.id}
                  type="button"
                  onClick={() => {
                    // An occupied bed opens the stay; a free one opens the
                    // bed itself, which is the only thing there is to edit.
                    if (bed.is_occupied && bed.current_admission_id) {
                      navigate(`/hospital/ipd/admissions/${bed.current_admission_id}`)
                    } else {
                      setEditing(bed)
                      setModalOpen(true)
                    }
                  }}
                  className={`flex min-h-20 flex-col items-start gap-0.5 rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${tileClasses(bed)}`}
                >
                  <span className="text-sm font-bold text-neutral-900">{bed.bed_number}</span>
                  <span className="text-[11px] font-semibold text-neutral-600">
                    {tileLabel(bed)}
                  </span>
                  {bed.is_occupied ? (
                    <span className="w-full truncate text-[11px] text-neutral-700">
                      {bed.current_patient_name ?? 'Patient'}
                    </span>
                  ) : (
                    bed.daily_charge > 0 && (
                      <span className="text-[11px] text-neutral-500">
                        {formatMoney(bed.daily_charge)}/day
                      </span>
                    )
                  )}
                </button>
              ))}
            </div>
          </section>
        ))}

      <BedFormModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        bed={editing}
        {...(wardId !== 'all' ? { defaultWardId: wardId } : {})}
        onSaved={() => void bedsQuery.refetch()}
      />
    </div>
  )
}

/**
 * IPD — one stay.
 *
 * The move history is the point of this screen: an admission's current bed is
 * one fact, but "where has this patient been" is what a ward round and a bill
 * both need, and only `hms_bed_transfers` holds it.
 */
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { toast } from 'react-toastify'
import PageHeader from '@shared/components/ui/PageHeader'
import { EntryPanel } from '@shared/components/workbench'
import StatusBadge from '@shared/components/ui/StatusBadge'
import EmptyState from '@shared/components/ui/EmptyState'
import { Button } from '@shared/components/ui/Button'
import { admissionQueries } from '@hospital/ipd/hooks/ipdQueries'
import TransferModal from '@hospital/ipd/components/TransferModal'
import DischargeModal from '@hospital/ipd/components/DischargeModal'
import {
  ADMISSION_STATUS_LABELS,
  ADMISSION_TYPE_LABELS,
  type HmsAdmission,
} from '@hospital/ipd/types'
import { DASH, errorMessage, formatDate, formatDateTime } from '@shared/utils/formatters'

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-medium uppercase tracking-wide text-neutral-500">{label}</p>
      <p className="truncate text-xs font-semibold text-neutral-800">{value}</p>
    </div>
  )
}

export default function AdmissionDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()

  const [transferOpen, setTransferOpen] = useState(false)
  const [dischargeOpen, setDischargeOpen] = useState(false)

  const admissionQuery = admissionQueries.useDetail(id)
  const admission = admissionQuery.data as HmsAdmission | undefined

  useEffect(() => {
    if (admissionQuery.error) toast.error(errorMessage(admissionQuery.error))
  }, [admissionQuery.error])

  if (admissionQuery.isPending) {
    return <p className="py-10 text-center text-xs text-neutral-500">Loading admission...</p>
  }

  if (!admission) {
    return (
      <EmptyState
        icon="fa-solid fa-bed-pulse"
        title="Admission not found"
        description="It may have been removed, or you may not have access to it."
      />
    )
  }

  const isOpen = admission.status === 'admitted'
  const transfers = admission.transfers ?? []

  return (
    <div className="mx-auto w-full max-w-5xl pb-6">
      <PageHeader
        title={admission.admission_no}
        subtitle={admission.patient_name ?? undefined}
        icon="fa-solid fa-bed-pulse"
        breadcrumbs={[
          { label: 'Hospital', href: '/hospital/dashboard' },
          { label: 'Admissions', href: '/hospital/ipd/admissions' },
          { label: admission.admission_no },
        ]}
        actions={
          isOpen ? (
            <>
              <Button variant="secondary" size="sm" onClick={() => setTransferOpen(true)}>
                Transfer
              </Button>
              <Button variant="primary" size="sm" onClick={() => setDischargeOpen(true)}>
                Discharge
              </Button>
            </>
          ) : null
        }
      />

      <EntryPanel open={transferOpen || dischargeOpen}>
        <TransferModal
          isOpen={transferOpen}
          onClose={() => setTransferOpen(false)}
          admission={admission}
          onTransferred={() => void admissionQuery.refetch()}
        />
        <DischargeModal
          isOpen={dischargeOpen}
          onClose={() => setDischargeOpen(false)}
          admission={admission}
          onDischarged={() => void admissionQuery.refetch()}
        />
      </EntryPanel>

      <section className="mb-4 rounded-xl border border-neutral-200 bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <StatusBadge
            label={ADMISSION_STATUS_LABELS[admission.status] ?? admission.status}
            tone={isOpen ? 'teal' : 'neutral'}
            size="sm"
          />
          <span className="text-[11px] font-medium text-neutral-500">
            {ADMISSION_TYPE_LABELS[admission.admission_type] ?? admission.admission_type}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field label="Patient" value={admission.patient_name ?? DASH} />
          <Field label="UHID" value={admission.patient_uhid ?? DASH} />
          <Field label="Mobile" value={admission.patient_mobile ?? DASH} />
          <Field label="Doctor" value={admission.doctor_name ?? DASH} />
          <Field
            label="Bed"
            value={
              admission.bed_number
                ? `${admission.ward_name ?? ''} ${admission.bed_number}`.trim()
                : 'Awaiting bed'
            }
          />
          <Field label="Department" value={admission.department_name ?? DASH} />
          <Field label="Admitted" value={formatDateTime(admission.admitted_at)} />
          <Field
            label={isOpen ? 'Stay so far' : 'Discharged'}
            value={
              isOpen
                ? `${admission.length_of_stay_days} day${admission.length_of_stay_days === 1 ? '' : 's'}`
                : formatDateTime(admission.discharged_at)
            }
          />
        </div>

        {(admission.reason || admission.diagnosis || admission.discharge_notes) && (
          <div className="mt-4 space-y-2 border-t border-neutral-100 pt-3">
            {admission.reason && <Field label="Reason" value={admission.reason} />}
            {admission.diagnosis && <Field label="Diagnosis" value={admission.diagnosis} />}
            {admission.discharge_notes && (
              <Field label="Discharge notes" value={admission.discharge_notes} />
            )}
          </div>
        )}
      </section>

      <section className="rounded-xl border border-neutral-200 bg-white p-4">
        <h2 className="mb-3 text-xs font-bold uppercase tracking-wide text-neutral-500">
          Bed history
        </h2>

        {transfers.length === 0 ? (
          <p className="text-xs text-neutral-500">
            No bed has been assigned to this admission yet.
          </p>
        ) : (
          <ol className="space-y-2">
            {transfers.map((transfer) => (
              <li
                key={transfer.id}
                className="flex items-start gap-3 rounded-lg border border-neutral-100 bg-neutral-50 px-3 py-2"
              >
                <i
                  className="fa-solid fa-arrow-right-long mt-1 text-[11px] text-neutral-400"
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-neutral-800">
                    {transfer.from_bed_number
                      ? `${transfer.from_ward_name ?? ''} ${transfer.from_bed_number} → `
                      : 'Admitted to '}
                    {transfer.to_ward_name ?? ''} {transfer.to_bed_number}
                  </p>
                  <p className="text-[11px] text-neutral-500">
                    {formatDate(transfer.moved_at, 'dd MMM yyyy, hh:mm a')}
                    {transfer.reason ? ` · ${transfer.reason}` : ''}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      <div className="mt-4">
        <Button variant="secondary" size="sm" onClick={() => navigate('/hospital/ipd/admissions')}>
          Back to admissions
        </Button>
      </div>

    </div>
  )
}

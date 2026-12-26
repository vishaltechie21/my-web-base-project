/**
 * Move an admitted patient to another bed.
 *
 * The move is logged in `hms_bed_transfers`, so a stay keeps its full
 * chronological history rather than only its current bed.
 */
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'react-toastify'
import { Modal, ModalActions } from '@shared/components/ui/Modal'
import FormField from '@shared/components/ui/FormField'
import { Input } from '@shared/components/ui/Input'
import { Button } from '@shared/components/ui/Button'
import { bedQueries, useTransferPatient } from '@hospital/ipd/hooks/ipdQueries'
import { isAssignable, type HmsAdmission } from '@hospital/ipd/types'
import { errorMessage } from '@shared/utils/formatters'
import BedSelect from '@hospital/shared/components/selects/BedSelect';
import { Form } from '@shared/components/ui/FormLayout';
import { useFormValidation } from '@shared/validation/useFormValidation';
import { transferSchema } from '@hospital/shared/validation/schemas';

interface TransferModalProps {
  isOpen: boolean
  onClose: () => void
  admission: HmsAdmission | null
  onTransferred?: () => void
}

export default function TransferModal({
  isOpen,
  onClose,
  admission,
  onTransferred,
}: TransferModalProps) {
  const [toBedId, setToBedId] = useState('')
  const [reason, setReason] = useState('')

  const transfer = useTransferPatient()
  const bedsQuery = bedQueries.useList({ limit: 500, occupied: false, is_active: true })

  // The patient's own bed is never a destination; the server rejects it, and
  // offering it would read as a no-op the user could pick.
  const destinations = useMemo(
    () =>
      (bedsQuery.data?.data ?? []).filter(
        (bed) => isAssignable(bed) && bed.id !== admission?.bed_id
      ),
    [bedsQuery.data, admission?.bed_id]
  )

  useEffect(() => {
    if (isOpen) return
    setToBedId('')
    setReason('')
  }, [isOpen])

  const validation = useFormValidation(transferSchema, {
    'transfer-bed': toBedId,
  });

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!validation.validate() || !admission) return

    try {
      await transfer.mutateAsync({
        id: admission.id,
        to_bed_id: toBedId,
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      })
      toast.success('Patient transferred')
      onTransferred?.()
      onClose()
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  const currentBed = admission?.bed_number
    ? `${admission.ward_name ?? 'Ward'} / ${admission.bed_number}`
    : 'No bed assigned yet'

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Transfer patient"
      subtitle={admission?.patient_name ?? undefined}
      icon="fa-solid fa-right-left"
      size="sm"
      disableDismiss={transfer.isPending}
      footer={
        <ModalActions>
          <Button variant="secondary" size="sm" onClick={onClose} disabled={transfer.isPending}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            type="submit"
            form="transfer-form"
            loading={transfer.isPending}
          >
            Transfer
          </Button>
        </ModalActions>
      }
    >
      <Form unstyled errors={validation.errors} id="transfer-form" onSubmit={handleSubmit} className="grid grid-cols-1 gap-3">
        <div className="rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2">
          <p className="text-[11px] font-medium uppercase tracking-wide text-neutral-500">
            Currently in
          </p>
          <p className="text-sm font-semibold text-neutral-800">{currentBed}</p>
        </div>

        <FormField
          label="Move to"
          htmlFor="transfer-bed"
          required
          hint={
            bedsQuery.isPending
              ? 'Loading free beds...'
              : `${destinations.length} bed${destinations.length === 1 ? '' : 's'} free`
          }
        >
          <BedSelect id="transfer-bed" beds={destinations} value={toBedId} onChange={setToBedId} />
        </FormField>

        <FormField label="Reason" htmlFor="transfer-reason">
          <Input
            id="transfer-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Shifted to ICU"
          />
        </FormField>
      </Form>
    </Modal>
  )
}

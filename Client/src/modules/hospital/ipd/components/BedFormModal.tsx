/** Create or edit a bed. Status here is serviceability, not occupancy. */
import { useEffect, useState } from 'react'
import { toast } from 'react-toastify'
import { Modal, ModalActions } from '@shared/components/ui/Modal'
import FormField from '@shared/components/ui/FormField'
import { Input, Textarea } from '@shared/components/ui/Input'
import { Button } from '@shared/components/ui/Button'
import { bedQueries } from '@hospital/ipd/hooks/ipdQueries'
import { BED_STATUS_LABELS, type HmsBed, type HmsBedStatus } from '@hospital/ipd/types'
import { errorMessage } from '@shared/utils/formatters'
import { CreatableSelect } from '@shared/components/ui/CreatableSelect';
import WardSelect from '@hospital/shared/components/selects/WardSelect';
import { Form } from '@shared/components/ui/FormLayout';
import { useFormValidation } from '@shared/validation/useFormValidation';
import { bedSchema } from '@hospital/shared/validation/schemas';

interface BedFormModalProps {
  isOpen: boolean
  onClose: () => void
  bed: HmsBed | null
  /** Preselected when adding from a ward's board. */
  defaultWardId?: string
  onSaved?: (bed: HmsBed) => void
}

export default function BedFormModal({
  isOpen,
  onClose,
  bed,
  defaultWardId,
  onSaved,
}: BedFormModalProps) {
  const [wardId, setWardId] = useState('')
  const [bedNumber, setBedNumber] = useState('')
  const [status, setStatus] = useState<HmsBedStatus>('available')
  const [dailyCharge, setDailyCharge] = useState('0')
  const [notes, setNotes] = useState('')

  const isEdit = Boolean(bed)


  const create = bedQueries.useCreate()
  const update = bedQueries.useUpdate()
  const saving = create.isPending || update.isPending

  useEffect(() => {
    if (!isOpen) return
    setWardId(bed?.ward_id ?? defaultWardId ?? '')
    setBedNumber(bed?.bed_number ?? '')
    setStatus(bed?.status ?? 'available')
    setDailyCharge(String(bed?.daily_charge ?? 0))
    setNotes(bed?.notes ?? '')
  }, [isOpen, bed, defaultWardId])

  const validation = useFormValidation(bedSchema, {
    'bed-ward': wardId,
    'bed-number': bedNumber,
    'bed-charge': dailyCharge,
  }, isOpen);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!validation.validate()) return;
    const charge = Number(dailyCharge)

    const body: Partial<HmsBed> = {
      ward_id: wardId,
      bed_number: bedNumber.trim(),
      status,
      daily_charge: charge,
      notes: notes.trim() || null,
    }

    try {
      const saved = bed
        ? await update.mutateAsync({ id: bed.id, body })
        : await create.mutateAsync(body)
      toast.success(bed ? 'Bed updated' : 'Bed added')
      onSaved?.(saved)
      onClose()
    } catch (err) {
      // The server answers 409 when the bed is occupied and someone tries to
      // take it out of service. That message is worth showing as it is.
      toast.error(errorMessage(err))
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? 'Edit bed' : 'Add bed'}
      icon="fa-solid fa-bed"
      size="sm"
      disableDismiss={saving}
      footer={
        <ModalActions>
          <Button variant="secondary" size="sm" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" size="sm" type="submit" form="bed-form" loading={saving}>
            {isEdit ? 'Save changes' : 'Add bed'}
          </Button>
        </ModalActions>
      }
    >
      <Form unstyled errors={validation.errors} id="bed-form" onSubmit={handleSubmit} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <FormField label="Ward" htmlFor="bed-ward" required className="sm:col-span-2">
          <WardSelect id="bed-ward" value={wardId} onChange={setWardId} />
        </FormField>

        <FormField label="Bed number" htmlFor="bed-number" required>
          <Input
            id="bed-number"
            value={bedNumber}
            onChange={(e) => setBedNumber(e.target.value)}
            placeholder="B-12"
            autoFocus
          />
        </FormField>

        <FormField label="Status" htmlFor="bed-status" hint="Serviceability, not who is in it">
          <CreatableSelect
            id="bed-status"
            size="md"
            value={status}
            onChange={(value) => setStatus(value as HmsBedStatus)}
            options={Object.entries(BED_STATUS_LABELS).map(([value, label]) => ({ value, label }))}
          />
        </FormField>

        <FormField label="Daily charge" htmlFor="bed-charge" className="sm:col-span-2">
          <Input
            id="bed-charge"
            type="number"
            min={0}
            step="0.01"
            value={dailyCharge}
            onChange={(e) => setDailyCharge(e.target.value)}
          />
        </FormField>

        <FormField label="Notes" htmlFor="bed-notes" className="sm:col-span-2">
          <Textarea
            id="bed-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </FormField>
      </Form>
    </Modal>
  )
}

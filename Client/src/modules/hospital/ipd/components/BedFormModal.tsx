/** Create or edit a bed. Status here is serviceability, not occupancy. */
import { useEffect, useState } from 'react'
import { toast } from 'react-toastify'
import { Modal, ModalActions } from '@shared/components/ui/Modal'
import FormField from '@shared/components/ui/FormField'
import { Input, Select, Textarea } from '@shared/components/ui/Input'
import { Button } from '@shared/components/ui/Button'
import { bedQueries, wardQueries } from '@hospital/ipd/hooks/ipdQueries'
import { BED_STATUS_LABELS, type HmsBed, type HmsBedStatus } from '@hospital/ipd/types'
import { errorMessage } from '@shared/utils/formatters'

interface BedFormModalProps {
  isOpen: boolean
  onClose: () => void
  bed: HmsBed | null
  /** Preselected when adding from a ward's board. */
  defaultWardId?: string
  onSaved?: () => void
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
  const wardsQuery = wardQueries.useList({ limit: 100, is_active: true })
  const wards = wardsQuery.data?.data ?? []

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

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!wardId) {
      toast.error('Choose a ward')
      return
    }
    if (!bedNumber.trim()) {
      toast.error('Bed number is required')
      return
    }

    const charge = Number(dailyCharge)
    if (!Number.isFinite(charge) || charge < 0) {
      toast.error('Daily charge must be zero or more')
      return
    }

    const body: Partial<HmsBed> = {
      ward_id: wardId,
      bed_number: bedNumber.trim(),
      status,
      daily_charge: charge,
      notes: notes.trim() || null,
    }

    try {
      if (bed) {
        await update.mutateAsync({ id: bed.id, body })
        toast.success('Bed updated')
      } else {
        await create.mutateAsync(body)
        toast.success('Bed added')
      }
      onSaved?.()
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
      <form id="bed-form" onSubmit={handleSubmit} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <FormField label="Ward" htmlFor="bed-ward" required className="sm:col-span-2">
          <Select id="bed-ward" value={wardId} onChange={(e) => setWardId(e.target.value)}>
            <option value="">Choose a ward</option>
            {wards.map((ward) => (
              <option key={ward.id} value={ward.id}>
                {ward.name}
              </option>
            ))}
          </Select>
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
          <Select
            id="bed-status"
            value={status}
            onChange={(e) => setStatus(e.target.value as HmsBedStatus)}
          >
            {Object.entries(BED_STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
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
      </form>
    </Modal>
  )
}

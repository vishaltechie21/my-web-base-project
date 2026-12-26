/**
 * Close a stay.
 *
 * The bed frees itself — occupancy is derived from the admission's status, so
 * nothing writes back to `hms_beds`. The outcome field covers the cases a
 * ward actually records: a normal discharge, a patient who left without being
 * discharged, and a death.
 */
import { useEffect, useState } from 'react'
import { toast } from 'react-toastify'
import { Modal, ModalActions } from '@shared/components/ui/Modal'
import FormField from '@shared/components/ui/FormField'
import { Textarea } from '@shared/components/ui/Input'
import { Button } from '@shared/components/ui/Button'
import { useDischargePatient } from '@hospital/ipd/hooks/ipdQueries'
import type { HmsAdmission } from '@hospital/ipd/types'
import { errorMessage, formatDate } from '@shared/utils/formatters'
import { CreatableSelect } from '@shared/components/ui/CreatableSelect';
import { Form } from '@shared/components/ui/FormLayout';

interface DischargeModalProps {
  isOpen: boolean
  onClose: () => void
  admission: HmsAdmission | null
  onDischarged?: () => void
}

const OUTCOMES = [
  { value: 'discharged', label: 'Discharged' },
  { value: 'absconded', label: 'Left without discharge' },
  { value: 'expired', label: 'Expired' },
] as const

export default function DischargeModal({
  isOpen,
  onClose,
  admission,
  onDischarged,
}: DischargeModalProps) {
  const [status, setStatus] = useState<string>('discharged')
  const [diagnosis, setDiagnosis] = useState('')
  const [notes, setNotes] = useState('')

  const discharge = useDischargePatient()

  useEffect(() => {
    if (!isOpen) return
    setStatus('discharged')
    setDiagnosis(admission?.diagnosis ?? '')
    setNotes('')
  }, [isOpen, admission])

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!admission) return

    try {
      await discharge.mutateAsync({
        id: admission.id,
        status,
        ...(diagnosis.trim() ? { diagnosis: diagnosis.trim() } : {}),
        ...(notes.trim() ? { discharge_notes: notes.trim() } : {}),
      })
      toast.success('Stay closed')
      onDischarged?.()
      onClose()
    } catch (err) {
      // A second submit of the same discharge answers 409 rather than
      // overwriting the first one's timestamp.
      toast.error(errorMessage(err))
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Discharge patient"
      subtitle={admission?.patient_name ?? undefined}
      icon="fa-solid fa-door-open"
      size="md"
      disableDismiss={discharge.isPending}
      footer={
        <ModalActions>
          <Button variant="secondary" size="sm" onClick={onClose} disabled={discharge.isPending}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            type="submit"
            form="discharge-form"
            loading={discharge.isPending}
          >
            Confirm discharge
          </Button>
        </ModalActions>
      }
    >
      <Form unstyled id="discharge-form" onSubmit={handleSubmit} className="grid grid-cols-1 gap-3">
        {admission && (
          <div className="rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2">
            <p className="text-sm font-semibold text-neutral-800">
              {admission.admission_no}
              {admission.bed_number ? ` · ${admission.ward_name ?? ''} ${admission.bed_number}` : ''}
            </p>
            <p className="text-xs text-neutral-600">
              Admitted {formatDate(admission.admitted_at)} · {admission.length_of_stay_days} day
              {admission.length_of_stay_days === 1 ? '' : 's'} so far
            </p>
          </div>
        )}

        <FormField label="Outcome" htmlFor="discharge-status" required>
          <CreatableSelect
            id="discharge-status"
            size="md"
            value={status}
            onChange={setStatus}
            options={OUTCOMES.map((outcome) => ({ value: outcome.value, label: outcome.label }))}
          />
        </FormField>

        <FormField label="Final diagnosis" htmlFor="discharge-diagnosis">
          <Textarea
            id="discharge-diagnosis"
            rows={2}
            value={diagnosis}
            onChange={(e) => setDiagnosis(e.target.value)}
          />
        </FormField>

        <FormField label="Discharge notes" htmlFor="discharge-notes">
          <Textarea
            id="discharge-notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Advice, follow-up, medication on discharge"
          />
        </FormField>
      </Form>
    </Modal>
  )
}

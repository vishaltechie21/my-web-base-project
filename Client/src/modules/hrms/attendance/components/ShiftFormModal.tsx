import { useState } from 'react'
import { toast } from 'react-toastify'
import { Form, FormField, FormGrid, Input, Modal } from '@shared/components/ui'
import { FormActions } from '@shared/components/ui/FormActions'
import type { CreateShiftData, WorkingShift } from '@hrms/types'

interface ShiftFormModalProps {
  shift: WorkingShift | null
  /** Every shift, to refuse a second one with the same hours. */
  shifts: WorkingShift[]
  saving: boolean
  onClose: () => void
  onSave: (values: CreateShiftData) => void
}

export default function ShiftFormModal({ shift, shifts, saving, onClose, onSave }: ShiftFormModalProps) {
  const [form, setForm] = useState({
    shift_name: shift?.shift_name ?? '',
    start_time: shift?.start_time.slice(0, 5) ?? '09:00',
    end_time: shift?.end_time.slice(0, 5) ?? '17:00',
    grace_minutes: String(shift?.grace_minutes ?? 15),
  })
  const [errors, setErrors] = useState<Record<string, string>>({})

  const set = (field: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setForm((current) => ({ ...current, [field]: event.target.value }))

  const handleSubmit = () => {
    const grace = Number(form.grace_minutes)
    const next: Record<string, string> = {}
    if (!form.shift_name.trim()) next['shift-name'] = 'Shift name is required'
    if (!form.start_time) next['shift-start'] = 'Start time is required'
    if (!form.end_time) next['shift-end'] = 'End time is required'
    else if (form.start_time === form.end_time) next['shift-end'] = 'Must be different from the start time'
    if (form.grace_minutes === '' || !Number.isInteger(grace) || grace < 0 || grace > 120)
      next['shift-grace'] = 'Enter 0 to 120 minutes'
    setErrors(next)
    if (Object.keys(next).length > 0) return

    const sameHours = shifts.find(
      (other) =>
        other.id !== shift?.id &&
        other.start_time.slice(0, 5) === form.start_time &&
        other.end_time.slice(0, 5) === form.end_time
    )
    if (sameHours) {
      toast.error(`"${sameHours.shift_name}" already has the same start and end time`)
      return
    }

    onSave({
      shift_name: form.shift_name.trim(),
      start_time: form.start_time,
      end_time: form.end_time,
      grace_minutes: grace,
    })
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={shift ? 'Edit shift' : 'New shift'}
      icon="fa-solid fa-business-time"
      disableDismiss={saving}
      footer={
        <FormActions
          formId="shift-form"
          submitLabel={shift ? 'Save changes' : 'Create shift'}
          onCancel={onClose}
          saving={saving}
        />
      }
    >
      <Form id="shift-form" errors={errors} onSubmit={handleSubmit}>
        <FormGrid columns={2}>
          <FormField label="Shift name" htmlFor="shift-name" required>
            <Input
              id="shift-name"
              value={form.shift_name}
              onChange={set('shift_name')}
              placeholder="e.g. Morning shift"
              maxLength={50}
              autoFocus
            />
          </FormField>
          <FormField
            label="Grace (minutes)"
            htmlFor="shift-grace"
            required
            hint="Arriving within this time still counts as on time"
          >
            <Input
              id="shift-grace"
              type="number"
              inputMode="numeric"
              min={0}
              max={120}
              value={form.grace_minutes}
              onChange={set('grace_minutes')}
            />
          </FormField>
          <FormField label="Start time" htmlFor="shift-start" required>
            <Input id="shift-start" type="time" value={form.start_time} onChange={set('start_time')} />
          </FormField>
          <FormField
            label="End time"
            htmlFor="shift-end"
            required
            hint={form.end_time && form.end_time < form.start_time ? 'Night shift: ends on the next day' : undefined}
          >
            <Input id="shift-end" type="time" value={form.end_time} onChange={set('end_time')} />
          </FormField>
        </FormGrid>
      </Form>
    </Modal>
  )
}

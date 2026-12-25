/**
 * Create or edit a ward.
 *
 * Deliberately has no bed count: beds are rows in `hms_beds`, not a number on
 * the ward, because occupancy has to point at a specific bed. Beds are added
 * on the bed board.
 */
import { useEffect, useState } from 'react'
import { toast } from 'react-toastify'
import { Modal, ModalActions } from '@shared/components/ui/Modal'
import FormField from '@shared/components/ui/FormField'
import { Input, Select, Textarea } from '@shared/components/ui/Input'
import { Button } from '@shared/components/ui/Button'
import { departmentQueries } from '@hospital/shared/hooks/hospitalQueries'
import { wardQueries } from '@hospital/ipd/hooks/ipdQueries'
import { WARD_TYPE_LABELS, type HmsWard, type HmsWardType } from '@hospital/ipd/types'
import { errorMessage } from '@shared/utils/formatters'

interface WardFormModalProps {
  isOpen: boolean
  onClose: () => void
  ward: HmsWard | null
  onSaved?: () => void
}

const EMPTY = {
  name: '',
  code: '',
  ward_type: 'general' as HmsWardType,
  floor: '',
  department_id: '',
  nurse_station_phone: '',
  notes: '',
}

export default function WardFormModal({ isOpen, onClose, ward, onSaved }: WardFormModalProps) {
  const [form, setForm] = useState(EMPTY)
  const isEdit = Boolean(ward)

  const departmentsQuery = departmentQueries.useList({ limit: 100 })
  const departments = departmentsQuery.data?.data ?? []

  const create = wardQueries.useCreate()
  const update = wardQueries.useUpdate()
  const saving = create.isPending || update.isPending

  useEffect(() => {
    if (!isOpen) return
    setForm(
      ward
        ? {
            name: ward.name ?? '',
            code: ward.code ?? '',
            ward_type: ward.ward_type ?? 'general',
            floor: ward.floor ?? '',
            department_id: ward.department_id ?? '',
            nurse_station_phone: ward.nurse_station_phone ?? '',
            notes: ward.notes ?? '',
          }
        : EMPTY
    )
  }, [isOpen, ward])

  const set = (key: keyof typeof EMPTY, value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }))

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!form.name.trim()) {
      toast.error('Ward name is required')
      return
    }

    const body: Partial<HmsWard> = {
      name: form.name.trim(),
      code: form.code.trim() || null,
      ward_type: form.ward_type,
      floor: form.floor.trim() || null,
      department_id: form.department_id || null,
      nurse_station_phone: form.nurse_station_phone.trim() || null,
      notes: form.notes.trim() || null,
    }

    try {
      if (ward) {
        await update.mutateAsync({ id: ward.id, body })
        toast.success('Ward updated')
      } else {
        await create.mutateAsync(body)
        toast.success('Ward created')
      }
      onSaved?.()
      onClose()
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? 'Edit ward' : 'New ward'}
      subtitle={isEdit ? ward?.name ?? undefined : 'Wards hold the beds patients are admitted to'}
      icon="fa-solid fa-hospital"
      size="md"
      disableDismiss={saving}
      footer={
        <ModalActions>
          <Button variant="secondary" size="sm" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" size="sm" type="submit" form="ward-form" loading={saving}>
            {isEdit ? 'Save changes' : 'Create ward'}
          </Button>
        </ModalActions>
      }
    >
      <form id="ward-form" onSubmit={handleSubmit} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <FormField label="Ward name" htmlFor="ward-name" required className="sm:col-span-2">
          <Input
            id="ward-name"
            value={form.name}
            onChange={(e) => set('name', e.target.value)}
            placeholder="e.g. General Ward A"
            autoFocus
          />
        </FormField>

        <FormField label="Code" htmlFor="ward-code">
          <Input
            id="ward-code"
            value={form.code}
            onChange={(e) => set('code', e.target.value)}
            placeholder="GW-A"
          />
        </FormField>

        <FormField label="Ward type" htmlFor="ward-type" required>
          <Select
            id="ward-type"
            value={form.ward_type}
            onChange={(e) => set('ward_type', e.target.value)}
          >
            {Object.entries(WARD_TYPE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </FormField>

        <FormField label="Floor" htmlFor="ward-floor">
          <Input
            id="ward-floor"
            value={form.floor}
            onChange={(e) => set('floor', e.target.value)}
            placeholder="2nd floor"
          />
        </FormField>

        <FormField label="Department" htmlFor="ward-department">
          <Select
            id="ward-department"
            value={form.department_id}
            onChange={(e) => set('department_id', e.target.value)}
          >
            <option value="">No department</option>
            {departments.map((department) => (
              <option key={department.id} value={department.id}>
                {department.name}
              </option>
            ))}
          </Select>
        </FormField>

        <FormField label="Nurse station phone" htmlFor="ward-phone" className="sm:col-span-2">
          <Input
            id="ward-phone"
            value={form.nurse_station_phone}
            onChange={(e) => set('nurse_station_phone', e.target.value)}
            placeholder="Extension or direct line"
          />
        </FormField>

        <FormField label="Notes" htmlFor="ward-notes" className="sm:col-span-2">
          <Textarea
            id="ward-notes"
            rows={2}
            value={form.notes}
            onChange={(e) => set('notes', e.target.value)}
          />
        </FormField>
      </form>
    </Modal>
  )
}

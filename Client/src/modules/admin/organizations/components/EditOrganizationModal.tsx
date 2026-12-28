import { useState } from 'react'
import { Button, Form, FormField, FormGrid, Input, Modal, ModalActions, Select } from '@shared/components/ui'
import type { CrmUserProfile } from '@shared/types/user'
import OrganizationPasswordReset from './OrganizationPasswordReset'

type OrganizationEdit = Pick<CrmUserProfile, 'name' | 'email' | 'status'>

/** Name, login email, status and password of an organization. */
export default function EditOrganizationModal({
  organization,
  onClose,
  onUpdate,
}: {
  organization: CrmUserProfile
  onClose: () => void
  onUpdate: (data: OrganizationEdit) => Promise<void>
}) {
  const [form, setForm] = useState<OrganizationEdit>({
    name: organization.name,
    email: organization.email,
    status: organization.status,
  })
  const [saving, setSaving] = useState(false)

  const save = async () => {
    setSaving(true)
    await onUpdate(form)
    onClose()
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Edit Organization"
      subtitle={organization.name}
      closeOnBackdrop={false}
      footer={
        <ModalActions>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="edit-organization-form" loading={saving}>Save Changes</Button>
        </ModalActions>
      }
    >
      <Form id="edit-organization-form" onSubmit={() => void save()}>
        <FormField label="Name" required>
          <Input required value={form.name} onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))} />
        </FormField>
        <FormGrid columns={2}>
          <FormField label="Email" required>
            <Input
              type="email"
              required
              value={form.email}
              onChange={(event) => setForm((prev) => ({ ...prev, email: event.target.value }))}
            />
          </FormField>
          <FormField label="Status">
            <Select
              value={form.status}
              options={[
                { value: 'active', label: 'Active' },
                { value: 'suspended', label: 'Suspended' },
              ]}
              onChange={(event) => setForm((prev) => ({ ...prev, status: event.target.value as CrmUserProfile['status'] }))}
            />
          </FormField>
        </FormGrid>
        <OrganizationPasswordReset organization={organization} />
      </Form>
    </Modal>
  )
}

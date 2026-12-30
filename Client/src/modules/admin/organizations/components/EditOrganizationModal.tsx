import { useState } from 'react'
import { Alert, Button, Form, FormField, FormGrid, Input, Modal, ModalActions, Select } from '@shared/components/ui'
import { useUnsavedChangesPrompt } from '@shared/hooks/useUnsavedChangesPrompt'
import { errorMessage } from '@shared/utils/errorMessage'
import OrganizationPasswordReset from './OrganizationPasswordReset'

export interface OrganizationEdit {
  name: string
  email: string
  status: string
}

/** Name, login email, status and password of an organization. */
export default function EditOrganizationModal({
  organization,
  onClose,
  onUpdate,
}: {
  organization: OrganizationEdit & { id: string }
  onClose: () => void
  /** Throws when the change was refused. */
  onUpdate: (data: OrganizationEdit) => Promise<void>
}) {
  const [form, setForm] = useState<OrganizationEdit>({
    name: organization.name,
    email: organization.email,
    status: organization.status,
  })
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  useUnsavedChangesPrompt({
    active: true,
    message: 'Please save or cancel the organization edit before navigating away.',
    beforeUnload: false,
    source: 'edit-organization',
  })

  const save = async () => {
    setSaving(true)
    setProblem(null)
    try {
      await onUpdate({ ...form, name: form.name.trim(), email: form.email.trim() })
      onClose()
    } catch (error) {
      setProblem(errorMessage(error))
      setSaving(false)
    }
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
        {problem && <Alert>{problem}</Alert>}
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
          <FormField label="Status" hint="A suspended organization cannot sign in.">
            <Select
              value={form.status}
              options={[
                { value: 'active', label: 'Active' },
                { value: 'suspended', label: 'Suspended' },
              ]}
              onChange={(event) => setForm((prev) => ({ ...prev, status: event.target.value }))}
            />
          </FormField>
        </FormGrid>
        <OrganizationPasswordReset organization={{ ...organization, role: 'organization' }} />
      </Form>
    </Modal>
  )
}

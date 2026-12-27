import { useState } from 'react'
import { Button, EmptyState, Modal, ModalActions } from '@shared/components/ui'
import type { CrmUserProfile, CRMFeature, OrganizationPermission } from '@shared/types/user'
import { isHospitalOnly } from '@shared/utils/features'
import { permissionTabs } from '../utils/permissionGroups'
import PermissionChecklist from './PermissionChecklist'

/** What an organization may do inside the modules it has. */
export default function OrganizationPermissionsModal({
  organization,
  onClose,
  onUpdatePermissions,
}: {
  organization: CrmUserProfile
  onClose: () => void
  onUpdatePermissions: (organizationId: string, permissions: OrganizationPermission[]) => Promise<void>
}) {
  const [selected, setSelected] = useState((organization.permissions ?? []) as OrganizationPermission[])
  const [saving, setSaving] = useState(false)
  const features = (organization.features ?? []) as CRMFeature[]
  const tabs = permissionTabs(features, isHospitalOnly(features), { withCrmPages: true })

  const save = async () => {
    setSaving(true)
    await onUpdatePermissions(organization.id, selected)
    onClose()
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Permissions"
      subtitle={organization.name}
      size="xl"
      closeOnBackdrop={false}
      footer={
        <ModalActions>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={saving} disabled={tabs.length === 0} onClick={() => void save()}>Save Permissions</Button>
        </ModalActions>
      }
    >
      {tabs.length > 0 ? (
        <PermissionChecklist tabs={tabs} selected={selected} onChange={setSelected} />
      ) : (
        <EmptyState icon="fa-shield-halved" title="No permissions to set" description="Give the organization a module first, under Features." />
      )}
    </Modal>
  )
}

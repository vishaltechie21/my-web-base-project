import { useState } from 'react'
import { Button, Checkbox, FormSection, Modal, ModalActions } from '@shared/components/ui'
import type { CrmUserProfile, CRMFeature, OrganizationPermission } from '@shared/types/user'
import { FEATURE_DESCRIPTIONS } from '@shared/utils/features'
import { moduleLabel } from '@shared/utils/subscriptionUtils'
import CheckboxCards from './CheckboxCards'

const FEATURES = (Object.entries(FEATURE_DESCRIPTIONS) as Array<[CRMFeature, string]>).map(([key, description]) => ({
  key,
  label: moduleLabel(key),
  description,
}))
const isHr = (key: CRMFeature) => key.includes('hrms')
const GROUPS = [
  { title: 'CRM', icon: 'fas fa-users', items: FEATURES.filter(({ key }) => !isHr(key) && key !== 'hospital') },
  { title: 'HRMS', icon: 'fas fa-user-tie', items: FEATURES.filter(({ key }) => isHr(key)) },
  { title: 'Hospital', icon: 'fas fa-house-medical', items: FEATURES.filter(({ key }) => key === 'hospital') },
]

/** The modules an organization can open. */
export default function OrganizationFeaturesModal({
  organization,
  onClose,
  onUpdateFeatures,
  onUpdatePermissions,
}: {
  organization: CrmUserProfile
  onClose: () => void
  onUpdateFeatures: (organizationId: string, features: CRMFeature[]) => Promise<void>
  onUpdatePermissions: (organizationId: string, permissions: OrganizationPermission[], silent?: boolean) => Promise<void>
}) {
  const permissions = (organization.permissions ?? []) as OrganizationPermission[]
  const [selected, setSelected] = useState((organization.features ?? []) as CRMFeature[])
  const [canExportUnits, setCanExportUnits] = useState(permissions.includes('can_export_units'))
  const [saving, setSaving] = useState(false)

  const save = async () => {
    setSaving(true)
    if (canExportUnits !== permissions.includes('can_export_units')) {
      const rest = permissions.filter((item) => item !== 'can_export_units')
      // Silent, so only the features message is shown.
      await onUpdatePermissions(organization.id, canExportUnits ? [...rest, 'can_export_units'] : rest, true)
    }
    await onUpdateFeatures(organization.id, selected)
    onClose()
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Features"
      subtitle={organization.name}
      size="xl"
      closeOnBackdrop={false}
      footer={
        <ModalActions>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={saving} onClick={() => void save()}>Save Features</Button>
        </ModalActions>
      }
    >
      <div className="flex flex-col gap-4">
        {GROUPS.map(({ title, icon, items }) => (
          <FormSection
            key={title}
            title={title}
            icon={icon}
            actions={
              <span className="text-[11px] text-neutral-500">
                {items.filter(({ key }) => selected.includes(key)).length} of {items.length} selected
              </span>
            }
          >
            <CheckboxCards
              items={items}
              selected={selected}
              onToggle={(key, on) => setSelected((prev) => (on ? [...prev, key] : prev.filter((item) => item !== key)))}
            />
            {title === 'CRM' && (
              <Checkbox
                className="mt-3"
                label="Export units to Excel"
                checked={canExportUnits}
                onChange={(event) => setCanExportUnits(event.target.checked)}
              />
            )}
          </FormSection>
        ))}
      </div>
    </Modal>
  )
}

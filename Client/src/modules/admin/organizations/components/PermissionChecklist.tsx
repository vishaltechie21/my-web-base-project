import { useState } from 'react'
import type { OrganizationPermission } from '@shared/types/user'
import { Checkbox, FormSection, ScrollableTabs } from '@shared/components/ui'
import { PERMISSION_DESCRIPTIONS } from '@shared/utils/permissions'
import { moduleLabel } from '@shared/utils/subscriptionUtils'
import type { PermissionTab, PermissionTabContent } from '../utils/permissionGroups'

interface PermissionChecklistProps {
  tabs: PermissionTabContent[]
  selected: OrganizationPermission[]
  onChange: (permissions: OrganizationPermission[]) => void
}

/** Every permission of the chosen modules, in even columns with one "Select all" per tab. */
export default function PermissionChecklist({ tabs, selected, onChange }: PermissionChecklistProps) {
  const [openKey, setOpenKey] = useState<PermissionTab>()
  const tab = tabs.find((entry) => entry.key === openKey) ?? tabs[0]
  if (!tab) return null

  const set = (permissions: OrganizationPermission[], on: boolean) => {
    const rest = selected.filter((item) => !permissions.includes(item))
    onChange(on ? [...rest, ...permissions] : rest)
  }
  const count = (permissions: OrganizationPermission[]) => permissions.filter((item) => selected.includes(item)).length

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {tabs.length > 1 ? (
          <ScrollableTabs
            sticky={false}
            activeTab={tab.key}
            onChange={setOpenKey}
            tabs={tabs.map(({ key, label, icon }) => ({ key, label, icon }))}
          />
        ) : (
          <span />
        )}
        <Checkbox
          label={`Select all ${tab.label} permissions`}
          checked={count(tab.all) === tab.all.length}
          onChange={(event) => set(tab.all, event.target.checked)}
        />
      </div>
      {tab.groups.map((group) => (
        <FormSection
          key={group.title}
          title={group.title}
          icon={group.icon}
          actions={
            <span className="text-[11px] text-neutral-500">
              {count(group.permissions)} of {group.permissions.length} selected
            </span>
          }
        >
          <div className="grid auto-rows-fr gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {group.permissions.map((permission) => (
              <Checkbox
                key={permission}
                label={moduleLabel(permission)}
                description={PERMISSION_DESCRIPTIONS[permission]}
                checked={selected.includes(permission)}
                onChange={(event) => set([permission], event.target.checked)}
                className="rounded-lg border border-neutral-200 p-2.5 hover:border-primary/50 has-checked:border-primary/40 has-checked:bg-primary/5"
              />
            ))}
          </div>
        </FormSection>
      ))}
    </div>
  )
}

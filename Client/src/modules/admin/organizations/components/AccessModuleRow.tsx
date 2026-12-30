import type { OrganizationPermission } from '@shared/types/user'
import { Button, Checkbox } from '@shared/components/ui'
import { PERMISSION_DESCRIPTIONS } from '@shared/utils/permissions'
import { moduleDescription, moduleIcon, moduleLabel } from '@shared/utils/subscriptionUtils'
import CheckboxCards from './CheckboxCards'
import { comesWithTheRest, isModuleOn, type Access, type AccessModule } from '../utils/accessCatalog'

interface AccessModuleRowProps {
  module: AccessModule
  access: Access
  open: boolean
  /** Shown under the name, for something to know before saving. */
  note?: string
  onOpenChange: (open: boolean) => void
  onModuleChange: (on: boolean) => void
  onPermissionsChange: (permissions: OrganizationPermission[], on: boolean) => void
}

/** One module: a tick for all of it, and its permissions underneath. */
export default function AccessModuleRow({
  module,
  access,
  open,
  note,
  onOpenChange,
  onModuleChange,
  onPermissionsChange,
}: AccessModuleRowProps) {
  const { feature, groups, permissions } = module
  const label = moduleLabel(feature)
  const on = isModuleOn(access, feature)
  const included = comesWithTheRest(access, feature)
  const count = (list: OrganizationPermission[]) => list.filter((item) => access.permissions.includes(item)).length
  const given = count(permissions)
  // While searching only the matches are listed, so one tick for "everything" would be wrong.
  const allListed = groups.reduce((total, group) => total + group.permissions.length, 0) === permissions.length

  return (
    <div className="rounded-lg border border-neutral-200 bg-white">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 p-3">
        <Checkbox
          className="min-w-[12rem] flex-1"
          label={
            <>
              <i className={`${moduleIcon(feature)} mr-1.5 text-primary`} aria-hidden />
              {label}
              {included && <span className="ml-1.5 font-normal text-neutral-400">Included</span>}
            </>
          }
          description={
            <>
              {moduleDescription(feature)}
              {note && <span className="mt-0.5 block font-medium text-warning-dark">{note}</span>}
            </>
          }
          checked={on}
          disabled={included}
          onChange={(event) => onModuleChange(event.target.checked)}
        />
        {on && permissions.length > 0 && (
          <div className="ml-auto flex items-center gap-2">
            <span className="text-[11px] text-neutral-500">
              {given === permissions.length ? 'Full access' : `${given} of ${permissions.length} given`}
            </span>
            <Button
              size="xs"
              variant="secondary"
              icon={open ? 'fas fa-chevron-up' : 'fas fa-chevron-down'}
              aria-expanded={open}
              aria-label={`Permissions of ${label}`}
              onClick={() => onOpenChange(!open)}
            >
              Permissions
            </Button>
          </div>
        )}
      </div>

      {on && open && (
        <div className="flex flex-col gap-4 border-t border-neutral-200 p-3">
          {groups.map((group) => (
            <div key={group.title}>
              {allListed && (
                <Checkbox
                  className="mb-2"
                  label={groups.length > 1 ? group.title : `Everything in ${label}`}
                  checked={count(group.permissions) === group.permissions.length}
                  onChange={(event) => onPermissionsChange(group.permissions, event.target.checked)}
                />
              )}
              <CheckboxCards
                items={group.permissions.map((permission) => ({
                  key: permission,
                  label: moduleLabel(permission),
                  description: PERMISSION_DESCRIPTIONS[permission],
                }))}
                selected={access.permissions}
                onToggle={(permission, checked) => onPermissionsChange([permission], checked)}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

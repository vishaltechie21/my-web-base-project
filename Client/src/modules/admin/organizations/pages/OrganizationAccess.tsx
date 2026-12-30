import { useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'react-toastify'
import type { CRMFeature, OrganizationPermission } from '@shared/types/user'
import Loader from '@shared/components/Loader'
import {
  Alert,
  Button,
  CustomSelect,
  EmptyState,
  FormActions,
  FormField,
  FormGrid,
  FormSection,
  Input,
  PageHeader,
} from '@shared/components/ui'
import { useNavigationGuard } from '@shared/hooks/useNavigationGuard'
import { useUnsavedChangesPrompt } from '@shared/hooks/useUnsavedChangesPrompt'
import { errorMessage } from '@shared/utils/errorMessage'
import { PERMISSION_DESCRIPTIONS } from '@shared/utils/permissions'
import { moduleDescription, moduleLabel } from '@shared/utils/subscriptionUtils'
import AccessModuleRow from '../components/AccessModuleRow'
import {
  ORGANIZATIONS_KEY,
  OrganizationAdminApi,
  useManagedOrganizations,
  type ManagedOrganization,
} from '../api/organizationAdminApi'
import {
  ACCESS_AREAS,
  accessInput,
  accessOf,
  closesOnSave,
  fullAccess,
  isModuleOn,
  withModules,
  withPermissions,
  type AccessModule,
} from '../utils/accessCatalog'

const LIST_PATH = '/superadmin/organizations'

const toOption = ({ id, name, email }: ManagedOrganization) => ({ value: id, label: `${name} (${email})` })

const permissionMatches = (permission: OrganizationPermission, text: string) =>
  `${moduleLabel(permission)} ${PERMISSION_DESCRIPTIONS[permission]}`.toLowerCase().includes(text)

/** The part of a module that matches the search, or nothing. */
function searchModule(module: AccessModule, text: string): AccessModule | null {
  if (!text || `${moduleLabel(module.feature)} ${moduleDescription(module.feature)}`.toLowerCase().includes(text)) {
    return module
  }
  const groups = module.groups
    .map((group) => ({ ...group, permissions: group.permissions.filter((item) => permissionMatches(item, text)) }))
    .filter((group) => group.permissions.length > 0)
  return groups.length > 0 ? { ...module, groups } : null
}

function AccessEditor({ organization, others }: { organization: ManagedOrganization; others: ManagedOrganization[] }) {
  const queryClient = useQueryClient()
  const saved = useMemo(() => accessOf(organization), [organization])
  const [access, setAccess] = useState(saved)
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState<CRMFeature[]>([])
  const [saving, setSaving] = useState(false)

  const input = accessInput(organization, access)
  const dirty = JSON.stringify(input) !== JSON.stringify(accessInput(organization, saved))
  const text = search.trim().toLowerCase()
  const areas = ACCESS_AREAS.map((area) => ({
    ...area,
    modules: area.modules.map((module) => searchModule(module, text)).filter((module) => module !== null),
  })).filter((area) => area.modules.length > 0)

  const save = async () => {
    setSaving(true)
    try {
      const result = await OrganizationAdminApi.updateAccess(organization.id, input)
      queryClient.setQueryData<ManagedOrganization[]>(ORGANIZATIONS_KEY, (list) =>
        list?.map((item) =>
          item.id === organization.id
            ? {
                ...item,
                features: result.features,
                permissions: result.permissions,
                blocked_permissions: result.blockedPermissions,
              }
            : item
        )
      )
      toast.success(`Access saved. ${organization.name} sees it after refreshing the page.`)
      return true
    } catch (error) {
      toast.error(errorMessage(error, 'Access was not saved'))
      return false
    } finally {
      setSaving(false)
    }
  }

  useUnsavedChangesPrompt({
    active: dirty && !saving,
    soft: true,
    source: 'organization-access',
    message: `The access of ${organization.name} is not saved yet.`,
    confirmText: 'Save and leave',
    denyText: 'Discard',
    cancelText: 'Stay',
    onConfirm: save,
    onDeny: () => undefined,
  })

  const copyFrom = (id: string | number) => {
    const source = others.find((item) => item.id === id)
    if (!source) return
    setAccess(accessOf(source))
    toast.info(`Copied from ${source.name}. Check it, then save.`)
  }

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end gap-3 rounded-xl border border-neutral-200 bg-white p-4">
        <FormField label="Find a module or permission" className="min-w-[14rem] flex-1">
          <Input type="search" placeholder="Invoices, export, leaves" value={search} onChange={(event) => setSearch(event.target.value)} />
        </FormField>
        {others.length > 0 && (
          <FormField label="Copy access from" className="min-w-[14rem] flex-1">
            <CustomSelect
              fullWidth
              value=""
              options={others.map(toOption)}
              placeholder="Another organization"
              onChange={copyFrom}
              triggerClassName="rounded-lg"
            />
          </FormField>
        )}
        <Button variant="secondary" size="sm" icon="fas fa-check-double" onClick={() => setAccess(fullAccess())}>
          Give everything
        </Button>
      </div>

      {areas.length === 0 && (
        <EmptyState icon="fa-magnifying-glass" title="Nothing found" description="Try another word." />
      )}

      <div className="flex flex-col gap-5">
        {areas.map((area) => (
          <FormSection
            key={area.title}
            title={area.title}
            icon={area.icon}
            actions={
              !text && (
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-neutral-500">
                    {area.modules.filter((module) => isModuleOn(access, module.feature)).length} of {area.modules.length} on
                  </span>
                  <Button size="xs" variant="ghost" onClick={() => setAccess(withModules(access, area.modules, true))}>
                    All on
                  </Button>
                  <Button size="xs" variant="ghost" onClick={() => setAccess(withModules(access, area.modules, false))}>
                    All off
                  </Button>
                </div>
              )
            }
          >
            {area.modules.map((module) => {
              const { feature } = module
              return (
                <AccessModuleRow
                  key={feature}
                  module={module}
                  access={access}
                  open={text !== '' || open.includes(feature)}
                  note={
                    closesOnSave(organization, access, feature)
                      ? 'The owner opens this today without having it. Saving with this off closes it.'
                      : undefined
                  }
                  onOpenChange={(next) => setOpen(next ? [...open, feature] : open.filter((item) => item !== feature))}
                  onModuleChange={(on) => setAccess(withModules(access, [module], on))}
                  onPermissionsChange={(permissions, on) => setAccess(withPermissions(access, permissions, on))}
                />
              )
            })}
          </FormSection>
        ))}
      </div>

      <FormActions
        sticky
        className="-bottom-6!"
        secondary={dirty ? 'You have changes that are not saved.' : 'A later change of the plan sets the modules again.'}
      >
        <Button variant="secondary" disabled={!dirty || saving} onClick={() => setAccess(saved)}>
          Undo changes
        </Button>
        <Button icon="fas fa-floppy-disk" disabled={!dirty} loading={saving} onClick={() => void save()}>
          Save access
        </Button>
      </FormActions>
    </>
  )
}

/** Gives any organization its modules and permissions, on one page. */
export default function OrganizationAccess() {
  const { id } = useParams<{ id: string }>()
  const { attemptNavigation } = useNavigationGuard()
  const { data: organizations = [], isLoading, error, refetch } = useManagedOrganizations()
  const organization = organizations.find((item) => item.id === id)

  return (
    <div className="mx-auto w-full max-w-7xl">
      <PageHeader
        title="Organization Access"
        subtitle="Tick what an organization can use. Its owner and team get nothing beyond this."
        icon="fas fa-shield-halved"
        onBack={() => void attemptNavigation(LIST_PATH)}
      />

      {isLoading ? (
        <Loader embedded label="Loading organizations..." />
      ) : error ? (
        <Alert
          action={
            <Button size="xs" variant="secondary" onClick={() => void refetch()}>
              Try again
            </Button>
          }
        >
          {errorMessage(error)}
        </Alert>
      ) : (
        <>
          <FormGrid columns={2} className="mb-4">
            <FormField label="Organization">
              <CustomSelect
                fullWidth
                searchable
                value={organization?.id ?? ''}
                options={organizations.map(toOption)}
                placeholder="Choose an organization"
                onChange={(next) => void attemptNavigation(`${LIST_PATH}/${next}/access`)}
                triggerClassName="rounded-lg"
              />
            </FormField>
          </FormGrid>

          {organization ? (
            <AccessEditor
              key={organization.id}
              organization={organization}
              others={organizations.filter((item) => item.id !== organization.id)}
            />
          ) : id ? (
            <Alert>This organization was not found. Choose another one above.</Alert>
          ) : (
            <EmptyState
              icon="fa-building"
              title="Choose an organization"
              description="Its modules and permissions open here."
            />
          )}
        </>
      )}
    </div>
  )
}

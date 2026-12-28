import { useCallback, useEffect, useMemo, useState } from 'react'
import Swal from 'sweetalert2'
import Loader from '@shared/components/Loader'
import { SubscriptionService } from '@admin/subscriptions/api/subscriptionService'
import type {
  OrgSubscription,
  SubscriptionAddonModule,
  SubscriptionDetailsResponse,
  SubscriptionPlanTemplate,
  SubscriptionStatus,
  SubscriptionType,
  UpdateSubscriptionInput,
} from '@shared/types/subscription'
import type { CRMFeature } from '@shared/types/user'
import {
  daysBetween,
  daysRemaining,
  formatCurrency,
  formatDate,
  moduleIcon,
  moduleLabel,
  progressPercent,
} from '@shared/utils/subscriptionUtils'
import {
  Alert,
  Button,
  DataTable,
  FilterBar,
  Form,
  FormField,
  FormFieldSpan,
  FormGrid,
  Input,
  Modal,
  ModalActions,
  PageHeader,
  ScrollableTabs,
  Select,
  StatusBadge,
  Textarea,
  type DataTableColumn,
} from '@shared/components/ui'
import { AddonPicker } from '../components/SubscriptionPickers'

/** Badge colour of the states StatusBadge does not know. */
const STATUS_TONES: Partial<Record<SubscriptionStatus, string>> = { grace: 'amber', expired: 'rose', frozen: 'rose' }

const COLUMNS: DataTableColumn<OrgSubscription>[] = [
  {
    key: 'organization',
    header: 'Organization',
    render: (_, row) => (
      <div className="min-w-0">
        <div className="font-semibold text-neutral-900">{row.organization?.name ?? 'Unknown organization'}</div>
        <div className="truncate text-xs text-neutral-500">{row.organization?.email ?? 'No email'}</div>
      </div>
    ),
  },
  { key: 'plan', header: 'Plan', render: (_, row) => row.plan_template?.name ?? 'Unknown plan' },
  { key: 'subscription_type', header: 'Type', render: (_, row) => subscriptionTypeLabel(row.subscription_type) },
  { key: 'start_date', header: 'Start', render: (_, row) => formatDate(row.start_date) },
  { key: 'end_date', header: 'End', render: (_, row) => formatDate(row.end_date) },
  { key: 'days_left', header: 'Days Left', align: 'right', render: (_, row) => daysRemaining(row.end_date) },
  { key: 'status', header: 'Status', render: (_, row) => <SubscriptionStatusBadge status={row.status} /> },
]

const statusFilters: Array<SubscriptionStatus | 'all'> = ['all', 'active', 'grace', 'expired', 'frozen', 'cancelled']

function statusLabel(status: SubscriptionStatus | 'all'): string {
  return status === 'all' ? 'All' : status.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function subscriptionTypeLabel(type: SubscriptionType): string {
  return type === 'trial' ? 'Trial' : 'Subscription'
}

function toDateInput(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toISOString().slice(0, 10)
}

export default function ClientSubscriptions() {
  const [subscriptions, setSubscriptions] = useState<OrgSubscription[]>([])
  const [plans, setPlans] = useState<SubscriptionPlanTemplate[]>([])
  const [addons, setAddons] = useState<SubscriptionAddonModule[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<SubscriptionStatus | 'all'>('all')
  const [selectedDetails, setSelectedDetails] = useState<SubscriptionDetailsResponse | null>(null)
  const [drawerLoading, setDrawerLoading] = useState(false)
  const [addonPickerOpen, setAddonPickerOpen] = useState(false)
  const [selectedAddonKeys, setSelectedAddonKeys] = useState<CRMFeature[]>([])
  const [editOpen, setEditOpen] = useState(false)
  const [editForm, setEditForm] = useState<UpdateSubscriptionInput>({})

  const loadList = useCallback(async (): Promise<void> => {
    setLoading(true)
    try {
      const [listResult, planRows, addonRows] = await Promise.all([
        SubscriptionService.getAllSubscriptions({ status, search, page_size: 100 }),
        SubscriptionService.getPlanTemplates(true),
        SubscriptionService.getAddonModules(true),
      ])
      setSubscriptions(listResult.data)
      setPlans(planRows)
      setAddons(addonRows)
    } catch (error) {
      await Swal.fire('Error', error instanceof Error ? error.message : 'Failed to load subscriptions', 'error')
    } finally {
      setLoading(false)
    }
  }, [search, status])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadList()
    }, 250)
    return () => window.clearTimeout(timer)
  }, [loadList])

  const selectedSubscription = selectedDetails?.subscription ?? null

  const addonOptions = useMemo(() => {
    if (!selectedSubscription) return []
    const blocked = new Set<CRMFeature>([
      ...selectedSubscription.included_modules,
      ...selectedSubscription.addon_modules,
    ])
    return addons.filter((addon) => addon.is_active && !blocked.has(addon.module_key))
  }, [addons, selectedSubscription])

  async function openDetails(subscription: OrgSubscription): Promise<void> {
    setDrawerLoading(true)
    try {
      const details = await SubscriptionService.getOrgSubscription(subscription.organization_id)
      setSelectedDetails(details)
    } catch (error) {
      await Swal.fire('Error', error instanceof Error ? error.message : 'Failed to load subscription details', 'error')
    } finally {
      setDrawerLoading(false)
    }
  }

  async function refreshSelected(): Promise<void> {
    if (!selectedSubscription) return
    const details = await SubscriptionService.getOrgSubscription(selectedSubscription.organization_id)
    setSelectedDetails(details)
    await loadList()
  }

  async function removeAddon(moduleKey: CRMFeature): Promise<void> {
    if (!selectedSubscription) return
    const result = await Swal.fire({
      title: 'Remove add-on?',
      text: `Remove ${moduleLabel(moduleKey)} from this subscription?`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Remove',
    })
    if (!result.isConfirmed) return
    try {
      await SubscriptionService.removeAddon(selectedSubscription.organization_id, [moduleKey])
      await refreshSelected()
    } catch (error) {
      await Swal.fire('Error', error instanceof Error ? error.message : 'Failed to remove add-on', 'error')
    }
  }

  async function saveAddons(): Promise<void> {
    if (!selectedSubscription || selectedAddonKeys.length === 0) return
    try {
      await SubscriptionService.addAddon(selectedSubscription.organization_id, selectedAddonKeys)
      setAddonPickerOpen(false)
      setSelectedAddonKeys([])
      await refreshSelected()
    } catch (error) {
      await Swal.fire('Error', error instanceof Error ? error.message : 'Failed to add modules', 'error')
    }
  }

  async function renewSubscription(): Promise<void> {
    if (!selectedSubscription) return
    const result = await Swal.fire<{ durationDays: string; graceDays: string }>({
      title: 'Renew Subscription',
      html: `
        <input id="durationDays" class="swal2-input" type="number" min="1" value="30" placeholder="Duration days" />
        <input id="graceDays" class="swal2-input" type="number" min="0" value="${selectedSubscription.grace_period_days}" placeholder="Grace days" />
      `,
      focusConfirm: false,
      showCancelButton: true,
      confirmButtonText: 'Renew',
      preConfirm: () => {
        const durationEl = document.getElementById('durationDays') as HTMLInputElement | null
        const graceEl = document.getElementById('graceDays') as HTMLInputElement | null
        return {
          durationDays: durationEl?.value ?? '30',
          graceDays: graceEl?.value ?? '0',
        }
      },
    })
    if (!result.isConfirmed || !result.value) return
    const durationDays = Number(result.value.durationDays)
    const graceDays = Number(result.value.graceDays)
    if (!Number.isInteger(durationDays) || durationDays <= 0 || !Number.isInteger(graceDays) || graceDays < 0) {
      await Swal.fire('Invalid input', 'Duration must be positive and grace must be zero or greater.', 'warning')
      return
    }
    try {
      await SubscriptionService.updateSubscription(selectedSubscription.organization_id, {
        mode: 'renew',
        duration_days: durationDays,
        grace_period_days: graceDays,
      })
      await refreshSelected()
    } catch (error) {
      await Swal.fire('Error', error instanceof Error ? error.message : 'Failed to renew subscription', 'error')
    }
  }

  async function freezeOrReactivate(): Promise<void> {
    if (!selectedSubscription) return
    const isFrozen = selectedSubscription.status === 'frozen'
    const result = await Swal.fire({
      title: isFrozen ? 'Reactivate organization?' : 'Freeze organization?',
      text: isFrozen ? 'This restores API access for the organization.' : 'This will block API access and deactivate active sessions.',
      icon: isFrozen ? 'question' : 'warning',
      showCancelButton: true,
      confirmButtonText: isFrozen ? 'Reactivate' : 'Freeze',
    })
    if (!result.isConfirmed) return
    try {
      if (isFrozen) {
        await SubscriptionService.reactivateOrg(selectedSubscription.organization_id)
      } else {
        await SubscriptionService.freezeOrg(selectedSubscription.organization_id)
      }
      await refreshSelected()
    } catch (error) {
      await Swal.fire('Error', error instanceof Error ? error.message : 'Action failed', 'error')
    }
  }

  const patchEdit = (patch: UpdateSubscriptionInput) => setEditForm((prev) => ({ ...prev, ...patch }))

  function openEdit(): void {
    if (!selectedSubscription) return
    setEditForm({
      plan_template_id: selectedSubscription.plan_template_id,
      subscription_type: selectedSubscription.subscription_type,
      status: selectedSubscription.status,
      start_date: toDateInput(selectedSubscription.start_date),
      end_date: toDateInput(selectedSubscription.end_date),
      grace_period_days: selectedSubscription.grace_period_days,
      addon_modules: selectedSubscription.addon_modules,
      notes: selectedSubscription.notes,
      max_users: selectedSubscription.max_users,
    })
    setEditOpen(true)
  }

  async function saveEdit(): Promise<void> {
    if (!selectedSubscription) return
    try {
      await SubscriptionService.updateSubscription(selectedSubscription.organization_id, editForm)
      setEditOpen(false)
      await refreshSelected()
    } catch (error) {
      await Swal.fire('Error', error instanceof Error ? error.message : 'Failed to update subscription', 'error')
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4">
      <PageHeader
        title="Subscriptions"
        subtitle="Plans, renewals, add-ons and expiry of every organization."
        icon="fas fa-credit-card"
        actions={
          <Button to="/subscriptions/create" size="sm" icon="fas fa-plus">
            Create Subscription
          </Button>
        }
      />

      <ScrollableTabs
        sticky={false}
        tabs={statusFilters.map((key) => ({ key, label: statusLabel(key) }))}
        activeTab={status}
        onChange={setStatus}
      />
      <div>
        <FilterBar searchValue={search} onSearchChange={setSearch} searchPlaceholder="Search organization or email" />
        <DataTable
          data={subscriptions}
          columns={COLUMNS}
          loading={loading}
          showSearch={false}
          defaultItemsPerPage={20}
          emptyTitle="No subscriptions found"
          onRowClick={(row) => void openDetails(row)}
        />
      </div>

      {selectedDetails && selectedSubscription && (
        <Modal
          isOpen
          onClose={() => setSelectedDetails(null)}
          // Escape belongs to the popup on top.
          disableDismiss={addonPickerOpen || editOpen}
          title={selectedSubscription.organization?.name ?? 'Subscription details'}
          subtitle={selectedSubscription.organization?.email}
          size="xl"
        >
          {drawerLoading ? <Loader embedded label="Loading subscription..." /> : (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" icon="fas fa-rotate" onClick={() => void renewSubscription()}>Renew</Button>
                  <Button size="sm" variant="secondary" icon="fas fa-pen" onClick={openEdit}>Edit</Button>
                  <Button size="sm" variant="secondary" icon="fas fa-plus" onClick={() => setAddonPickerOpen(true)}>Add Modules</Button>
                  <Button
                    size="sm"
                    className="ml-auto"
                    variant={selectedSubscription.status === 'frozen' ? 'secondary' : 'danger'}
                    icon={`fas ${selectedSubscription.status === 'frozen' ? 'fa-unlock' : 'fa-lock'}`}
                    onClick={() => void freezeOrReactivate()}
                  >
                    {selectedSubscription.status === 'frozen' ? 'Reactivate' : 'Freeze'}
                  </Button>
                </div>

                <div className="rounded-lg border border-neutral-200 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-neutral-900">{selectedSubscription.plan_template?.name ?? 'Unknown plan'}</span>
                    <SubscriptionStatusBadge status={selectedSubscription.status} />
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3">
                    <InfoItem label="Type" value={subscriptionTypeLabel(selectedSubscription.subscription_type)} />
                    <InfoItem label="Price" value={formatCurrency(selectedSubscription.total_price)} />
                    <InfoItem
                      label="Users"
                      value={
                        selectedSubscription.max_users === 0
                          ? (selectedSubscription.plan_template?.max_users === 0 ? 'Unlimited' : `${selectedSubscription.plan_template?.max_users ?? 0} (plan limit)`)
                          : `${selectedSubscription.max_users} (custom)`
                      }
                    />
                    <InfoItem label="Start" value={formatDate(selectedSubscription.start_date)} />
                    <InfoItem label="End" value={formatDate(selectedSubscription.end_date)} />
                    <InfoItem label="Grace End" value={formatDate(selectedSubscription.grace_end_date)} />
                  </div>
                  <div className="mt-3 h-1.5 rounded-full bg-neutral-100">
                    <div className="h-1.5 rounded-full bg-primary" style={{ width: `${progressPercent(selectedSubscription.start_date, selectedSubscription.end_date)}%` }} />
                  </div>
                  <div className="mt-1.5 flex justify-between text-xs text-neutral-500">
                    <span>{daysBetween(selectedSubscription.start_date, selectedSubscription.end_date)} days in total</span>
                    <span>{daysRemaining(selectedSubscription.end_date)} days left</span>
                  </div>
                </div>

                <ModuleSection title="Included Modules" modules={selectedSubscription.included_modules} />
                <ModuleSection title="Add-on Modules" modules={selectedSubscription.addon_modules} onRemove={removeAddon} />

                <div className="rounded-lg border border-neutral-200 p-4">
                  <h3 className="text-sm font-semibold text-neutral-900">Pending Requests</h3>
                  <div className="mt-3 space-y-2">
                    {(selectedDetails.requests ?? []).filter((request) => request.status === 'pending').length === 0 ? <p className="text-sm text-neutral-500">No pending requests.</p> : (selectedDetails.requests ?? []).filter((request) => request.status === 'pending').map((request) => (
                      <div key={request.id} className="rounded-lg bg-warning/10 p-3 text-sm text-neutral-700">
                        <div className="font-semibold">{request.request_type.replace(/_/g, ' ')}</div>
                        <div>{request.message}</div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-lg border border-neutral-200 p-4">
                  <h3 className="text-sm font-semibold text-neutral-900">History Timeline</h3>
                  <div className="mt-3 max-h-80 space-y-3 overflow-y-auto">
                    {selectedDetails.history.length === 0 ? <p className="text-sm text-neutral-500">No history yet.</p> : selectedDetails.history.map((item) => (
                      <div key={item.id} className="border-l-2 border-primary/30 pl-3">
                        <div className="text-sm font-semibold text-neutral-900">{item.action.replace(/_/g, ' ')}</div>
                        <div className="text-xs text-neutral-500">{formatDate(item.created_at)}{item.notes ? ` - ${item.notes}` : ''}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
          )}
        </Modal>
      )}

      {selectedSubscription && (
        <Modal
          isOpen={addonPickerOpen}
          onClose={() => setAddonPickerOpen(false)}
          title="Add Modules"
          size="lg"
          footer={
            <ModalActions>
              <Button variant="secondary" onClick={() => setAddonPickerOpen(false)}>Cancel</Button>
              <Button disabled={selectedAddonKeys.length === 0} onClick={() => void saveAddons()}>Add Selected</Button>
            </ModalActions>
          }
        >
          {addonOptions.length === 0 ? (
            <Alert tone="info">This organization already has every module.</Alert>
          ) : (
            <AddonPicker
              addons={addonOptions}
              selected={selectedAddonKeys}
              onToggle={(key) => setSelectedAddonKeys((prev) => (prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]))}
            />
          )}
        </Modal>
      )}

      {selectedSubscription && (
        <Modal
          isOpen={editOpen}
          onClose={() => setEditOpen(false)}
          title="Edit Subscription"
          size="md"
          footer={
            <ModalActions>
              <Button variant="secondary" onClick={() => setEditOpen(false)}>Cancel</Button>
              <Button type="submit" form="subscription-form">Save Changes</Button>
            </ModalActions>
          }
        >
          <Form id="subscription-form" onSubmit={() => void saveEdit()}>
            <FormGrid columns={2}>
              <FormFieldSpan>
                <FormField label="Plan">
                  <Select
                    value={editForm.plan_template_id ?? ''}
                    options={plans
                      .filter((plan) => plan.is_active || plan.id === selectedSubscription.plan_template_id)
                      .map((plan) => ({ value: plan.id, label: plan.name }))}
                    onChange={(event) => patchEdit({ plan_template_id: event.target.value })}
                  />
                </FormField>
              </FormFieldSpan>
              <FormField label="Type">
                <Select
                  value={editForm.subscription_type ?? 'subscription'}
                  options={[{ value: 'trial', label: 'Trial' }, { value: 'subscription', label: 'Subscription' }]}
                  onChange={(event) => patchEdit({ subscription_type: event.target.value as SubscriptionType })}
                />
              </FormField>
              <FormField label="Status">
                <Select
                  value={editForm.status ?? 'active'}
                  options={statusFilters.filter((item) => item !== 'all').map((item) => ({ value: item, label: statusLabel(item) }))}
                  onChange={(event) => patchEdit({ status: event.target.value as SubscriptionStatus })}
                />
              </FormField>
              <FormField label="Start date">
                <Input type="date" value={editForm.start_date ?? ''} onChange={(event) => patchEdit({ start_date: event.target.value })} />
              </FormField>
              <FormField label="End date">
                <Input type="date" value={editForm.end_date ?? ''} onChange={(event) => patchEdit({ end_date: event.target.value })} />
              </FormField>
              <FormField label="Grace period (days)">
                <Input type="number" min={0} value={editForm.grace_period_days ?? 0} onChange={(event) => patchEdit({ grace_period_days: Number(event.target.value) })} />
              </FormField>
              <FormField
                label="Maximum users"
                hint={`0 uses the plan limit (${selectedSubscription.plan_template?.max_users === 0 ? 'unlimited' : selectedSubscription.plan_template?.max_users ?? 0}).`}
              >
                <Input type="number" min={0} value={editForm.max_users ?? 0} onChange={(event) => patchEdit({ max_users: Number(event.target.value) })} />
              </FormField>
              <FormFieldSpan>
                <FormField label="Notes">
                  <Textarea value={editForm.notes ?? ''} onChange={(event) => patchEdit({ notes: event.target.value })} />
                </FormField>
              </FormFieldSpan>
            </FormGrid>
          </Form>
        </Modal>
      )}
    </div>
  )
}

function SubscriptionStatusBadge({ status }: { status: SubscriptionStatus }) {
  return <StatusBadge status={status} tone={STATUS_TONES[status]} label={statusLabel(status)} />
}

function ModuleSection({ title, modules, onRemove }: { title: string; modules: CRMFeature[]; onRemove?: (moduleKey: CRMFeature) => Promise<void> }) {
  return (
    <div className="rounded-lg border border-neutral-200 p-4">
      <h3 className="text-sm font-semibold text-neutral-900">{title}</h3>
      <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2">
        {modules.length === 0 ? <p className="text-sm text-neutral-500">None.</p> : modules.map((moduleKey) => (
          <div key={moduleKey} className="flex items-center justify-between gap-3 rounded-lg bg-neutral-50 px-3 py-2">
            <span className="text-sm font-semibold text-neutral-800"><i className={`${moduleIcon(moduleKey)} mr-2 text-primary`} />{moduleLabel(moduleKey)}</span>
            {onRemove && <button onClick={() => void onRemove(moduleKey)} className="rounded-md p-1 text-neutral-400 hover:bg-white hover:text-error" title="Remove"><i className="fas fa-times" /></button>}
          </div>
        ))}
      </div>
    </div>
  )
}

function InfoItem({ label, value }: { label: string; value: string }) {
  return <div className="rounded-lg bg-neutral-50 p-3"><div className="text-xs font-semibold uppercase tracking-wide text-neutral-500">{label}</div><div className="mt-1 font-semibold text-neutral-900">{value}</div></div>
}

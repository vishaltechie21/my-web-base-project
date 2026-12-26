import { useCallback, useEffect, useMemo, useState } from 'react'
import Swal from 'sweetalert2'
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
  statusBadgeClass,
  subscriptionTypeBadgeClass,
} from '@shared/utils/subscriptionUtils'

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

  const stats = useMemo(() => {
    const statusCounts = subscriptions.reduce<Record<SubscriptionStatus, number>>((counts, subscription) => {
      counts[subscription.status] += 1
      return counts
    }, { active: 0, expired: 0, grace: 0, frozen: 0, cancelled: 0 })
    return {
      total: subscriptions.length,
      active: statusCounts.active,
      trial: subscriptions.filter((subscription) => subscription.subscription_type === 'trial').length,
      problem: statusCounts.expired + statusCounts.grace + statusCounts.frozen,
    }
  }, [subscriptions])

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

  async function saveEdit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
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
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-primary text-white shadow-sm">
            <i className="fas fa-users-viewfinder text-lg" />
          </div>
          <div>
            <h1 className="text-3xl font-bold text-neutral-900">Organization Subscriptions</h1>
            <p className="text-sm text-neutral-500">Manage organization access, renewals, add-ons, and expiry state.</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <StatCard icon="fas fa-building" label="Organizations" value={stats.total} />
        <StatCard icon="fas fa-check-circle" label="Active" value={stats.active} tone="success" />
        <StatCard icon="fas fa-flask" label="Trials" value={stats.trial} tone="primary" />
        <StatCard icon="fas fa-triangle-exclamation" label="Needs attention" value={stats.problem} tone="warning" />
      </div>

      <div className="rounded-lg bg-white shadow-sm ring-1 ring-neutral-200">
        <div className="flex flex-col gap-3 border-b border-neutral-100 p-4 md:flex-row md:items-center md:justify-between">
          <div className="relative max-w-md flex-1">
            <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search organization or email" className="w-full rounded-lg border border-neutral-200 py-2 pl-10 pr-3 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20" />
          </div>
          <div className="flex flex-wrap gap-2">
            {statusFilters.map((item) => (
              <button key={item} onClick={() => setStatus(item)} className={`rounded-lg px-3 py-2 text-xs font-bold ${status === item ? 'bg-primary text-white' : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'}`}>
                {statusLabel(item)}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-neutral-50 text-xs uppercase tracking-wide text-neutral-500">
              <tr>
                <th className="px-5 py-3">Organization</th>
                <th className="px-5 py-3">Plan</th>
                <th className="px-5 py-3">Type</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Start</th>
                <th className="px-5 py-3">End</th>
                <th className="px-5 py-3">Days Left</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {loading ? [1, 2, 3, 4].map((item) => (
                <tr key={item} className="animate-pulse"><td colSpan={7} className="px-5 py-5"><div className="h-4 rounded bg-neutral-100" /></td></tr>
              )) : subscriptions.length === 0 ? (
                <tr><td colSpan={7} className="px-5 py-12 text-center text-neutral-500">No organization subscriptions found.</td></tr>
              ) : subscriptions.map((subscription) => (
                <tr key={subscription.id} onClick={() => void openDetails(subscription)} className="cursor-pointer hover:bg-neutral-50">
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary-700">
                        {subscription.organization?.name?.charAt(0) ?? '?'}
                      </div>
                      <div>
                        <div className="font-semibold text-neutral-900">{subscription.organization?.name ?? 'Unknown organization'}</div>
                        <div className="text-xs text-neutral-500">{subscription.organization?.email ?? 'No email'}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-4 text-sm font-semibold text-neutral-800">{subscription.plan_template?.name ?? 'Unknown plan'}</td>
                  <td className="px-5 py-4"><span className={`rounded-full px-2 py-1 text-xs font-bold ${subscriptionTypeBadgeClass(subscription.subscription_type)}`}>{subscriptionTypeLabel(subscription.subscription_type)}</span></td>
                  <td className="px-5 py-4"><span className={`rounded-full px-2 py-1 text-xs font-bold ${statusBadgeClass(subscription.status)}`}>{statusLabel(subscription.status)}</span></td>
                  <td className="px-5 py-4 text-sm text-neutral-600">{formatDate(subscription.start_date)}</td>
                  <td className="px-5 py-4 text-sm text-neutral-600">{formatDate(subscription.end_date)}</td>
                  <td className="px-5 py-4 text-sm font-semibold text-neutral-800">{daysRemaining(subscription.end_date)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {selectedDetails && selectedSubscription && (
        <div className="fixed inset-0 z-[100] flex justify-end bg-black/30">
          <aside className="h-full w-full max-w-2xl overflow-y-auto bg-white shadow-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-neutral-100 bg-white p-5">
              <div>
                <h2 className="text-xl font-bold text-neutral-900">{selectedSubscription.organization?.name ?? 'Subscription details'}</h2>
                <p className="text-sm text-neutral-500">{selectedSubscription.organization?.email}</p>
              </div>
              <button onClick={() => setSelectedDetails(null)} className="rounded-lg p-2 text-neutral-400 hover:bg-neutral-50">
                <i className="fas fa-times" />
              </button>
            </div>

            {drawerLoading ? <div className="p-6 text-neutral-500">Loading...</div> : (
              <div className="space-y-6 p-5">
                <div className="rounded-lg border border-neutral-200 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-lg font-bold text-neutral-900">{selectedSubscription.plan_template?.name ?? 'Unknown plan'}</span>
                        <span className={`rounded-full px-2 py-1 text-xs font-bold ${subscriptionTypeBadgeClass(selectedSubscription.subscription_type)}`}>{subscriptionTypeLabel(selectedSubscription.subscription_type)}</span>
                        <span className={`rounded-full px-2 py-1 text-xs font-bold ${statusBadgeClass(selectedSubscription.status)}`}>{statusLabel(selectedSubscription.status)}</span>
                      </div>
                      <p className="mt-1 text-sm text-neutral-500">{formatDate(selectedSubscription.start_date)} to {formatDate(selectedSubscription.end_date)}</p>
                    </div>
                    <div className="text-right">
                      <div className="text-lg font-bold text-neutral-900">{formatCurrency(selectedSubscription.total_price)}</div>
                      <div className="text-xs text-neutral-500">Total subscription value</div>
                      <div className="mt-1 text-sm font-semibold text-neutral-700">
                        <i className="fas fa-users mr-1 text-primary" />
                        {selectedSubscription.max_users === 0
                          ? (selectedSubscription.plan_template?.max_users === 0 ? 'Unlimited users' : `${selectedSubscription.plan_template?.max_users ?? 0} users (plan default)`)
                          : `${selectedSubscription.max_users} users (custom)`}
                      </div>
                    </div>
                  </div>
                  <div className="mt-4 h-2 rounded-full bg-neutral-100">
                    <div className="h-2 rounded-full bg-primary" style={{ width: `${progressPercent(selectedSubscription.start_date, selectedSubscription.end_date)}%` }} />
                  </div>
                  <div className="mt-2 flex justify-between text-xs text-neutral-500">
                    <span>{daysBetween(selectedSubscription.start_date, selectedSubscription.end_date)} days total</span>
                    <span>{daysRemaining(selectedSubscription.end_date)} days left</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <button onClick={renewSubscription} className="rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-white hover:bg-primary-dark"><i className="fas fa-rotate mr-2" />Renew</button>
                  <button onClick={openEdit} className="rounded-lg border border-neutral-200 px-4 py-3 text-sm font-semibold text-neutral-700 hover:bg-neutral-50"><i className="fas fa-edit mr-2" />Edit Subscription</button>
                  <button onClick={() => setAddonPickerOpen(true)} className="rounded-lg border border-neutral-200 px-4 py-3 text-sm font-semibold text-neutral-700 hover:bg-neutral-50"><i className="fas fa-plus mr-2" />Add Add-ons</button>
                  <button onClick={freezeOrReactivate} className={`rounded-lg px-4 py-3 text-sm font-semibold ${selectedSubscription.status === 'frozen' ? 'bg-success text-white' : 'bg-error text-white'}`}>
                    <i className={`fas ${selectedSubscription.status === 'frozen' ? 'fa-unlock' : 'fa-lock'} mr-2`} />
                    {selectedSubscription.status === 'frozen' ? 'Reactivate' : 'Freeze Account'}
                  </button>
                </div>

                <ModuleSection title="Included Modules" modules={selectedSubscription.included_modules} />
                <ModuleSection title="Add-on Modules" modules={selectedSubscription.addon_modules} onRemove={removeAddon} />

                <div className="rounded-lg border border-neutral-200 p-4">
                  <h3 className="font-bold text-neutral-900">Dates</h3>
                  <div className="mt-3 grid grid-cols-1 gap-3 text-sm md:grid-cols-3">
                    <InfoItem label="Start" value={formatDate(selectedSubscription.start_date)} />
                    <InfoItem label="End" value={formatDate(selectedSubscription.end_date)} />
                    <InfoItem label="Grace End" value={formatDate(selectedSubscription.grace_end_date)} />
                  </div>
                </div>

                <div className="rounded-lg border border-neutral-200 p-4">
                  <h3 className="font-bold text-neutral-900">Pending Requests</h3>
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
                  <h3 className="font-bold text-neutral-900">History Timeline</h3>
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
          </aside>
        </div>
      )}

      {addonPickerOpen && selectedSubscription && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-2xl rounded-lg bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-neutral-100 p-5">
              <h2 className="text-xl font-bold text-neutral-900">Add Modules</h2>
              <button onClick={() => setAddonPickerOpen(false)} className="rounded-lg p-2 text-neutral-400 hover:bg-neutral-50"><i className="fas fa-times" /></button>
            </div>
            <div className="max-h-[60vh] overflow-y-auto p-5">
              {addonOptions.length === 0 ? <p className="text-sm text-neutral-500">No available add-ons for this plan.</p> : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {addonOptions.map((addon) => (
                    <label key={addon.id} className="flex cursor-pointer items-start gap-3 rounded-lg border border-neutral-200 p-3 hover:border-primary/40 hover:bg-primary/5">
                      <input type="checkbox" checked={selectedAddonKeys.includes(addon.module_key)} onChange={(event) => setSelectedAddonKeys((prev) => event.target.checked ? [...prev, addon.module_key] : prev.filter((key) => key !== addon.module_key))} className="mt-1 h-4 w-4 rounded border-neutral-300 text-primary focus:ring-primary" />
                      <span>
                        <span className="block text-sm font-semibold text-neutral-800"><i className={`${addon.icon ?? moduleIcon(addon.module_key)} mr-2 text-primary`} />{addon.display_name}</span>
                        <span className="text-xs text-neutral-500">{formatCurrency(addon.price)}</span>
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </div>
            <div className="flex justify-end gap-3 border-t border-neutral-100 p-5">
              <button onClick={() => setAddonPickerOpen(false)} className="rounded-lg border border-neutral-200 px-4 py-2 text-sm font-semibold text-neutral-700 hover:bg-neutral-50">Cancel</button>
              <button onClick={() => void saveAddons()} disabled={selectedAddonKeys.length === 0} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark disabled:opacity-60">Add Selected</button>
            </div>
          </div>
        </div>
      )}

      {editOpen && selectedSubscription && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={saveEdit} className="w-full max-w-xl rounded-lg bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-neutral-100 p-5">
              <h2 className="text-xl font-bold text-neutral-900">Edit Subscription</h2>
              <button type="button" onClick={() => setEditOpen(false)} className="rounded-lg p-2 text-neutral-400 hover:bg-neutral-50"><i className="fas fa-times" /></button>
            </div>
            <div className="space-y-4 p-5">
              <label className="space-y-1 text-sm font-semibold text-neutral-700">
                <span>Plan</span>
                <select value={editForm.plan_template_id ?? ''} onChange={(event) => setEditForm((prev) => ({ ...prev, plan_template_id: event.target.value }))} className="w-full rounded-lg border border-neutral-200 px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20">
                  {plans.filter((plan) => plan.is_active || plan.id === selectedSubscription.plan_template_id).map((plan) => <option key={plan.id} value={plan.id}>{plan.name}</option>)}
                </select>
              </label>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <label className="space-y-1 text-sm font-semibold text-neutral-700"><span>Type</span><select value={editForm.subscription_type ?? 'subscription'} onChange={(event) => setEditForm((prev) => ({ ...prev, subscription_type: event.target.value as SubscriptionType }))} className="w-full rounded-lg border border-neutral-200 px-3 py-2"><option value="trial">Trial</option><option value="subscription">Subscription</option></select></label>
                <label className="space-y-1 text-sm font-semibold text-neutral-700"><span>Status</span><select value={editForm.status ?? 'active'} onChange={(event) => setEditForm((prev) => ({ ...prev, status: event.target.value as SubscriptionStatus }))} className="w-full rounded-lg border border-neutral-200 px-3 py-2">{statusFilters.filter((item): item is SubscriptionStatus => item !== 'all').map((item) => <option key={item} value={item}>{statusLabel(item)}</option>)}</select></label>
                <label className="space-y-1 text-sm font-semibold text-neutral-700"><span>Start date</span><input type="date" value={editForm.start_date ?? ''} onChange={(event) => setEditForm((prev) => ({ ...prev, start_date: event.target.value }))} className="w-full rounded-lg border border-neutral-200 px-3 py-2" /></label>
                <label className="space-y-1 text-sm font-semibold text-neutral-700"><span>End date</span><input type="date" value={editForm.end_date ?? ''} onChange={(event) => setEditForm((prev) => ({ ...prev, end_date: event.target.value }))} className="w-full rounded-lg border border-neutral-200 px-3 py-2" /></label>
                <label className="space-y-1 text-sm font-semibold text-neutral-700"><span>Grace days</span><input type="number" min={0} value={editForm.grace_period_days ?? 0} onChange={(event) => setEditForm((prev) => ({ ...prev, grace_period_days: Number(event.target.value) }))} className="w-full rounded-lg border border-neutral-200 px-3 py-2" /></label>
                <label className="space-y-1 text-sm font-semibold text-neutral-700">
                  <span>Max users</span>
                  <input
                    type="number"
                    min={0}
                    value={editForm.max_users ?? 0}
                    onChange={(event) => setEditForm((prev) => ({ ...prev, max_users: Number(event.target.value) }))}
                    className="w-full rounded-lg border border-neutral-200 px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                  <span className="text-xs font-normal text-neutral-400">
                    0 = plan default ({selectedSubscription.plan_template?.max_users === 0 ? 'Unlimited' : `${selectedSubscription.plan_template?.max_users ?? 0}`})
                  </span>
                </label>
              </div>
              <label className="space-y-1 text-sm font-semibold text-neutral-700"><span>Notes</span><textarea value={editForm.notes ?? ''} onChange={(event) => setEditForm((prev) => ({ ...prev, notes: event.target.value }))} rows={3} className="w-full rounded-lg border border-neutral-200 px-3 py-2" /></label>
            </div>
            <div className="flex justify-end gap-3 border-t border-neutral-100 p-5">
              <button type="button" onClick={() => setEditOpen(false)} className="rounded-lg border border-neutral-200 px-4 py-2 text-sm font-semibold text-neutral-700 hover:bg-neutral-50">Cancel</button>
              <button className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark">Save Changes</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

function StatCard({ icon, label, value, tone = 'neutral' }: { icon: string; label: string; value: number; tone?: 'neutral' | 'success' | 'warning' | 'primary' }) {
  const toneClass = tone === 'success' ? 'text-success bg-success/10' : tone === 'warning' ? 'text-warning bg-warning/10' : tone === 'primary' ? 'text-primary-700 bg-primary/10' : 'text-neutral-600 bg-neutral-100'
  return (
    <div className="rounded-lg bg-white p-4 shadow-sm ring-1 ring-neutral-200">
      <div className="flex items-center gap-3">
        <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${toneClass}`}><i className={icon} /></div>
        <div>
          <div className="text-xs font-semibold uppercase tracking-wide text-neutral-500">{label}</div>
          <div className="text-2xl font-bold text-neutral-900">{value}</div>
        </div>
      </div>
    </div>
  )
}

function ModuleSection({ title, modules, onRemove }: { title: string; modules: CRMFeature[]; onRemove?: (moduleKey: CRMFeature) => Promise<void> }) {
  return (
    <div className="rounded-lg border border-neutral-200 p-4">
      <h3 className="font-bold text-neutral-900">{title}</h3>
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

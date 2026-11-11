import { useEffect, useMemo, useState, type FormEvent } from 'react'
import Swal from 'sweetalert2'
import { SubscriptionService } from '@admin/subscriptions/api/subscriptionService'
import type {
  CreateSubscriptionRequestInput,
  OrgSubscriptionRequest,
  SubscriptionAddonModule,
  SubscriptionDetailsResponse,
  SubscriptionPlanTemplate,
  SubscriptionRequestType,
} from '@shared/types/subscription'
import type { CRMFeature } from '@shared/types/user'
import {
  daysRemaining,
  formatCurrency,
  formatDate,
  moduleDescription,
  moduleIcon,
  moduleLabel,
  requestStatusBadgeClass,
  statusBadgeClass,
  subscriptionTypeBadgeClass,
} from '@shared/utils/subscriptionUtils'

interface RequestFormState {
  requestType: SubscriptionRequestType
  planTemplateId: string
  moduleKeys: CRMFeature[]
  message: string
}

const requestTypes: SubscriptionRequestType[] = ['upgrade', 'downgrade', 'add_module', 'remove_module', 'renew', 'custom']

const defaultRequestForm: RequestFormState = {
  requestType: 'upgrade',
  planTemplateId: '',
  moduleKeys: [],
  message: '',
}

function requestTypeLabel(value: string): string {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
}

export default function MySubscription() {
  const [details, setDetails] = useState<SubscriptionDetailsResponse | null>(null)
  const [requests, setRequests] = useState<OrgSubscriptionRequest[]>([])
  const [plans, setPlans] = useState<SubscriptionPlanTemplate[]>([])
  const [addons, setAddons] = useState<SubscriptionAddonModule[]>([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [form, setForm] = useState<RequestFormState>(defaultRequestForm)

  async function loadPage(): Promise<void> {
    setLoading(true)
    try {
      const [subscriptionDetails, requestRows, planRows, addonRows] = await Promise.all([
        SubscriptionService.getMySubscription(),
        SubscriptionService.getMyRequests(),
        SubscriptionService.getPlanTemplates(false),
        SubscriptionService.getAddonModules(false),
      ])
      setDetails(subscriptionDetails)
      setRequests(requestRows)
      setPlans(planRows)
      setAddons(addonRows)
    } catch (error) {
      await Swal.fire('Error', error instanceof Error ? error.message : 'Failed to load subscription', 'error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadPage()
  }, [])

  const subscription = details?.subscription ?? null

  const moduleOptions = useMemo(() => {
    if (!subscription) return []
    if (form.requestType === 'remove_module') {
      const removable = new Set<CRMFeature>(subscription.addon_modules)
      return addons.filter((addon) => removable.has(addon.module_key))
    }
    const activeModules = new Set<CRMFeature>(subscription.effective_modules)
    return addons.filter((addon) => addon.is_active && !activeModules.has(addon.module_key))
  }, [addons, form.requestType, subscription])

  const currentPlanId = subscription?.plan_template_id ?? ''
  const planOptions = plans.filter((plan) => plan.id !== currentPlanId)

  const addonPriceMap = useMemo(
    () => new Map(addons.map((addon) => [addon.module_key, addon.price])),
    [addons]
  )

  const planTotalPrice = (plan: SubscriptionPlanTemplate) => {
    const addonSum = plan.included_modules.reduce(
      (sum, moduleKey) => sum + (addonPriceMap.get(moduleKey) ?? 0),
      0
    )
    return plan.base_price + addonSum
  }

  function toggleModule(moduleKey: CRMFeature): void {
    setForm((current) => ({
      ...current,
      moduleKeys: current.moduleKeys.includes(moduleKey)
        ? current.moduleKeys.filter((key) => key !== moduleKey)
        : [...current.moduleKeys, moduleKey],
    }))
  }

  function updateRequestType(requestType: SubscriptionRequestType): void {
    setForm((current) => ({ ...current, requestType, planTemplateId: '', moduleKeys: [] }))
  }

  function validateRequest(): string | null {
    if (!subscription) return 'Subscription is not available.'
    if (form.message.trim().length < 5) return 'Please include a short message for the admin.'
    if ((form.requestType === 'upgrade' || form.requestType === 'downgrade') && !form.planTemplateId) {
      return 'Choose the requested plan.'
    }
    if ((form.requestType === 'add_module' || form.requestType === 'remove_module') && form.moduleKeys.length === 0) {
      return 'Choose at least one module.'
    }
    return null
  }

  async function submitRequest(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    const validationError = validateRequest()
    if (validationError) {
      await Swal.fire('Incomplete request', validationError, 'warning')
      return
    }

    const payload: CreateSubscriptionRequestInput = {
      request_type: form.requestType,
      message: form.message.trim(),
    }
    if ((form.requestType === 'upgrade' || form.requestType === 'downgrade') && form.planTemplateId) {
      payload.requested_plan_template_id = form.planTemplateId
    }
    if ((form.requestType === 'add_module' || form.requestType === 'remove_module') && form.moduleKeys.length > 0) {
      payload.requested_modules = form.moduleKeys
    }

    setSubmitting(true)
    try {
      await SubscriptionService.createRequest(payload)
      await Swal.fire('Submitted', 'Your subscription request has been sent to the admin team.', 'success')
      setForm(defaultRequestForm)
      const requestRows = await SubscriptionService.getMyRequests()
      setRequests(requestRows)
    } catch (error) {
      await Swal.fire('Error', error instanceof Error ? error.message : 'Failed to submit request', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return <div className="p-8 text-neutral-500">Loading subscription...</div>
  }

  if (!subscription) {
    return (
      <div className="mx-auto w-full max-w-4xl rounded-lg bg-white p-8 text-center shadow-sm ring-1 ring-neutral-200">
        <i className="fas fa-file-circle-question text-4xl text-neutral-300" />
        <h1 className="mt-4 text-2xl font-bold text-neutral-900">No Subscription Found</h1>
        <p className="mt-2 text-sm text-neutral-500">Contact your administrator to activate a subscription for your organization.</p>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <div className="flex items-center gap-4">
        <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-primary text-white shadow-sm">
          <i className="fas fa-credit-card" />
        </div>
        <div>
          <h1 className="text-3xl font-bold text-neutral-900">My Subscription</h1>
          <p className="text-sm text-neutral-500">View plan access and request changes for your organization.</p>
        </div>
      </div>

      <SubscriptionStatusBanner subscription={subscription} />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <div className="rounded-lg bg-white p-5 shadow-sm ring-1 ring-neutral-200">
            <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-2xl font-bold text-neutral-900">{subscription.plan_template?.name ?? 'Current Plan'}</h2>
                  <span className={`rounded-full px-2 py-1 text-xs font-bold ${subscriptionTypeBadgeClass(subscription.subscription_type)}`}>{subscription.subscription_type === 'trial' ? 'Trial' : 'Subscription'}</span>
                  <span className={`rounded-full px-2 py-1 text-xs font-bold ${statusBadgeClass(subscription.status)}`}>{subscription.status.replace(/_/g, ' ')}</span>
                </div>
                <p className="mt-2 text-sm text-neutral-500">{subscription.plan_template?.description ?? 'Organization subscription plan'}</p>
              </div>
              <div className="rounded-lg bg-neutral-50 px-4 py-3 text-right">
                <div className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Total Value</div>
                <div className="text-2xl font-bold text-neutral-900">{formatCurrency(subscription.total_price)}</div>
              </div>
            </div>
            <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-3">
              <InfoItem label="Start" value={formatDate(subscription.start_date)} />
              <InfoItem label="End" value={formatDate(subscription.end_date)} />
              <InfoItem label="Grace End" value={formatDate(subscription.grace_end_date)} />
            </div>
          </div>

          <ModulePanel title="Included Modules" modules={subscription.included_modules} />
          <ModulePanel title="Add-on Modules" modules={subscription.addon_modules} />
          <ModulePanel title="Effective Access" modules={subscription.effective_modules} />
        </div>

        <form onSubmit={submitRequest} className="rounded-lg bg-white p-5 shadow-sm ring-1 ring-neutral-200">
          <h2 className="text-xl font-bold text-neutral-900">Request Changes</h2>
          <div className="mt-4 space-y-4">
            <label className="space-y-1 text-sm font-semibold text-neutral-700">
              <span>Request type</span>
              <select value={form.requestType} onChange={(event) => updateRequestType(event.target.value as SubscriptionRequestType)} className="w-full rounded-lg border border-neutral-200 px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20">
                {requestTypes.map((type) => <option key={type} value={type}>{requestTypeLabel(type)}</option>)}
              </select>
            </label>

            {(form.requestType === 'upgrade' || form.requestType === 'downgrade') && (
              <label className="space-y-1 text-sm font-semibold text-neutral-700">
                <span>Requested plan</span>
                <select value={form.planTemplateId} onChange={(event) => setForm((current) => ({ ...current, planTemplateId: event.target.value }))} className="w-full rounded-lg border border-neutral-200 px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20">
                  <option value="">Select plan</option>
                  {planOptions.map((plan) => <option key={plan.id} value={plan.id}>{plan.name} - {formatCurrency(planTotalPrice(plan))}</option>)}
                </select>
              </label>
            )}

            {(form.requestType === 'add_module' || form.requestType === 'remove_module') && (
              <div>
                <div className="text-sm font-semibold text-neutral-700">Modules</div>
                <div className="mt-2 max-h-64 space-y-2 overflow-y-auto rounded-lg border border-neutral-200 p-2">
                  {moduleOptions.length === 0 ? <p className="p-2 text-sm text-neutral-500">No modules available for this request type.</p> : moduleOptions.map((addon) => (
                    <label key={addon.id} className="flex cursor-pointer items-start gap-2 rounded-lg p-2 hover:bg-neutral-50">
                      <input type="checkbox" checked={form.moduleKeys.includes(addon.module_key)} onChange={() => toggleModule(addon.module_key)} className="mt-1 h-4 w-4 rounded border-neutral-300 text-primary focus:ring-primary" />
                      <span>
                        <span className="block text-sm font-semibold text-neutral-800"><i className={`${addon.icon ?? moduleIcon(addon.module_key)} mr-2 text-primary`} />{addon.display_name}</span>
                        <span className="text-xs text-neutral-500">{formatCurrency(addon.price)}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <label className="space-y-1 text-sm font-semibold text-neutral-700">
              <span>Message</span>
              <textarea value={form.message} onChange={(event) => setForm((current) => ({ ...current, message: event.target.value }))} rows={4} className="w-full rounded-lg border border-neutral-200 px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20" />
            </label>

            <button type="submit" disabled={submitting} className="w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-primary-dark disabled:opacity-60">
              {submitting ? 'Submitting...' : 'Submit Request'}
            </button>
          </div>
        </form>
      </div>

      <div className="rounded-lg bg-white shadow-sm ring-1 ring-neutral-200">
        <div className="border-b border-neutral-100 p-5">
          <h2 className="text-xl font-bold text-neutral-900">My Requests</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-neutral-50 text-xs uppercase tracking-wide text-neutral-500">
              <tr>
                <th className="px-5 py-3">Type</th>
                <th className="px-5 py-3">Message</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Admin Response</th>
                <th className="px-5 py-3">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {requests.length === 0 ? <tr><td colSpan={5} className="px-5 py-10 text-center text-neutral-500">No requests submitted yet.</td></tr> : requests.map((request) => (
                <tr key={request.id}>
                  <td className="px-5 py-4 text-sm font-semibold text-neutral-800">{requestTypeLabel(request.request_type)}</td>
                  <td className="max-w-md px-5 py-4 text-sm text-neutral-600">{request.message}</td>
                  <td className="px-5 py-4"><span className={`rounded-full px-2 py-1 text-xs font-bold ${requestStatusBadgeClass(request.status)}`}>{request.status}</span></td>
                  <td className="max-w-md px-5 py-4 text-sm text-neutral-600">{request.admin_response ?? '-'}</td>
                  <td className="px-5 py-4 text-sm text-neutral-600">{formatDate(request.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

function SubscriptionStatusBanner({ subscription }: { subscription: NonNullable<SubscriptionDetailsResponse['subscription']> }) {
  const daysLeft = daysRemaining(subscription.end_date)
  if (subscription.status === 'grace') {
    const graceDaysLeft = daysRemaining(subscription.grace_end_date)
    return <Banner tone="warning" title="Subscription Expired" text={`Grace access is active. ${Math.max(0, graceDaysLeft)} days remain before account freeze.`} />
  }
  if (subscription.status === 'frozen') {
    return <Banner tone="error" title="Account Frozen" text="Your subscription grace period has ended. Contact the admin team to reactivate access." />
  }
  if (subscription.status === 'active' && daysLeft <= 7) {
    return <Banner tone="warning" title="Renewal Reminder" text={`${Math.max(0, daysLeft)} days remain on your subscription.`} />
  }
  if (subscription.status === 'active') {
    return <Banner tone="success" title="Active Subscription" text={`${Math.max(0, daysLeft)} days remaining.`} />
  }
  return <Banner tone="neutral" title={subscription.status.replace(/_/g, ' ')} text="Contact the admin team for subscription support." />
}

function Banner({ tone, title, text }: { tone: 'success' | 'warning' | 'error' | 'neutral'; title: string; text: string }) {
  const className = tone === 'success'
    ? 'border-success/30 bg-success/10 text-success'
    : tone === 'warning'
      ? 'border-warning/30 bg-warning/10 text-warning'
      : tone === 'error'
        ? 'border-error/30 bg-error/10 text-error'
        : 'border-neutral-200 bg-neutral-50 text-neutral-700'
  return (
    <div className={`rounded-lg border p-4 ${className}`}>
      <div className="font-bold capitalize">{title}</div>
      <div className="text-sm opacity-90">{text}</div>
    </div>
  )
}

function InfoItem({ label, value }: { label: string; value: string }) {
  return <div className="rounded-lg bg-neutral-50 p-3"><div className="text-xs font-semibold uppercase tracking-wide text-neutral-500">{label}</div><div className="mt-1 font-semibold text-neutral-900">{value}</div></div>
}

function ModulePanel({ title, modules }: { title: string; modules: CRMFeature[] }) {
  return (
    <div className="rounded-lg bg-white p-5 shadow-sm ring-1 ring-neutral-200">
      <h2 className="text-lg font-bold text-neutral-900">{title}</h2>
      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
        {modules.length === 0 ? <p className="text-sm text-neutral-500">No modules.</p> : modules.map((moduleKey) => (
          <div key={moduleKey} className="rounded-lg border border-neutral-200 p-3">
            <div className="text-sm font-bold text-neutral-900"><i className={`${moduleIcon(moduleKey)} mr-2 text-primary`} />{moduleLabel(moduleKey)}</div>
            <div className="mt-1 text-xs text-neutral-500">{moduleDescription(moduleKey)}</div>
          </div>
        ))}
      </div>
    </div>
  )
}

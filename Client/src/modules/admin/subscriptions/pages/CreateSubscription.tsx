import { useEffect, useMemo, useState, useCallback, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import Swal from 'sweetalert2'
import { SubscriptionService } from '@admin/subscriptions/api/subscriptionService'
import { UserService } from '@shared/api/userService'
import type {
  CreateSubscriptionInput,
  SubscriptionAddonModule,
  SubscriptionPlanTemplate,
  SubscriptionType,
} from '@shared/types/subscription'
import type { CRMFeature, CrmUserProfile } from '@shared/types/user'
import { formatCurrency, moduleDescription, moduleIcon, moduleLabel } from '@shared/utils/subscriptionUtils'
import { Button } from '@shared/components/ui/Button'

interface CreateSubscriptionForm {
  organizationId: string
  subscriptionType: SubscriptionType
  planTemplateId: string
  durationDays: number
  gracePeriodDays: number
  addonModules: CRMFeature[]
  notes: string
  maxUsers: number
}

const steps = ['Type', 'Organization', 'Plan', 'Configure', 'Review'] as const

const defaultForm: CreateSubscriptionForm = {
  organizationId: '',
  subscriptionType: 'trial',
  planTemplateId: '',
  durationDays: 14,
  gracePeriodDays: 7,
  addonModules: [],
  notes: '',
  maxUsers: 0,
}

export default function CreateSubscription() {
  const navigate = useNavigate()
  const [step, setStep] = useState(1)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [organizations, setOrganizations] = useState<CrmUserProfile[]>([])
  const [existingOrgIds, setExistingOrgIds] = useState<Set<string>>(new Set())
  const [plans, setPlans] = useState<SubscriptionPlanTemplate[]>([])
  const [addons, setAddons] = useState<SubscriptionAddonModule[]>([])
  const [form, setForm] = useState<CreateSubscriptionForm>(defaultForm)

  useEffect(() => {
    let isMounted = true
    async function load(): Promise<void> {
      setLoading(true)
      try {
        const [orgRows, planRows, addonRows, subscriptionRows] = await Promise.all([
          UserService.listUsers({ role: 'organization' }),
          SubscriptionService.getPlanTemplates(false),
          SubscriptionService.getAddonModules(false),
          SubscriptionService.getAllSubscriptions({ page_size: 500 }),
        ])
        if (!isMounted) return
        setOrganizations(orgRows.filter((org) => org.role === 'organization'))
        setPlans(planRows)
        setAddons(addonRows)
        setExistingOrgIds(new Set(subscriptionRows.data.map((subscription) => subscription.organization_id)))
      } catch (error) {
        await Swal.fire('Error', error instanceof Error ? error.message : 'Failed to load subscription setup', 'error')
      } finally {
        if (isMounted) setLoading(false)
      }
    }
    void load()
    return () => {
      isMounted = false
    }
  }, [])

  useEffect(() => {
    if (plans.length === 0 || form.planTemplateId) return
    setForm((current) => ({ ...current, planTemplateId: plans[0]?.id ?? '' }))
  }, [form.planTemplateId, plans])

  const selectedOrganization = useMemo(
    () => organizations.find((organization) => organization.id === form.organizationId) ?? null,
    [form.organizationId, organizations]
  )

  const selectedPlan = useMemo(
    () => plans.find((plan) => plan.id === form.planTemplateId) ?? null,
    [form.planTemplateId, plans]
  )

  const availableAddons = useMemo(() => {
    const included = new Set<CRMFeature>(selectedPlan?.included_modules ?? [])
    return addons.filter((addon) => addon.is_active && !included.has(addon.module_key))
  }, [addons, selectedPlan])

  const selectedAddonRows = useMemo(
    () => addons.filter((addon) => form.addonModules.includes(addon.module_key)),
    [addons, form.addonModules]
  )

  const addonPriceMap = useMemo(
    () => new Map(addons.map((addon) => [addon.module_key, addon.price])),
    [addons]
  )

  const planTotalPrice = useCallback(
    (plan: SubscriptionPlanTemplate) => {
      const addonSum = plan.included_modules.reduce(
        (sum, moduleKey) => sum + (addonPriceMap.get(moduleKey) ?? 0),
        0
      )
      return plan.base_price + addonSum
    },
    [addonPriceMap]
  )

  const totalPrice = useMemo(() => {
    if (!selectedPlan) return 0
    const addonTotal = selectedAddonRows.reduce((sum, addon) => sum + addon.price, 0)
    return planTotalPrice(selectedPlan) + addonTotal
  }, [selectedPlan, planTotalPrice, selectedAddonRows])

  function setSubscriptionType(subscriptionType: SubscriptionType): void {
    setForm((current) => ({
      ...current,
      subscriptionType,
      durationDays: subscriptionType === 'trial' ? 14 : 365,
    }))
  }

  function toggleAddon(moduleKey: CRMFeature): void {
    setForm((current) => ({
      ...current,
      addonModules: current.addonModules.includes(moduleKey)
        ? current.addonModules.filter((key) => key !== moduleKey)
        : [...current.addonModules, moduleKey],
    }))
  }

  function canContinue(currentStep: number): boolean {
    if (currentStep === 1) return true
    if (currentStep === 2) return Boolean(form.organizationId) && !existingOrgIds.has(form.organizationId)
    if (currentStep === 3) return Boolean(form.planTemplateId)
    if (currentStep === 4) return Number.isInteger(form.durationDays) && form.durationDays > 0 && Number.isInteger(form.gracePeriodDays) && form.gracePeriodDays >= 0
    return true
  }

  function goNext(): void {
    if (!canContinue(step)) return
    setStep((current) => Math.min(steps.length, current + 1))
  }

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (!canContinue(4) || !selectedOrganization || !selectedPlan) {
      await Swal.fire('Incomplete setup', 'Choose an organization, plan, and valid dates before creating the subscription.', 'warning')
      return
    }

    const payload: CreateSubscriptionInput = {
      plan_template_id: selectedPlan.id,
      subscription_type: form.subscriptionType,
      duration_days: form.durationDays,
      grace_period_days: form.gracePeriodDays,
      addon_modules: form.addonModules,
      max_users: form.maxUsers,
    }
    const notes = form.notes.trim()
    if (notes.length > 0) {
      payload.notes = notes
    }

    setSubmitting(true)
    try {
      await SubscriptionService.createSubscription(selectedOrganization.id, payload)
      await Swal.fire('Created', 'Subscription created and organization features synced.', 'success')
      navigate('/subscriptions/active')
    } catch (error) {
      await Swal.fire('Error', error instanceof Error ? error.message : 'Failed to create subscription', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return <div className="p-8 text-neutral-500">Loading subscription setup...</div>
  }

  return (
    <form onSubmit={submit} className="mx-auto w-full max-w-6xl space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-primary text-white shadow-sm">
            <i className="fas fa-file-invoice-dollar" />
          </div>
          <div>
            <h1 className="text-3xl font-bold text-neutral-900">Create Subscription</h1>
            <p className="text-sm text-neutral-500">Create an organization subscription and sync module access.</p>
          </div>
        </div>
        <Button
          variant="secondary"
          size="sm"
          iconOnly
          icon="fas fa-arrow-left"
          aria-label="Back to subscriptions"
          onClick={() => navigate('/subscriptions/active')}
        />
      </div>

      <div className="rounded-lg bg-white p-4 shadow-sm ring-1 ring-neutral-200">
        <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
          {steps.map((label, index) => {
            const number = index + 1
            const isActive = number === step
            const isComplete = number < step
            return (
              <button key={label} type="button" onClick={() => number < step && setStep(number)} className={`rounded-lg px-3 py-2 text-left text-sm font-semibold ${isActive ? 'bg-primary text-white' : isComplete ? 'bg-primary/10 text-primary-700' : 'bg-neutral-100 text-neutral-500'}`}>
                <span className="mr-2 inline-flex h-5 w-5 items-center justify-center rounded-full bg-white/30 text-xs">{number}</span>
                {label}
              </button>
            )
          })}
        </div>
      </div>

      <div className="rounded-lg bg-white p-5 shadow-sm ring-1 ring-neutral-200">
        {step === 1 && (
          <div className="space-y-4">
            <h2 className="text-xl font-bold text-neutral-900">Choose Subscription Type</h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {(['trial', 'subscription'] as SubscriptionType[]).map((type) => (
                <button key={type} type="button" onClick={() => setSubscriptionType(type)} className={`rounded-lg border p-5 text-left transition ${form.subscriptionType === type ? 'border-primary bg-primary/5 ring-2 ring-primary/20' : 'border-neutral-200 hover:border-primary/40'}`}>
                  <div className="flex items-center justify-between">
                    <span className="text-lg font-bold text-neutral-900">{type === 'trial' ? 'Trial Subscription' : 'Direct Subscription'}</span>
                    <i className={`fas ${type === 'trial' ? 'fa-flask' : 'fa-credit-card'} text-primary`} />
                  </div>
                  <p className="mt-2 text-sm text-neutral-500">{type === 'trial' ? 'Short evaluation access with configurable grace.' : 'Paid subscription with full billing value tracking.'}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h2 className="text-xl font-bold text-neutral-900">Select Organization</h2>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {organizations.length === 0 ? <p className="text-sm text-neutral-500">No organizations found.</p> : organizations.map((organization) => {
                const hasSubscription = existingOrgIds.has(organization.id)
                return (
                  <button key={organization.id} type="button" disabled={hasSubscription} onClick={() => setForm((current) => ({ ...current, organizationId: organization.id }))} className={`rounded-lg border p-4 text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${form.organizationId === organization.id ? 'border-primary bg-primary/5 ring-2 ring-primary/20' : 'border-neutral-200 hover:border-primary/40'}`}>
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <div className="font-bold text-neutral-900">{organization.name}</div>
                        <div className="text-sm text-neutral-500">{organization.email}</div>
                      </div>
                      {hasSubscription && <span className="rounded-full bg-warning/10 px-2 py-1 text-xs font-bold text-warning">Already subscribed</span>}
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <h2 className="text-xl font-bold text-neutral-900">Select Plan</h2>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              {plans.map((plan) => (
                <button key={plan.id} type="button" onClick={() => setForm((current) => ({ ...current, planTemplateId: plan.id, addonModules: current.addonModules.filter((moduleKey) => !plan.included_modules.includes(moduleKey)) }))} className={`rounded-lg border p-5 text-left transition ${form.planTemplateId === plan.id ? 'border-primary bg-primary/5 ring-2 ring-primary/20' : 'border-neutral-200 hover:border-primary/40'}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xl font-bold text-neutral-900">{plan.name}</div>
                      <div className="mt-1 text-sm text-neutral-500">{plan.description ?? 'Subscription plan'}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-neutral-900">{formatCurrency(planTotalPrice(plan))}</div>
                      <div className="text-xs text-neutral-500">base</div>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {plan.included_modules.slice(0, 8).map((moduleKey) => <span key={moduleKey} className="rounded-full bg-neutral-100 px-2 py-1 text-xs font-semibold text-neutral-600">{moduleLabel(moduleKey)}</span>)}
                    {plan.included_modules.length > 8 && <span className="rounded-full bg-neutral-100 px-2 py-1 text-xs font-semibold text-neutral-600">+{plan.included_modules.length - 8}</span>}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-5">
            <h2 className="text-xl font-bold text-neutral-900">Configure Dates and Add-ons</h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
              <label className="space-y-1 text-sm font-semibold text-neutral-700">
                <span>Duration days</span>
                <input type="number" min={1} value={form.durationDays} onChange={(event) => setForm((current) => ({ ...current, durationDays: Number(event.target.value) }))} className="w-full rounded-lg border border-neutral-200 px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20" />
              </label>
              <label className="space-y-1 text-sm font-semibold text-neutral-700">
                <span>Grace days</span>
                <input type="number" min={0} value={form.gracePeriodDays} onChange={(event) => setForm((current) => ({ ...current, gracePeriodDays: Number(event.target.value) }))} className="w-full rounded-lg border border-neutral-200 px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20" />
              </label>
              <label className="space-y-1 text-sm font-semibold text-neutral-700">
                <span>Max users</span>
                <input
                  type="number"
                  min={0}
                  value={form.maxUsers}
                  onChange={(event) => setForm((current) => ({ ...current, maxUsers: Number(event.target.value) }))}
                  className="w-full rounded-lg border border-neutral-200 px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
                <span className="text-xs font-normal text-neutral-400">
                  0 = use plan default ({selectedPlan?.max_users === 0 ? 'Unlimited' : `${selectedPlan?.max_users ?? 0} users`})
                </span>
              </label>
              <div className="rounded-lg bg-neutral-50 p-3">
                <div className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Total Price</div>
                <div className="mt-1 text-2xl font-bold text-neutral-900">{formatCurrency(totalPrice)}</div>
              </div>
            </div>

            <div>
              <h3 className="font-bold text-neutral-900">Optional Add-ons</h3>
              <ModulePicker addons={availableAddons} selected={form.addonModules} onToggle={toggleAddon} />
            </div>

            <label className="space-y-1 text-sm font-semibold text-neutral-700">
              <span>Notes</span>
              <textarea value={form.notes} onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))} rows={3} className="w-full rounded-lg border border-neutral-200 px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20" />
            </label>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-5">
            <h2 className="text-xl font-bold text-neutral-900">Review Subscription</h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <ReviewItem label="Organization" value={selectedOrganization ? `${selectedOrganization.name} (${selectedOrganization.email})` : 'Not selected'} />
              <ReviewItem label="Type" value={form.subscriptionType === 'trial' ? 'Trial Subscription' : 'Direct Subscription'} />
              <ReviewItem label="Plan" value={selectedPlan?.name ?? 'Not selected'} />
              <ReviewItem label="Duration" value={`${form.durationDays} days + ${form.gracePeriodDays} grace days`} />
              <ReviewItem label="Max users" value={form.maxUsers === 0 ? `Plan default (${selectedPlan?.max_users === 0 ? 'Unlimited' : `${selectedPlan?.max_users ?? 0}`})` : String(form.maxUsers)} />
              <ReviewItem label="Add-ons" value={selectedAddonRows.length === 0 ? 'None' : selectedAddonRows.map((addon) => addon.display_name).join(', ')} />
              <ReviewItem label="Total" value={formatCurrency(totalPrice)} />
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between rounded-lg bg-white p-4 shadow-sm ring-1 ring-neutral-200">
        <button type="button" onClick={() => setStep((current) => Math.max(1, current - 1))} disabled={step === 1 || submitting} className="rounded-lg border border-neutral-200 px-4 py-2 text-sm font-semibold text-neutral-700 hover:bg-neutral-50 disabled:opacity-50">
          Back
        </button>
        {step < steps.length ? (
          <button type="button" onClick={goNext} disabled={!canContinue(step)} className="rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-white hover:bg-primary-dark disabled:opacity-50">
            Continue
          </button>
        ) : (
          <button type="submit" disabled={submitting} className="rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-white hover:bg-primary-dark disabled:opacity-50">
            {submitting ? 'Creating...' : 'Create Subscription'}
          </button>
        )}
      </div>
    </form>
  )
}

function ModulePicker({ addons, selected, onToggle }: { addons: SubscriptionAddonModule[]; selected: CRMFeature[]; onToggle: (moduleKey: CRMFeature) => void }) {
  if (addons.length === 0) {
    return <p className="mt-3 text-sm text-neutral-500">No add-ons are available for the selected plan.</p>
  }
  return (
    <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
      {addons.map((addon) => (
        <label key={addon.id} className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition ${selected.includes(addon.module_key) ? 'border-primary bg-primary/5' : 'border-neutral-200 hover:border-primary/40'}`}>
          <input type="checkbox" checked={selected.includes(addon.module_key)} onChange={() => onToggle(addon.module_key)} className="mt-1 h-4 w-4 rounded border-neutral-300 text-primary focus:ring-primary" />
          <span>
            <span className="block text-sm font-bold text-neutral-900"><i className={`${addon.icon ?? moduleIcon(addon.module_key)} mr-2 text-primary`} />{addon.display_name}</span>
            <span className="block text-xs text-neutral-500">{addon.description ?? moduleDescription(addon.module_key)}</span>
            <span className="mt-1 block text-sm font-semibold text-neutral-800">{formatCurrency(addon.price)}</span>
          </span>
        </label>
      ))}
    </div>
  )
}

function ReviewItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-neutral-50 p-4">
      <div className="text-xs font-semibold uppercase tracking-wide text-neutral-500">{label}</div>
      <div className="mt-1 font-semibold text-neutral-900">{value}</div>
    </div>
  )
}

import { useEffect, useMemo, useState } from 'react'
import Swal from 'sweetalert2'
import { SubscriptionService } from '@admin/subscriptions/api/subscriptionService'
import type {
  CreateAddonModuleInput,
  CreatePlanTemplateInput,
  ModuleCategory,
  SubscriptionAddonModule,
  SubscriptionPlanTemplate,
} from '@shared/types/subscription'
import type { CRMFeature } from '@shared/types/user'
import { getAvailableFeatures } from '@shared/utils/features'
import { formatCurrency, moduleDescription, moduleIcon, moduleLabel } from '@shared/utils/subscriptionUtils'

type PlanForm = CreatePlanTemplateInput

type AddonForm = CreateAddonModuleInput

const emptyPlanForm: PlanForm = {
  name: '',
  slug: '',
  description: '',
  base_price: 0,
  included_modules: [],
  max_users: 0,
  display_order: 0,
  is_active: true,
}

const emptyAddonForm: AddonForm = {
  module_key: 'leads',
  display_name: '',
  description: '',
  price: 0,
  icon: 'fas fa-cube',
  category: 'crm',
  is_active: true,
}

function toPlanForm(plan: SubscriptionPlanTemplate): PlanForm {
  return {
    name: plan.name,
    slug: plan.slug,
    description: plan.description ?? '',
    base_price: plan.base_price,
    included_modules: plan.included_modules,
    max_users: plan.max_users,
    display_order: plan.display_order,
    is_active: plan.is_active,
  }
}

function toAddonForm(addon: SubscriptionAddonModule): AddonForm {
  return {
    module_key: addon.module_key,
    display_name: addon.display_name,
    description: addon.description ?? '',
    price: addon.price,
    icon: addon.icon ?? moduleIcon(addon.module_key),
    category: addon.category,
    is_active: addon.is_active,
  }
}

function normalizeSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export default function PlanManagement() {
  const [plans, setPlans] = useState<SubscriptionPlanTemplate[]>([])
  const [addons, setAddons] = useState<SubscriptionAddonModule[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [planModal, setPlanModal] = useState<{ open: boolean; editing: SubscriptionPlanTemplate | null }>({ open: false, editing: null })
  const [addonModal, setAddonModal] = useState<{ open: boolean; editing: SubscriptionAddonModule | null }>({ open: false, editing: null })
  const [planForm, setPlanForm] = useState<PlanForm>(emptyPlanForm)
  const [addonForm, setAddonForm] = useState<AddonForm>(emptyAddonForm)

  const availableModules = useMemo(() => {
    const fromAddons = addons.map((addon) => addon.module_key)
    const all = getAvailableFeatures().filter((feature) => feature !== 'organizations_management' && feature !== 'personal_hrms' && feature !== 'hrms')
    return Array.from(new Set<CRMFeature>([...fromAddons, ...all]))
  }, [addons])

  const addonsByCategory = useMemo(() => {
    return addons.reduce<Record<ModuleCategory, SubscriptionAddonModule[]>>(
      (groups, addon) => {
        groups[addon.category].push(addon)
        return groups
      },
      { crm: [], hrms: [], integration: [] }
    )
  }, [addons])

  // Computes the effective displayed price for a plan: base_price + prices of its included addons.
  // This reacts automatically when addon prices are updated via updateAddonPrice.
  const addonPriceMap = useMemo(
    () => new Map(addons.map((addon) => [addon.module_key, addon.price])),
    [addons]
  )

  function planTotalPrice(plan: SubscriptionPlanTemplate): number {
    const addonSum = plan.included_modules.reduce(
      (sum, moduleKey) => sum + (addonPriceMap.get(moduleKey) ?? 0),
      0
    )
    return plan.base_price + addonSum
  }

  async function loadData(): Promise<void> {
    setLoading(true)
    try {
      const [planRows, addonRows] = await Promise.all([
        SubscriptionService.getPlanTemplates(true),
        SubscriptionService.getAddonModules(true),
      ])
      setPlans(planRows)
      setAddons(addonRows)
    } catch (error) {
      await Swal.fire('Error', error instanceof Error ? error.message : 'Failed to load subscription configuration', 'error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadData()
  }, [])

  function openCreatePlan(): void {
    setPlanForm({ ...emptyPlanForm, display_order: (plans.length + 1) * 10 })
    setPlanModal({ open: true, editing: null })
  }

  function openEditPlan(plan: SubscriptionPlanTemplate): void {
    setPlanForm(toPlanForm(plan))
    setPlanModal({ open: true, editing: plan })
  }

  function openCreateAddon(): void {
    setAddonForm(emptyAddonForm)
    setAddonModal({ open: true, editing: null })
  }

  function openEditAddon(addon: SubscriptionAddonModule): void {
    setAddonForm(toAddonForm(addon))
    setAddonModal({ open: true, editing: addon })
  }

  async function savePlan(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (planForm.included_modules.length === 0) {
      await Swal.fire('Missing modules', 'Select at least one included module for the plan.', 'warning')
      return
    }

    setSaving(true)
    try {
      const payload: PlanForm = {
        ...planForm,
        slug: normalizeSlug(planForm.slug || planForm.name),
        base_price: Number(planForm.base_price) || 0,
        max_users: Number(planForm.max_users) || 0,
        display_order: Number(planForm.display_order) || 0,
      }

      if (planModal.editing) {
        await SubscriptionService.updatePlanTemplate(planModal.editing.id, payload)
      } else {
        await SubscriptionService.createPlanTemplate(payload)
      }

      setPlanModal({ open: false, editing: null })
      await loadData()
      await Swal.fire('Saved', 'Plan template saved successfully.', 'success')
    } catch (error) {
      await Swal.fire('Error', error instanceof Error ? error.message : 'Failed to save plan', 'error')
    } finally {
      setSaving(false)
    }
  }

  async function saveAddon(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    setSaving(true)
    try {
      const payload: AddonForm = {
        ...addonForm,
        display_name: addonForm.display_name.trim() || moduleLabel(addonForm.module_key),
        description: addonForm.description?.trim() || moduleDescription(addonForm.module_key),
        icon: addonForm.icon?.trim() || moduleIcon(addonForm.module_key),
        price: Number(addonForm.price) || 0,
      }

      if (addonModal.editing) {
        await SubscriptionService.updateAddonModule(addonModal.editing.id, payload)
      } else {
        await SubscriptionService.createAddonModule(payload)
      }

      setAddonModal({ open: false, editing: null })
      await loadData()
      await Swal.fire('Saved', 'Add-on module saved successfully.', 'success')
    } catch (error) {
      await Swal.fire('Error', error instanceof Error ? error.message : 'Failed to save add-on', 'error')
    } finally {
      setSaving(false)
    }
  }

  async function togglePlan(plan: SubscriptionPlanTemplate): Promise<void> {
    try {
      await SubscriptionService.updatePlanTemplate(plan.id, { is_active: !plan.is_active })
      await loadData()
    } catch (error) {
      await Swal.fire('Error', error instanceof Error ? error.message : 'Failed to update plan status', 'error')
    }
  }

  async function toggleAddon(addon: SubscriptionAddonModule): Promise<void> {
    try {
      await SubscriptionService.updateAddonModule(addon.id, { is_active: !addon.is_active })
      await loadData()
    } catch (error) {
      await Swal.fire('Error', error instanceof Error ? error.message : 'Failed to update add-on status', 'error')
    }
  }

  async function updateAddonPrice(addon: SubscriptionAddonModule, price: number): Promise<void> {
    if (price === addon.price || Number.isNaN(price) || price < 0) return
    try {
      await SubscriptionService.updateAddonModule(addon.id, { price })
      setAddons((prev) => prev.map((item) => item.id === addon.id ? { ...item, price } : item))
    } catch (error) {
      await Swal.fire('Error', error instanceof Error ? error.message : 'Failed to update add-on price', 'error')
      await loadData()
    }
  }

  function togglePlanModule(moduleKey: CRMFeature): void {
    setPlanForm((prev) => {
      const selected = prev.included_modules.includes(moduleKey)
      return {
        ...prev,
        included_modules: selected
          ? prev.included_modules.filter((item) => item !== moduleKey)
          : [...prev.included_modules, moduleKey],
      }
    })
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-8">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-primary text-white shadow-sm">
            <i className="fas fa-layer-group text-lg" />
          </div>
          <div>
            <h1 className="text-3xl font-bold text-neutral-900">Subscription Plans</h1>
            <p className="text-sm text-neutral-500">Configure base plans, included modules, and add-on pricing.</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <button onClick={openCreateAddon} className="rounded-lg border border-neutral-200 bg-white px-4 py-2 text-sm font-semibold text-neutral-700 hover:bg-neutral-50">
            <i className="fas fa-plus mr-2" />Add Module
          </button>
          <button onClick={openCreatePlan} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-primary-dark">
            <i className="fas fa-plus mr-2" />Create Plan
          </button>
        </div>
      </div>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-neutral-900">Plan Templates</h2>
          <span className="text-sm text-neutral-500">{plans.length} configured</span>
        </div>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {loading ? [1, 2, 3].map((item) => <div key={item} className="h-80 animate-pulse rounded-lg bg-white shadow-sm ring-1 ring-neutral-200" />) : plans.map((plan) => (
            <article key={plan.id} className="flex min-h-[22rem] flex-col rounded-lg bg-white p-5 shadow-sm ring-1 ring-neutral-200">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-xl font-bold text-neutral-900">{plan.name}</h3>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${plan.is_active ? 'bg-success/10 text-success' : 'bg-neutral-100 text-neutral-500'}`}>
                      {plan.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-neutral-500">{plan.description || 'No description set.'}</p>
                </div>
                <div
                  className="rounded-lg bg-primary/10 px-3 py-1 text-sm font-bold text-primary-700 cursor-default"
                  title={plan.base_price > 0 ? `Base: ${formatCurrency(plan.base_price)} + included module prices` : 'Price is sum of included module prices'}
                >
                  {formatCurrency(planTotalPrice(plan))}
                </div>
              </div>

              <div className="mt-4 flex items-center gap-4 text-xs text-neutral-500">
                <span><i className="fas fa-users mr-1" />{plan.max_users === 0 ? 'Unlimited users' : `${plan.max_users} users`}</span>
                <span><i className="fas fa-sort mr-1" />Order {plan.display_order}</span>
              </div>

              <div className="mt-5 flex-1 space-y-2">
                {plan.included_modules.map((moduleKey) => {
                  const addonPrice = addonPriceMap.get(moduleKey)
                  return (
                    <div key={moduleKey} className="flex items-start justify-between gap-3 rounded-lg bg-neutral-50 px-3 py-2">
                      <div className="flex items-start gap-3">
                        <i className={`${moduleIcon(moduleKey)} mt-0.5 text-primary`} />
                        <div>
                          <div className="text-sm font-semibold text-neutral-800">{moduleLabel(moduleKey)}</div>
                          <div className="text-xs text-neutral-500 line-clamp-1">{moduleDescription(moduleKey)}</div>
                        </div>
                      </div>
                      {addonPrice !== undefined && addonPrice > 0 && (
                        <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-bold text-primary-700">
                          {formatCurrency(addonPrice)}
                        </span>
                      )}
                    </div>
                  )
                })}

              </div>

              <div className="mt-5 flex items-center justify-between border-t border-neutral-100 pt-4">
                <button onClick={() => togglePlan(plan)} className="rounded-lg border border-neutral-200 px-3 py-2 text-sm font-semibold text-neutral-700 hover:bg-neutral-50">
                  <i className={`fas ${plan.is_active ? 'fa-toggle-on text-success' : 'fa-toggle-off text-neutral-400'} mr-2`} />
                  {plan.is_active ? 'Deactivate' : 'Activate'}
                </button>
                <button onClick={() => openEditPlan(plan)} className="rounded-lg bg-neutral-900 px-3 py-2 text-sm font-semibold text-white hover:bg-neutral-700">
                  <i className="fas fa-edit mr-2" />Edit
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-neutral-900">Add-on Modules</h2>
          <span className="text-sm text-neutral-500">{addons.length} modules</span>
        </div>
        {(['crm', 'hrms', 'integration'] as ModuleCategory[]).map((category) => (
          <div key={category} className="space-y-3">
            <h3 className="text-sm font-bold uppercase tracking-wide text-neutral-500">{category}</h3>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {addonsByCategory[category].map((addon) => (
                <div key={addon.id} className="rounded-lg bg-white p-4 shadow-sm ring-1 ring-neutral-200">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary-700">
                        <i className={addon.icon ?? moduleIcon(addon.module_key)} />
                      </div>
                      <div>
                        <h4 className="font-semibold text-neutral-900">{addon.display_name}</h4>
                        <p className="text-xs text-neutral-500">{addon.description || moduleDescription(addon.module_key)}</p>
                      </div>
                    </div>
                    <button onClick={() => openEditAddon(addon)} className="rounded-md p-2 text-neutral-400 hover:bg-neutral-50 hover:text-primary" title="Edit module">
                      <i className="fas fa-edit" />
                    </button>
                  </div>
                  <div className="mt-4 flex items-center justify-between gap-3">
                    <label className="flex items-center gap-2 text-sm font-semibold text-neutral-700">
                      <span>Price</span>
                      <input
                        type="number"
                        min={0}
                        defaultValue={addon.price}
                        onBlur={(event) => void updateAddonPrice(addon, Number(event.target.value))}
                        className="w-28 rounded-lg border border-neutral-200 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                      />
                    </label>
                    <button onClick={() => toggleAddon(addon)} className={`rounded-full px-3 py-1 text-xs font-bold ${addon.is_active ? 'bg-success/10 text-success' : 'bg-neutral-100 text-neutral-500'}`}>
                      <i className={`fas ${addon.is_active ? 'fa-toggle-on' : 'fa-toggle-off'} mr-1`} />
                      {addon.is_active ? 'Active' : 'Inactive'}
                    </button>
                  </div>
                </div>
              ))}
              {addonsByCategory[category].length === 0 && (
                <div className="rounded-lg border border-dashed border-neutral-200 p-6 text-sm text-neutral-500">No modules in this category.</div>
              )}
            </div>
          </div>
        ))}
      </section>

      {planModal.open && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={savePlan} className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-lg bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-neutral-100 p-5">
              <h2 className="text-xl font-bold text-neutral-900">{planModal.editing ? 'Edit Plan' : 'Create Plan'}</h2>
              <button type="button" onClick={() => setPlanModal({ open: false, editing: null })} className="rounded-lg p-2 text-neutral-400 hover:bg-neutral-50">
                <i className="fas fa-times" />
              </button>
            </div>
            <div className="space-y-5 p-5">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <label className="space-y-1 text-sm font-semibold text-neutral-700">
                  <span>Name</span>
                  <input required value={planForm.name} onChange={(event) => setPlanForm((prev) => ({ ...prev, name: event.target.value, slug: prev.slug || normalizeSlug(event.target.value) }))} className="w-full rounded-lg border border-neutral-200 px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20" />
                </label>
                <label className="space-y-1 text-sm font-semibold text-neutral-700">
                  <span>Slug</span>
                  <input required disabled={!!planModal.editing} value={planForm.slug} onChange={(event) => setPlanForm((prev) => ({ ...prev, slug: normalizeSlug(event.target.value) }))} className="w-full rounded-lg border border-neutral-200 px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:bg-neutral-100 disabled:text-neutral-500" />
                </label>
                <label className="space-y-1 text-sm font-semibold text-neutral-700">
                  <span>Base price</span>
                  <input type="number" min={0} value={planForm.base_price} onChange={(event) => setPlanForm((prev) => ({ ...prev, base_price: Number(event.target.value) }))} className="w-full rounded-lg border border-neutral-200 px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20" />
                </label>
                <label className="space-y-1 text-sm font-semibold text-neutral-700">
                  <span>Max users</span>
                  <input type="number" min={0} value={planForm.max_users ?? 0} onChange={(event) => setPlanForm((prev) => ({ ...prev, max_users: Number(event.target.value) }))} className="w-full rounded-lg border border-neutral-200 px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20" />
                </label>
              </div>
              <label className="space-y-1 text-sm font-semibold text-neutral-700">
                <span>Description</span>
                <textarea value={planForm.description ?? ''} onChange={(event) => setPlanForm((prev) => ({ ...prev, description: event.target.value }))} rows={3} className="w-full rounded-lg border border-neutral-200 px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20" />
              </label>
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-neutral-900">Included modules</h3>
                  <span className="text-xs text-neutral-500">{planForm.included_modules.length} selected</span>
                </div>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {availableModules.map((moduleKey) => (
                    <label key={moduleKey} className="flex cursor-pointer items-start gap-3 rounded-lg border border-neutral-200 p-3 hover:border-primary/40 hover:bg-primary/5">
                      <input type="checkbox" checked={planForm.included_modules.includes(moduleKey)} onChange={() => togglePlanModule(moduleKey)} className="mt-1 h-4 w-4 rounded border-neutral-300 text-primary focus:ring-primary" />
                      <span>
                        <span className="block text-sm font-semibold text-neutral-800"><i className={`${moduleIcon(moduleKey)} mr-2 text-primary`} />{moduleLabel(moduleKey)}</span>
                        <span className="text-xs text-neutral-500">{moduleDescription(moduleKey)}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-3 border-t border-neutral-100 p-5">
              <button type="button" onClick={() => setPlanModal({ open: false, editing: null })} className="rounded-lg border border-neutral-200 px-4 py-2 text-sm font-semibold text-neutral-700 hover:bg-neutral-50">Cancel</button>
              <button disabled={saving} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark disabled:opacity-60">{saving ? 'Saving...' : 'Save Plan'}</button>
            </div>
          </form>
        </div>
      )}

      {addonModal.open && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={saveAddon} className="w-full max-w-xl rounded-lg bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-neutral-100 p-5">
              <h2 className="text-xl font-bold text-neutral-900">{addonModal.editing ? 'Edit Add-on' : 'Add Module'}</h2>
              <button type="button" onClick={() => setAddonModal({ open: false, editing: null })} className="rounded-lg p-2 text-neutral-400 hover:bg-neutral-50">
                <i className="fas fa-times" />
              </button>
            </div>
            <div className="space-y-4 p-5">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <label className="space-y-1 text-sm font-semibold text-neutral-700">
                  <span>Module key</span>
                  <select disabled={!!addonModal.editing} value={addonForm.module_key} onChange={(event) => setAddonForm((prev) => ({ ...prev, module_key: event.target.value as CRMFeature, display_name: prev.display_name || moduleLabel(event.target.value) }))} className="w-full rounded-lg border border-neutral-200 px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:bg-neutral-100 disabled:text-neutral-500">
                    {getAvailableFeatures().filter((feature) => feature !== 'organizations_management' && feature !== 'personal_hrms' && feature !== 'hrms').map((feature) => <option key={feature} value={feature}>{moduleLabel(feature)}</option>)}
                  </select>
                </label>
                <label className="space-y-1 text-sm font-semibold text-neutral-700">
                  <span>Category</span>
                  <select value={addonForm.category} onChange={(event) => setAddonForm((prev) => ({ ...prev, category: event.target.value as ModuleCategory }))} className="w-full rounded-lg border border-neutral-200 px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20">
                    <option value="crm">CRM</option>
                    <option value="hrms">HRMS</option>
                    <option value="integration">Integration</option>
                  </select>
                </label>
                <label className="space-y-1 text-sm font-semibold text-neutral-700">
                  <span>Display name</span>
                  <input required value={addonForm.display_name} onChange={(event) => setAddonForm((prev) => ({ ...prev, display_name: event.target.value }))} className="w-full rounded-lg border border-neutral-200 px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20" />
                </label>
                <label className="space-y-1 text-sm font-semibold text-neutral-700">
                  <span>Price</span>
                  <input type="number" min={0} value={addonForm.price} onChange={(event) => setAddonForm((prev) => ({ ...prev, price: Number(event.target.value) }))} className="w-full rounded-lg border border-neutral-200 px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20" />
                </label>
              </div>
              <label className="space-y-1 text-sm font-semibold text-neutral-700">
                <span>Description</span>
                <textarea value={addonForm.description ?? ''} onChange={(event) => setAddonForm((prev) => ({ ...prev, description: event.target.value }))} rows={3} className="w-full rounded-lg border border-neutral-200 px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20" />
              </label>
              <label className="flex items-center gap-2 text-sm font-semibold text-neutral-700">
                <input type="checkbox" checked={addonForm.is_active ?? true} onChange={(event) => setAddonForm((prev) => ({ ...prev, is_active: event.target.checked }))} className="h-4 w-4 rounded border-neutral-300 text-primary focus:ring-primary" />
                Active module
              </label>
            </div>
            <div className="flex justify-end gap-3 border-t border-neutral-100 p-5">
              <button type="button" onClick={() => setAddonModal({ open: false, editing: null })} className="rounded-lg border border-neutral-200 px-4 py-2 text-sm font-semibold text-neutral-700 hover:bg-neutral-50">Cancel</button>
              <button disabled={saving} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark disabled:opacity-60">{saving ? 'Saving...' : 'Save Module'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

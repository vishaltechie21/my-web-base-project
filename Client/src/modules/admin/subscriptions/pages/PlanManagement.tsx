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
import { formatCurrency, moduleDescription, moduleIcon, moduleLabel, planTotalPrice } from '@shared/utils/subscriptionUtils'
import {
  Button,
  Checkbox,
  DataTable,
  Form,
  FormField,
  FormFieldSpan,
  FormGrid,
  FormSection,
  Input,
  Modal,
  ModalActions,
  PageHeader,
  Select,
  StatusBadge,
  Textarea,
  type DataTableColumn,
} from '@shared/components/ui'
import { ModuleChips } from '../components/SubscriptionPickers'

const CATEGORY_LABELS: Record<ModuleCategory, string> = { crm: 'CRM', hrms: 'HRMS', integration: 'Integration' }

/** These three are internal switches, not something a customer buys. */
const SELLABLE_MODULES = getAvailableFeatures().filter(
  (feature) => feature !== 'organizations_management' && feature !== 'personal_hrms' && feature !== 'hrms'
)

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
    return Array.from(new Set<CRMFeature>([...fromAddons, ...SELLABLE_MODULES]))
  }, [addons])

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

  const closePlan = () => setPlanModal({ open: false, editing: null })
  const closeAddon = () => setAddonModal({ open: false, editing: null })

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

  async function savePlan(): Promise<void> {
    if (!planForm.name.trim() || !normalizeSlug(planForm.slug)) {
      await Swal.fire('Missing name', 'Enter a name and a short name for the plan.', 'warning')
      return
    }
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

  async function saveAddon(): Promise<void> {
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

  const planColumns: DataTableColumn<SubscriptionPlanTemplate>[] = [
    {
      key: 'name',
      header: 'Plan',
      render: (_, plan) => (
        <div className="min-w-0">
          <div className="font-semibold text-neutral-900">{plan.name}</div>
          <div className="max-w-xs text-xs text-neutral-500">{plan.description || 'No description'}</div>
        </div>
      ),
    },
    {
      key: 'included_modules',
      header: 'Modules',
      render: (_, plan) => <ModuleChips modules={plan.included_modules} limit={6} />,
    },
    {
      key: 'base_price',
      header: 'Price',
      align: 'right',
      phone: true,
      render: (_, plan) => (
        <span className="font-semibold" title={`Base ${formatCurrency(plan.base_price)} plus the price of its modules`}>
          {formatCurrency(planTotalPrice(plan, addons))}
        </span>
      ),
    },
    { key: 'max_users', header: 'Users', render: (_, plan) => (plan.max_users === 0 ? 'Unlimited' : plan.max_users) },
    { key: 'display_order', header: 'Order' },
    { key: 'is_active', header: 'Status', render: (_, plan) => <StatusBadge status={plan.is_active ? 'active' : 'inactive'} /> },
  ]

  const addonColumns: DataTableColumn<SubscriptionAddonModule>[] = [
    {
      key: 'display_name',
      header: 'Module',
      render: (_, addon) => (
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs text-primary">
            <i className={addon.icon ?? moduleIcon(addon.module_key)} aria-hidden />
          </span>
          <div className="min-w-0">
            <div className="font-semibold text-neutral-900">{addon.display_name}</div>
            <div className="text-xs text-neutral-500">{addon.description || moduleDescription(addon.module_key)}</div>
          </div>
        </div>
      ),
    },
    { key: 'category', header: 'Group', render: (_, addon) => CATEGORY_LABELS[addon.category] },
    {
      key: 'price',
      header: 'Price (₹)',
      phone: true,
      render: (_, addon) => (
        <Input
          // A saved or reloaded price replaces what is in the field.
          key={addon.price}
          type="number"
          min={0}
          defaultValue={addon.price}
          aria-label={`Price of ${addon.display_name}`}
          onBlur={(event) => void updateAddonPrice(addon, Number(event.target.value))}
          className="max-w-28"
        />
      ),
    },
    { key: 'is_active', header: 'Status', render: (_, addon) => <StatusBadge status={addon.is_active ? 'active' : 'inactive'} /> },
  ]

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4">
      <PageHeader
        title="Plans"
        subtitle="What customers can subscribe to, and the price of every module."
        icon="fas fa-layer-group"
        className="!mb-0"
        actions={
          <>
            <Button size="sm" variant="secondary" icon="fas fa-plus" onClick={openCreateAddon}>
              Add Module
            </Button>
            <Button size="sm" icon="fas fa-plus" onClick={openCreatePlan}>
              Create Plan
            </Button>
          </>
        }
      />

      <DataTable
        title="Plans"
        data={plans}
        columns={planColumns}
        loading={loading}
        showSearch={false}
        emptyTitle="No plans yet"
        rowActions={(plan) => (
          <RowActions name={plan.name} active={plan.is_active} onEdit={() => openEditPlan(plan)} onToggle={() => void togglePlan(plan)} />
        )}
      />

      <DataTable
        title="Modules"
        data={addons}
        columns={addonColumns}
        loading={loading}
        searchKeys={['display_name', 'module_key', 'category']}
        searchPlaceholder="Search modules"
        defaultItemsPerPage={20}
        emptyTitle="No modules yet"
        rowActions={(addon) => (
          <RowActions name={addon.display_name} active={addon.is_active} onEdit={() => openEditAddon(addon)} onToggle={() => void toggleAddon(addon)} />
        )}
      />

      <Modal
        isOpen={planModal.open}
        onClose={closePlan}
        title={planModal.editing ? 'Edit Plan' : 'Create Plan'}
        size="lg"
        footer={
          <ModalActions>
            <Button variant="secondary" onClick={closePlan}>
              Cancel
            </Button>
            <Button type="submit" form="plan-form" loading={saving}>
              Save Plan
            </Button>
          </ModalActions>
        }
      >
        <Form id="plan-form" onSubmit={() => void savePlan()}>
          <FormGrid columns={2}>
            <FormField label="Name" required>
              <Input
                value={planForm.name}
                onChange={(event) =>
                  setPlanForm((prev) => ({
                    ...prev,
                    name: event.target.value,
                    // The short name follows the name until it is typed by hand.
                    slug: planModal.editing || prev.slug !== normalizeSlug(prev.name) ? prev.slug : normalizeSlug(event.target.value),
                  }))
                }
              />
            </FormField>
            <FormField label="Short name" required hint="Used by the system. It cannot change later.">
              <Input
                disabled={Boolean(planModal.editing)}
                value={planForm.slug}
                onChange={(event) => setPlanForm((prev) => ({ ...prev, slug: event.target.value }))}
              />
            </FormField>
            <FormField label="Base price (₹)" hint="Module prices are added to this.">
              <Input
                type="number"
                min={0}
                value={planForm.base_price}
                onChange={(event) => setPlanForm((prev) => ({ ...prev, base_price: Number(event.target.value) }))}
              />
            </FormField>
            <FormField label="Maximum users" hint="0 means unlimited.">
              <Input
                type="number"
                min={0}
                value={planForm.max_users ?? 0}
                onChange={(event) => setPlanForm((prev) => ({ ...prev, max_users: Number(event.target.value) }))}
              />
            </FormField>
            <FormFieldSpan>
              <FormField label="Description">
                <Textarea
                  value={planForm.description ?? ''}
                  onChange={(event) => setPlanForm((prev) => ({ ...prev, description: event.target.value }))}
                />
              </FormField>
            </FormFieldSpan>
          </FormGrid>
          <FormSection
            title="Included modules"
            actions={<span className="text-[11px] text-neutral-500">{planForm.included_modules.length} selected</span>}
          >
            <div className="grid auto-rows-fr gap-2 sm:grid-cols-2">
              {availableModules.map((moduleKey) => (
                <Checkbox
                  key={moduleKey}
                  label={moduleLabel(moduleKey)}
                  description={moduleDescription(moduleKey)}
                  checked={planForm.included_modules.includes(moduleKey)}
                  onChange={() => togglePlanModule(moduleKey)}
                  className="rounded-lg border border-neutral-200 p-2.5 has-checked:border-primary/40 has-checked:bg-primary/5"
                />
              ))}
            </div>
          </FormSection>
        </Form>
      </Modal>

      <Modal
        isOpen={addonModal.open}
        onClose={closeAddon}
        title={addonModal.editing ? 'Edit Module' : 'Add Module'}
        size="md"
        footer={
          <ModalActions>
            <Button variant="secondary" onClick={closeAddon}>
              Cancel
            </Button>
            <Button type="submit" form="addon-form" loading={saving}>
              Save Module
            </Button>
          </ModalActions>
        }
      >
        <Form id="addon-form" onSubmit={() => void saveAddon()}>
          <FormGrid columns={2}>
            <FormField label="Module" required>
              <Select
                disabled={Boolean(addonModal.editing)}
                value={addonForm.module_key}
                options={SELLABLE_MODULES.map((feature) => ({ value: feature, label: moduleLabel(feature) }))}
                onChange={(event) =>
                  setAddonForm((prev) => ({
                    ...prev,
                    module_key: event.target.value as CRMFeature,
                    display_name: prev.display_name || moduleLabel(event.target.value),
                  }))
                }
              />
            </FormField>
            <FormField label="Group">
              <Select
                value={addonForm.category}
                options={Object.entries(CATEGORY_LABELS).map(([value, label]) => ({ value, label }))}
                onChange={(event) => setAddonForm((prev) => ({ ...prev, category: event.target.value as ModuleCategory }))}
              />
            </FormField>
            <FormField label="Display name" required>
              <Input
                value={addonForm.display_name}
                onChange={(event) => setAddonForm((prev) => ({ ...prev, display_name: event.target.value }))}
              />
            </FormField>
            <FormField label="Price (₹)">
              <Input
                type="number"
                min={0}
                value={addonForm.price}
                onChange={(event) => setAddonForm((prev) => ({ ...prev, price: Number(event.target.value) }))}
              />
            </FormField>
            <FormFieldSpan>
              <FormField label="Description">
                <Textarea
                  value={addonForm.description ?? ''}
                  onChange={(event) => setAddonForm((prev) => ({ ...prev, description: event.target.value }))}
                />
              </FormField>
            </FormFieldSpan>
          </FormGrid>
          <Checkbox
            label="Active"
            description="Inactive modules are not offered on new subscriptions."
            checked={addonForm.is_active ?? true}
            onChange={(event) => setAddonForm((prev) => ({ ...prev, is_active: event.target.checked }))}
          />
        </Form>
      </Modal>
    </div>
  )
}

function RowActions({ name, active, onEdit, onToggle }: { name: string; active: boolean; onEdit: () => void; onToggle: () => void }) {
  return (
    <div className="flex items-center justify-end gap-1">
      <Button size="xs" variant="secondary" icon="fas fa-pen" onClick={onEdit}>
        Edit
      </Button>
      <Button size="xs" variant="ghost" onClick={onToggle} aria-label={`${active ? 'Deactivate' : 'Activate'} ${name}`}>
        {active ? 'Deactivate' : 'Activate'}
      </Button>
    </div>
  )
}

import type { SubscriptionAddonModule, SubscriptionPlanTemplate, SubscriptionType } from '@shared/types/subscription'
import type { CRMFeature } from '@shared/types/user'
import { OptionCard } from '@shared/components/ui/OptionCard'
import { formatCurrency, moduleDescription, moduleIcon, moduleLabel, planTotalPrice } from '@shared/utils/subscriptionUtils'

/** The subscription choices, shared by Add Organization and Create Subscription. */

const TYPES: Array<{ value: SubscriptionType; title: string; description: string; icon: string }> = [
  { value: 'trial', title: 'Trial', description: 'Short evaluation access with a set end date and grace period.', icon: 'fas fa-flask' },
  { value: 'subscription', title: 'Direct subscription', description: 'Paid access from day one, billed at the plan price.', icon: 'fas fa-file-invoice-dollar' },
]

const VISIBLE_MODULES = 6

export function SubscriptionTypePicker({ value, onChange }: { value: SubscriptionType; onChange: (type: SubscriptionType) => void }) {
  return (
    <div role="radiogroup" aria-label="Subscription type" className="grid auto-rows-fr gap-3 md:grid-cols-2">
      {TYPES.map((type) => (
        <OptionCard
          key={type.value}
          selected={value === type.value}
          onSelect={() => onChange(type.value)}
          title={type.title}
          description={type.description}
          icon={type.icon}
        />
      ))}
    </div>
  )
}

export function ModuleChips({ modules, limit }: { modules: CRMFeature[]; limit?: number }) {
  const shown = limit ? modules.slice(0, limit) : modules
  const hidden = modules.slice(shown.length)
  return (
    <span className="flex flex-wrap gap-1">
      {shown.map((key) => (
        <span key={key} className="rounded-md bg-neutral-100 px-1.5 py-0.5 text-[11px] font-medium text-neutral-600">
          {moduleLabel(key)}
        </span>
      ))}
      {hidden.length > 0 && (
        <span
          title={hidden.map(moduleLabel).join(', ')}
          className="rounded-md bg-primary/10 px-1.5 py-0.5 text-[11px] font-medium text-primary"
        >
          +{hidden.length} more
        </span>
      )}
    </span>
  )
}

export function PlanPicker({
  plans,
  addons,
  value,
  onChange,
}: {
  plans: SubscriptionPlanTemplate[]
  addons: SubscriptionAddonModule[]
  value: string
  onChange: (plan: SubscriptionPlanTemplate) => void
}) {
  if (plans.length === 0) {
    return <p className="text-xs text-neutral-500">No active plan is available. Create one in Plans first.</p>
  }
  return (
    <div role="radiogroup" aria-label="Plan" className="grid auto-rows-fr gap-3 md:grid-cols-2 xl:grid-cols-3">
      {plans.map((plan) => (
        <OptionCard
          key={plan.id}
          selected={value === plan.id}
          onSelect={() => onChange(plan)}
          title={plan.name}
          description={plan.description ?? 'Subscription plan'}
          aside={formatCurrency(planTotalPrice(plan, addons))}
        >
          <ModuleChips modules={plan.included_modules} limit={VISIBLE_MODULES} />
        </OptionCard>
      ))}
    </div>
  )
}

export function AddonPicker({
  addons,
  selected,
  onToggle,
}: {
  addons: SubscriptionAddonModule[]
  selected: CRMFeature[]
  onToggle: (moduleKey: CRMFeature) => void
}) {
  if (addons.length === 0) {
    return <p className="text-xs text-neutral-500">This plan already includes every module.</p>
  }
  return (
    <div className="grid auto-rows-fr gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {addons.map((addon) => (
        <OptionCard
          key={addon.id}
          role="checkbox"
          selected={selected.includes(addon.module_key)}
          onSelect={() => onToggle(addon.module_key)}
          title={addon.display_name}
          description={addon.description ?? moduleDescription(addon.module_key)}
          icon={addon.icon ?? moduleIcon(addon.module_key)}
          aside={formatCurrency(addon.price)}
        />
      ))}
    </div>
  )
}

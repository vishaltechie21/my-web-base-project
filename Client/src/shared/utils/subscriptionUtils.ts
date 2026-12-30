import { FEATURE_DESCRIPTIONS, FEATURE_ICONS } from './features'
import type {
  SubscriptionAddonModule,
  SubscriptionPlanTemplate,
  SubscriptionStatus,
  SubscriptionType,
} from '@shared/types/subscription'
import type { CRMFeature } from '@shared/types/user'

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value)
}

/** What a plan costs: its base price plus the price of every module in it. */
export function planTotalPrice(
  plan: Pick<SubscriptionPlanTemplate, 'base_price' | 'included_modules'>,
  addons: SubscriptionAddonModule[]
): number {
  return addons.reduce(
    (total, addon) => (plan.included_modules.includes(addon.module_key) ? total + addon.price : total),
    plan.base_price
  )
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return 'Not set'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Invalid date'
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

export function daysBetween(start: string, end: string): number {
  const startDate = new Date(start)
  const endDate = new Date(end)
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) return 0
  return Math.max(1, Math.ceil((endDate.getTime() - startDate.getTime()) / (24 * 60 * 60 * 1000)))
}

export function daysRemaining(end: string | null | undefined): number {
  if (!end) return 0
  const endDate = new Date(end)
  if (Number.isNaN(endDate.getTime())) return 0
  return Math.ceil((endDate.getTime() - Date.now()) / (24 * 60 * 60 * 1000))
}

export function progressPercent(start: string, end: string): number {
  const total = daysBetween(start, end)
  const remaining = Math.max(0, daysRemaining(end))
  const used = Math.max(0, total - remaining)
  return Math.min(100, Math.max(0, Math.round((used / total) * 100)))
}

export function moduleLabel(moduleKey: CRMFeature | string): string {
  return moduleKey
    .replace(/_btn$/, '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
    .replace(/\bHrms\b/g, 'HRMS')
}

export function moduleIcon(moduleKey: CRMFeature | string): string {
  return FEATURE_ICONS[moduleKey as CRMFeature] ?? 'fas fa-cube'
}

export function moduleDescription(moduleKey: CRMFeature | string): string {
  return FEATURE_DESCRIPTIONS[moduleKey as CRMFeature] ?? 'Subscription-controlled module access'
}

export function statusBadgeClass(status: SubscriptionStatus): string {
  switch (status) {
    case 'active':
      return 'bg-success/10 text-success'
    case 'grace':
      return 'bg-warning/10 text-warning'
    case 'expired':
      return 'bg-error/10 text-error'
    case 'frozen':
      return 'bg-neutral-200 text-neutral-700'
    case 'cancelled':
      return 'bg-neutral-100 text-neutral-500'
    default:
      return 'bg-neutral-100 text-neutral-600'
  }
}

export function requestStatusBadgeClass(status: string): string {
  switch (status) {
    case 'approved':
      return 'bg-success/10 text-success'
    case 'rejected':
      return 'bg-error/10 text-error'
    default:
      return 'bg-warning/10 text-warning'
  }
}

export function subscriptionTypeBadgeClass(type: SubscriptionType): string {
  return type === 'trial' ? 'bg-blue-50 text-blue-700' : 'bg-primary/10 text-primary-700'
}


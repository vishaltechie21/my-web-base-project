/**
 * The stages a deal goes through. Each company may have its own.
 * `key` is what is saved on the deal and never changes, `label` is what people see.
 * The same rules as `Server/src/services/dealStageRules.ts`, which has the last word.
 */

/** What is asked when a deal is moved to the stage. */
export type StageForm = 'none' | 'project' | 'visit' | 'quotation' | 'unit_hold' | 'won_unit' | 'won_amount' | 'lost'
export type StageColor = 'success' | 'primary' | 'info' | 'warning' | 'error' | 'purple' | 'neutral'

export interface DealStage {
  key: string
  label: string
  form: StageForm
  color: StageColor
  active: boolean
}
/** A new stage has no key yet: the server makes it from the name. */
export type DraftStage = Omit<DealStage, 'key'> & { key?: string }

export interface DealStageSettings {
  stages: DealStage[]
  /** `null` while the company has never changed its stages. */
  updatedAt: string | null
}

const FIRST_STAGE = 'Qualified'
const WON = 'Closed Won'
const LOST = 'Closed Lost'

/** What a company has that never changed its stages. */
export const DEFAULT_STAGES: DealStage[] = [
  { key: FIRST_STAGE, label: FIRST_STAGE, form: 'project', color: 'success', active: true },
  { key: 'Site Visit', label: 'Site Visit', form: 'visit', color: 'primary', active: true },
  { key: 'Quotation', label: 'Quotation', form: 'quotation', color: 'info', active: true },
  { key: 'Negotiation', label: 'Negotiation', form: 'unit_hold', color: 'warning', active: true },
  { key: WON, label: WON, form: 'won_unit', color: 'success', active: true },
  { key: LOST, label: LOST, form: 'lost', color: 'error', active: true },
]

const ICONS: Record<string, string> = {
  [FIRST_STAGE]: 'fa-check-circle',
  'Site Visit': 'fa-map-marked-alt',
  Quotation: 'fa-file-invoice-dollar',
  Negotiation: 'fa-handshake',
  [WON]: 'fa-thumbs-up',
  [LOST]: 'fa-thumbs-down',
}
const BADGES: Record<StageColor, string> = {
  success: 'bg-success-light text-success-dark border-success',
  primary: 'bg-primary-100 text-primary-700 border-primary',
  info: 'bg-info-light text-info-dark border-info',
  warning: 'bg-warning-light text-warning-dark border-warning',
  error: 'bg-error-light text-error-dark border-error',
  purple: 'bg-purple-50 text-purple-800 border-purple-200',
  neutral: 'bg-neutral-100 text-neutral-700 border-neutral-200',
}

export const isClosedStage = (key: string | null | undefined) => key === WON || key === LOST
/** Won, lost and the first stage are always there. */
export const isFixedStage = (key: string | undefined) => key === FIRST_STAGE || isClosedStage(key)
export const stageIcon = (key: string | undefined) => ICONS[key ?? ''] ?? 'fa-circle-dot'

/** A deal without a stage is in the first one. */
export const stageOf = (key: string | null | undefined, stages: DealStage[]) => stages.find((stage) => stage.key === (key || FIRST_STAGE))
/** A stage nobody knows is shown by its key, never as a blank. */
export const stageLabel = (key: string | null | undefined, stages: DealStage[]) => stageOf(key, stages)?.label ?? String(key)

export function stageBadgeClass(key: string | null | undefined, stages: DealStage[]): string {
  if (key === WON) return 'bg-success text-white border-success'
  if (key === LOST) return 'bg-error text-white border-error'
  return BADGES[stageOf(key, stages)?.color ?? 'neutral'] ?? BADGES.neutral
}

/** The stages of the bar on a deal. The one the deal is in is shown even when it is switched off. */
export const stagesFor = (key: string | null | undefined, stages: DealStage[]) => {
  const shown = stages.filter((stage) => stage.active || stage.key === (key || FIRST_STAGE))
  return shown.length > 0 ? shown : DEFAULT_STAGES
}
/** Where an open deal can be. */
export const openStages = (stages: DealStage[]) => stages.filter(({ key, active }) => active && !isClosedStage(key))

/** The saved order of cards. A card that is new since then goes to its usual place. */
export function orderCards(saved: string[], all: string[]): string[] {
  const order = saved.filter((id, index) => all.includes(id) && saved.indexOf(id) === index)
  all.forEach((id, index) => {
    if (!order.includes(id)) order.splice(index === 0 ? 0 : order.indexOf(all[index - 1]) + 1, 0, id)
  })
  return order
}

// ── Starting points on the settings page ───────────────────────────────────────

const first = (label: string): DraftStage => ({ key: FIRST_STAGE, label, form: 'none', color: 'success', active: true })
const step = (label: string, color: StageColor): DraftStage => ({ label, form: 'none', color, active: true })
const closed = (won: string, lost: string): DraftStage[] => [
  { key: WON, label: won, form: 'won_amount', color: 'success', active: true },
  { key: LOST, label: lost, form: 'lost', color: 'error', active: true },
]

export const STAGE_SETS: { id: string; name: string; icon: string; stages: DraftStage[] }[] = [
  { id: 'property', name: 'Real estate', icon: 'fa-building', stages: DEFAULT_STAGES },
  {
    id: 'loan', name: 'Loan agency', icon: 'fa-hand-holding-dollar',
    stages: [first('Interested'), step('Documents Collected', 'primary'), step('Sent to Bank', 'info'), step('Sanctioned', 'warning'), ...closed('Loan Disbursed', 'Rejected')],
  },
  {
    id: 'insurance', name: 'Insurance', icon: 'fa-shield-halved',
    stages: [first('Interested'), step('Needs Discussed', 'primary'), step('Quote Shared', 'info'), step('Proposal Filled', 'warning'), ...closed('Policy Issued', 'Not Taken')],
  },
  {
    id: 'software', name: 'Software or product', icon: 'fa-laptop-code',
    stages: [first('Interested'), step('Demo Given', 'primary'), step('On Trial', 'purple'), step('Price Shared', 'info'), step('Final Talk', 'warning'), ...closed('Sold', 'Not Sold')],
  },
  {
    id: 'sales', name: 'General sales', icon: 'fa-briefcase',
    stages: [first('Interested'), step('Meeting Done', 'primary'), step('Quote Shared', 'info'), ...closed('Won', 'Lost')],
  },
]

/** Puts a set over the stages there are. Nothing is lost: what the set does not have is switched off. */
export function applyStageSet(set: DraftStage[], current: DraftStage[]): DraftStage[] {
  const same = (label: string) => current.find(({ key }) => key?.toLowerCase() === label.toLowerCase())
  const chosen = set.map((stage) => ({ ...stage, key: stage.key ?? same(stage.label)?.key }))
  const keys = new Set(chosen.map(({ key }) => key).filter(Boolean))
  // The last two are won and lost.
  const rest = current.filter(({ key }) => key && !keys.has(key)).map((stage) => ({ ...stage, active: false }))
  return [...chosen.slice(0, -2), ...rest, ...chosen.slice(-2)]
}

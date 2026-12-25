import type { ReactNode } from 'react'
import { StatCard } from '@shared/components/StatCards'
import type { ModuleStatTone } from '@shared/components/ui/ModuleStatCard'

/**
 * A single headline figure — the tiles above a worklist or a stock page.
 *
 * This no longer draws anything itself. It is a thin adapter onto the app-wide
 * `StatCard`, so a hospital tile and a CRM or HRMS card are the same component
 * and cannot drift apart. The props are kept exactly as they were purely so
 * the ten screens already using this do not have to change.
 *
 * Prefer `StatCard` directly in new code.
 */
export interface StatTileProps {
  label: string
  value: ReactNode
  icon: string
  hint?: string
  /**
   * Tailwind classes for the icon bubble, e.g. `bg-rose-50 text-rose-600`.
   *
   * Kept for the existing call sites, but it is now read as a hint rather than
   * applied literally: the colour word is mapped onto the shared card's tone
   * so every module draws its accents from one palette.
   */
  accentClass?: string
  /** `compact` stacks label above value with a small inline icon. */
  variant?: 'default' | 'compact'
}

/**
 * The accent classes in use are all `bg-<colour>-50 text-<colour>-600`, so the
 * colour word is the whole signal. Anything unrecognised falls back to the
 * brand tone rather than rendering an uncoloured card.
 */
const TONE_PATTERNS: ReadonlyArray<readonly [RegExp, ModuleStatTone]> = [
  [/primary|teal/, 'primary'],
  [/rose|red|pink/, 'rose'],
  [/amber|yellow|orange/, 'amber'],
  [/emerald|green|lime/, 'emerald'],
  [/sky|blue|cyan/, 'sky'],
  [/purple|violet|fuchsia/, 'purple'],
  [/indigo/, 'indigo'],
  [/neutral|slate|gray|grey|zinc|stone/, 'neutral'],
]

function toneFromAccent(accentClass: string | undefined): ModuleStatTone {
  if (!accentClass) return 'primary'
  for (const [pattern, tone] of TONE_PATTERNS) {
    if (pattern.test(accentClass)) return tone
  }
  return 'primary'
}

export function StatTile({
  label,
  value,
  icon,
  hint,
  accentClass,
  variant = 'compact',
}: StatTileProps) {
  return (
    <StatCard
      title={label}
      value={value}
      icon={icon}
      subtext={hint}
      color={toneFromAccent(accentClass)}
      // The old `compact` variant was a slimmer card with the label stacked
      // above the value — which is what the shared card's `minimal` already
      // is, so the two converge here instead of staying two designs.
      minimal={variant === 'compact'}
    />
  )
}

export default StatTile

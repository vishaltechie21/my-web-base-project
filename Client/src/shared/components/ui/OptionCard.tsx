import React from 'react'
import { cn } from '@shared/utils/cn'

export interface OptionCardProps {
  selected: boolean
  onSelect: () => void
  title: React.ReactNode
  description?: React.ReactNode
  /** FontAwesome class shown before the title. */
  icon?: string
  /** Right of the title: a price or a badge. */
  aside?: React.ReactNode
  disabled?: boolean
  /** `checkbox` when several cards can be on together. */
  role?: 'radio' | 'checkbox'
  children?: React.ReactNode
}

/**
 * One choice drawn as a card. It fills its grid cell and keeps two lines for
 * the description, so a row of cards lines up whatever the text length.
 */
export function OptionCard({
  selected,
  onSelect,
  title,
  description,
  icon,
  aside,
  disabled = false,
  role = 'radio',
  children,
}: OptionCardProps) {
  return (
    <button
      type="button"
      role={role}
      aria-checked={selected}
      disabled={disabled}
      onClick={onSelect}
      className={cn(
        'flex h-full w-full cursor-pointer flex-col rounded-lg border p-3 text-left transition-colors',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-60',
        selected ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'border-neutral-200 bg-white hover:border-primary/50'
      )}
    >
      <span className="flex w-full items-start gap-2">
        <span
          aria-hidden
          className={cn(
            'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center border',
            role === 'radio' ? 'rounded-full' : 'rounded',
            selected ? 'border-primary bg-primary text-white' : 'border-neutral-300 bg-white'
          )}
        >
          {selected && <i className="fas fa-check text-[8px]" />}
        </span>
        <span className="min-w-0 flex-1 text-sm font-semibold text-neutral-900">
          {icon && <i className={cn(icon, 'mr-1.5 text-xs text-primary')} aria-hidden />}
          {title}
        </span>
        {aside && <span className="shrink-0 text-sm font-semibold text-neutral-900">{aside}</span>}
      </span>
      {description && (
        <span className="mt-1 line-clamp-2 min-h-[2lh] pl-6 text-xs text-neutral-500">{description}</span>
      )}
      {children && <span className="mt-2 block pl-6">{children}</span>}
    </button>
  )
}

export default OptionCard

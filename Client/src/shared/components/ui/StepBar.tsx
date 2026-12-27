import { cn } from '@shared/utils/cn'

export interface StepBarProps {
  steps: readonly string[]
  /** Position of the open step, counted from 0. */
  current: number
  /** Called with a finished step, so the user can go back to it. */
  onStepClick?: (index: number) => void
  className?: string
}

/** Progress of a multi-step form: every step gets the same width. */
export function StepBar({ steps, current, onStepClick, className }: StepBarProps) {
  return (
    <nav aria-label="Progress" className={cn('rounded-xl border border-neutral-200 bg-white px-3 py-2.5 sm:px-4', className)}>
      <ol className="flex">
        {steps.map((label, index) => {
          const isDone = index < current
          const isCurrent = index === current
          return (
            <li key={label} className="relative min-w-0 flex-1" aria-current={isCurrent ? 'step' : undefined}>
              {index > 0 && (
                <span
                  aria-hidden
                  className={cn(
                    'absolute right-[calc(50%+1.125rem)] left-[calc(-50%+1.125rem)] top-3 h-0.5 rounded',
                    index <= current ? 'bg-primary' : 'bg-neutral-200'
                  )}
                />
              )}
              <button
                type="button"
                disabled={!isDone || !onStepClick}
                onClick={() => onStepClick?.(index)}
                className="flex w-full flex-col items-center gap-1 enabled:cursor-pointer"
              >
                <span
                  className={cn(
                    'flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold',
                    isCurrent && 'bg-primary text-white ring-4 ring-primary/15',
                    isDone && 'bg-primary text-white',
                    !isCurrent && !isDone && 'bg-neutral-100 text-neutral-500'
                  )}
                >
                  {isDone ? <i className="fas fa-check text-[10px]" aria-hidden /> : index + 1}
                </span>
                <span
                  className={cn(
                    'w-full truncate px-0.5 text-center text-[11px] sm:text-xs',
                    isCurrent ? 'font-semibold text-primary' : 'text-neutral-500'
                  )}
                >
                  {label}
                </span>
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

export default StepBar

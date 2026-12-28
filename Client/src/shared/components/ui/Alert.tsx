import React from 'react'
import { cn } from '@shared/utils/cn'

export type AlertTone = 'error' | 'success' | 'warning' | 'info'

const TONES: Record<AlertTone, { box: string; icon: string }> = {
  error: { box: 'border-error/30 bg-error/5 text-error-dark', icon: 'fas fa-circle-exclamation text-error' },
  success: { box: 'border-success/30 bg-success/5 text-success-dark', icon: 'fas fa-circle-check text-success' },
  warning: { box: 'border-warning/40 bg-warning/5 text-warning-dark', icon: 'fas fa-triangle-exclamation text-warning' },
  info: { box: 'border-primary/20 bg-primary/5 text-primary-dark', icon: 'fas fa-circle-info text-primary' },
}

export interface AlertProps {
  tone?: AlertTone
  children: React.ReactNode
  /** Right-hand slot, such as a Retry button. */
  action?: React.ReactNode
  className?: string
}

/** One message inside a page, for a problem or a result that should stay visible. */
export function Alert({ tone = 'error', children, action, className }: AlertProps) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn('flex items-center gap-2.5 rounded-lg border px-3 py-2 text-xs font-medium', TONES[tone].box, className)}
    >
      <i className={cn(TONES[tone].icon, 'shrink-0')} aria-hidden />
      <div className="min-w-0 flex-1">{children}</div>
      {action}
    </div>
  )
}

export default Alert

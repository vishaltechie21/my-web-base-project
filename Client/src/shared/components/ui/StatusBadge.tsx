import React from 'react'

export type StatusBadgeVariant =
  | 'pending'
  | 'in_progress'
  | 'completed'
  | 'approved'
  | 'rejected'
  | 'cancelled'
  | 'active'
  | 'inactive'
  | 'info'
  | 'neutral'

export interface StatusBadgeProps {
  status: StatusBadgeVariant | string
  label?: string
  size?: 'sm' | 'md'
  showIcon?: boolean
  className?: string
}

interface StatusConfig {
  badgeClass: string
  iconClass: string
  defaultLabel: string
}

const STATUS_MAP: Record<string, StatusConfig> = {
  pending: {
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    iconClass: 'fa-clock',
    defaultLabel: 'Pending',
  },
  in_progress: {
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
    iconClass: 'fa-spinner',
    defaultLabel: 'In Progress',
  },
  completed: {
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    iconClass: 'fa-check-circle',
    defaultLabel: 'Completed',
  },
  approved: {
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    iconClass: 'fa-check-circle',
    defaultLabel: 'Approved',
  },
  rejected: {
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
    iconClass: 'fa-times-circle',
    defaultLabel: 'Rejected',
  },
  cancelled: {
    badgeClass: 'bg-neutral-100 text-neutral-700 border-neutral-300',
    iconClass: 'fa-ban',
    defaultLabel: 'Cancelled',
  },
  active: {
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    iconClass: 'fa-check-circle',
    defaultLabel: 'Active',
  },
  inactive: {
    badgeClass: 'bg-neutral-100 text-neutral-700 border-neutral-300',
    iconClass: 'fa-pause-circle',
    defaultLabel: 'Inactive',
  },
  info: {
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
    iconClass: 'fa-info-circle',
    defaultLabel: 'Info',
  },
  neutral: {
    badgeClass: 'bg-neutral-100 text-neutral-700 border-neutral-300',
    iconClass: 'fa-circle',
    defaultLabel: 'Unknown',
  },
}

export function StatusBadge({
  status,
  label,
  size = 'sm',
  showIcon = true,
  className = '',
}: StatusBadgeProps) {
  const normalized = (status || 'neutral').toLowerCase().trim()
  const config = STATUS_MAP[normalized] || {
    badgeClass: STATUS_MAP.neutral.badgeClass,
    iconClass: 'fa-tag',
    defaultLabel: status ? status.charAt(0).toUpperCase() + status.slice(1) : 'Unknown',
  }

  const sizeClass =
    size === 'md'
      ? 'px-2.5 py-1 text-xs gap-1.5'
      : 'px-2 py-0.5 text-[11px] gap-1'

  return (
    <span
      className={`inline-flex items-center font-semibold rounded-full border whitespace-nowrap ${sizeClass} ${config.badgeClass} ${className}`}
    >
      {showIcon && (
        <i className={`fas ${config.iconClass} text-[10px] shrink-0`} aria-hidden="true" />
      )}
      <span>{label || config.defaultLabel}</span>
    </span>
  )
}

export default StatusBadge

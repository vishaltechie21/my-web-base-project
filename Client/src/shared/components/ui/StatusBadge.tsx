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
  status?: StatusBadgeVariant | string
  label?: string
  tone?: 'neutral' | 'blue' | 'purple' | 'teal' | 'amber' | 'rose' | string
  size?: 'sm' | 'md'
  showIcon?: boolean
  className?: string
}

interface StatusConfig {
  badgeClass: string
  iconClass: string
  defaultLabel: string
}

const TONE_MAP: Record<string, StatusConfig> = {
  teal: {
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
    iconClass: 'fa-check-circle',
    defaultLabel: 'Active',
  },
  blue: {
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
    iconClass: 'fa-info-circle',
    defaultLabel: 'Info',
  },
  purple: {
    badgeClass: 'bg-purple-50 text-purple-800 border-purple-200',
    iconClass: 'fa-shield',
    defaultLabel: 'Admin',
  },
  amber: {
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    iconClass: 'fa-clock',
    defaultLabel: 'Pending',
  },
  rose: {
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
    iconClass: 'fa-circle-exclamation',
    defaultLabel: 'Action Required',
  },
  neutral: {
    badgeClass: 'bg-neutral-100 text-neutral-700 border-neutral-300',
    iconClass: 'fa-circle',
    defaultLabel: 'Neutral',
  },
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
  tone,
  size = 'sm',
  showIcon = true,
  className = '',
}: StatusBadgeProps) {
  const toneConfig = tone ? TONE_MAP[tone.toLowerCase().trim()] : null
  const normalized = (status || tone || 'neutral').toLowerCase().trim()
  const config = toneConfig || STATUS_MAP[normalized] || {
    badgeClass: STATUS_MAP.neutral.badgeClass,
    iconClass: 'fa-tag',
    defaultLabel: status || tone ? String(status || tone).charAt(0).toUpperCase() + String(status || tone).slice(1) : 'Unknown',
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

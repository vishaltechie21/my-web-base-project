import React from 'react'

export interface LeaveTypeChipProps {
  name?: string | null
  isShortLeave?: boolean
  size?: 'sm' | 'md'
  className?: string
}

function getChipStyle(name: string, isShortLeave?: boolean): { classes: string; icon: string } {
  if (isShortLeave) {
    return {
      classes: 'bg-sky-50 text-sky-800 border-sky-200',
      icon: 'fa-clock',
    }
  }

  const lower = name.toLowerCase()
  if (lower.includes('sick') || lower.includes('medical')) {
    return {
      classes: 'bg-rose-50 text-rose-800 border-rose-200',
      icon: 'fa-notes-medical',
    }
  }
  if (lower.includes('earned') || lower.includes('privilege') || lower.includes('annual')) {
    return {
      classes: 'bg-indigo-50 text-indigo-800 border-indigo-200',
      icon: 'fa-calendar-check',
    }
  }
  if (lower.includes('maternity') || lower.includes('paternity') || lower.includes('parental')) {
    return {
      classes: 'bg-purple-50 text-purple-800 border-purple-200',
      icon: 'fa-heart',
    }
  }
  if (lower.includes('emergency') || lower.includes('unpaid') || lower.includes('lop')) {
    return {
      classes: 'bg-amber-50 text-amber-800 border-amber-200',
      icon: 'fa-exclamation-circle',
    }
  }

  return {
    classes: 'bg-teal-50 text-teal-800 border-teal-200',
    icon: 'fa-tag',
  }
}

export function LeaveTypeChip({
  name,
  isShortLeave = false,
  size = 'sm',
  className = '',
}: LeaveTypeChipProps) {
  const displayName = name?.trim() || 'Leave'
  const { classes, icon } = getChipStyle(displayName, isShortLeave)

  const sizeClass =
    size === 'md'
      ? 'px-2.5 py-1 text-xs gap-1.5'
      : 'px-2 py-0.5 text-[11px] gap-1'

  return (
    <span
      className={`inline-flex items-center font-medium rounded-md border whitespace-nowrap max-w-full ${sizeClass} ${classes} ${className}`}
      title={displayName}
    >
      <i className={`fas ${icon} text-[10px] shrink-0`} aria-hidden="true" />
      <span className="truncate">{displayName}</span>
    </span>
  )
}

export default LeaveTypeChip

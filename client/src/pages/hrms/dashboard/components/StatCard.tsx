import React from 'react'

interface StatCardProps {
  title: string
  value: number | string
  icon: string
  variant?: 'primary' | 'success' | 'warning' | 'error' | 'info' | 'purple'
  onClick?: () => void
  isActive?: boolean
  subtitle?: string
}

const accentStyles: Record<string, { iconColor: string; valueColor: string; bg: string; ring: string; surface: string }> = {
  primary: { iconColor: 'text-primary', valueColor: 'text-primary', bg: 'bg-primary/10', ring: 'ring-primary/15', surface: 'from-primary/10 via-white to-white' },
  success: { iconColor: 'text-success', valueColor: 'text-success', bg: 'bg-success/10', ring: 'ring-success/15', surface: 'from-success/10 via-white to-white' },
  warning: { iconColor: 'text-warning', valueColor: 'text-warning', bg: 'bg-warning/10', ring: 'ring-warning/15', surface: 'from-warning/10 via-white to-white' },
  error: { iconColor: 'text-error', valueColor: 'text-error', bg: 'bg-error/10', ring: 'ring-error/15', surface: 'from-error/10 via-white to-white' },
  info: { iconColor: 'text-info', valueColor: 'text-info', bg: 'bg-info/10', ring: 'ring-info/15', surface: 'from-info/10 via-white to-white' },
  purple: { iconColor: 'text-purple-600', valueColor: 'text-purple-600', bg: 'bg-purple-100', ring: 'ring-purple-200', surface: 'from-purple-100 via-white to-white' },
}

export function StatCard({ title, value, icon, variant = 'primary', onClick, isActive, subtitle }: StatCardProps) {
  const s = accentStyles[variant] || accentStyles.primary
  const isImageIcon = icon.startsWith('/') || icon.includes('.svg') || icon.includes('.png') || icon.includes('.jpg')

  const handleClick = (e: React.MouseEvent) => {
    if (!onClick) return
    e.preventDefault()
    e.stopPropagation()
    onClick()
  }

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (!onClick) return
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      event.stopPropagation()
      onClick()
    }
  }

  return (
    <div
      className={`group rounded-[1.625rem] border border-neutral-200/80 bg-gradient-to-br ${s.surface} p-5 shadow-[0_1.125rem_2.8125rem_rgba(15,23,42,0.05)] ring-1 ${s.ring} transition-all duration-200 ${
        isActive
          ? 'border-primary shadow-[0_24px_55px_rgba(37,99,235,0.16)] translate-y-[-4px]'
          : onClick
            ? 'cursor-pointer hover:-translate-y-1 hover:shadow-[0_24px_55px_rgba(15,23,42,0.1)] hover:border-neutral-300'
            : ''
      }`}
      onClick={handleClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={handleKeyDown}
    >
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.28em] text-neutral-400">{title}</p>
          {subtitle && <p className="mt-3 text-sm font-medium leading-6 text-neutral-500 break-words">{subtitle}</p>}
        </div>
        <div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${s.bg} flex-shrink-0`}>
          {isImageIcon ? (
            <img src={icon.startsWith('/') ? icon : `/${icon}`} alt={title} className="w-5 h-5 object-contain" />
          ) : (
            <i className={`${icon} text-lg ${s.iconColor}`}></i>
          )}
        </div>
      </div>
      <div className="flex items-end justify-between gap-4">
        <p className={`text-4xl leading-none font-black tracking-tight ${s.valueColor}`}>{value}</p>
        <span className="rounded-full bg-white/80 px-3 py-1 text-[0.6875rem] font-semibold uppercase tracking-[0.22em] text-neutral-400 shadow-sm">
          Live
        </span>
      </div>
    </div>
  )
}




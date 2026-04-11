interface StatCardProps {
  title: string
  value: number | string
  icon: string
  variant?: 'primary' | 'success' | 'warning' | 'error' | 'info'
  onClick?: () => void
  infoTooltip?: string
}

const VARIANT_MAP: Record<Required<StatCardProps>['variant'], string> = {
  primary: 'bg-primary',
  success: 'bg-success',
  warning: 'bg-warning',
  error: 'bg-error',
  info: 'bg-info'
}

export function StatCard({ title, value, icon, variant = 'primary', onClick, infoTooltip }: StatCardProps) {
  const colorClass = VARIANT_MAP[variant] || VARIANT_MAP.primary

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
      className={`bg-background-secondary p-6 rounded-lg shadow-lg border ${
        onClick ? 'cursor-pointer hover:shadow-xl transition-shadow' : ''
      }`}
      onClick={handleClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={handleKeyDown}
    >
      <div className="flex items-center justify-between mb-4">
        <div className={`${colorClass} w-12 h-12 rounded-lg flex items-center justify-center`}>
          <i className={`${icon} text-white text-xl`}></i>
        </div>
        <div className="text-3xl font-bold text-neutral-800">{value}</div>
      </div>
      <h3 className="text-lg font-semibold text-neutral-900 flex items-center">
        {title}
        {infoTooltip && (
          <i className="fas fa-info-circle text-neutral-400 hover:text-neutral-600 text-sm ml-2" title={infoTooltip}></i>
        )}
      </h3>
    </div>
  )
}



import React from 'react'

export interface MetricCardProps {
  title: string
  value: string | number
  icon?: React.ReactNode
  subtitle?: string
  onClick?: () => void
  isActive?: boolean
  className?: string
  valueClassName?: string
}

export const MetricCard: React.FC<MetricCardProps> = ({
  title,
  value,
  icon,
  subtitle,
  onClick,
  isActive = false,
  className = '',
  valueClassName = 'text-success'
}) => {
  return (
    <article
      onClick={onClick}
      className={`bg-[linear-gradient(180deg,_#ffffff,_#f7fcf8)] p-4 rounded-[16px] transition-all duration-200 shadow-sm ${
        isActive
          ? 'border-2 border-success ring-2 ring-success/20 shadow-xl'
          : onClick
            ? 'border border-[#d8ead9] hover:shadow-lg hover:border-success/40 cursor-pointer'
            : 'border border-[#d8ead9]'
      } ${className}`}
    >
      <div className="mb-3 flex items-start justify-between">
        <p className="text-xs font-medium text-neutral-500 truncate uppercase tracking-[0.12em]">{title}</p>
        {icon ? (
          <div className="w-10 h-10 bg-success/10 rounded-lg flex items-center justify-center flex-shrink-0">
            {typeof icon === 'string' ? (
              <i className={`${icon} text-success text-lg`} />
            ) : (
              <div className="text-success">{icon}</div>
            )}
          </div>
        ) : null}
      </div>
      <p className={`text-2xl font-bold ${valueClassName}`}>{value}</p>
      {subtitle ? <p className="mt-2 text-xs text-neutral-500">{subtitle}</p> : null}
    </article>
  )
}

export default MetricCard

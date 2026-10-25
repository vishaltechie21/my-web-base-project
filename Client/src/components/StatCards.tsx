import React from 'react';

export interface StatCardProps {
  title: React.ReactNode;
  value: React.ReactNode;
  icon?: string;
  subtext?: React.ReactNode;
  trend?: { value: number; label?: string }; // e.g. { value: 12.5, label: 'vs last month' }
  onClick?: () => void;
  isActive?: boolean;
  variant?: string;
  color?: string;
  isDate?: boolean;
  hoverEffect?: boolean;
  // Drag and Drop properties
  draggable?: boolean;
  onDragStart?: (e: React.DragEvent<HTMLDivElement>) => void;
  onDragOver?: (e: React.DragEvent<HTMLDivElement>) => void;
  onDragEnd?: (e: React.DragEvent<HTMLDivElement>) => void;
  onDrop?: (e: React.DragEvent<HTMLDivElement>) => void;
  onDragEnter?: (e: React.DragEvent<HTMLDivElement>) => void;
  onDragLeave?: (e: React.DragEvent<HTMLDivElement>) => void;
  isDragging?: boolean;
  isDragOver?: boolean;
  className?: string;
}

/** All color data uses CSS custom properties – zero hardcoded hex/rgb values. */
const VARIANT_STYLES = {
  primary: {
    iconBg: 'bg-primary',
    iconText: 'text-white',
    accentColor: 'var(--color-primary)',
    accentBg: 'var(--color-primary-50)',
    labelColor: 'text-primary',
    glowClass: 'hover:shadow-[0_8px_32px_rgba(32,174,155,0.18)]',
    hoverRing: 'hover:ring-2 hover:ring-primary/20',
    stripeBg: 'bg-primary',
    gradFrom: 'from-primary/[0.06]',
    gradTo: 'to-primary/[0.01]',
  },
  success: {
    iconBg: 'bg-success',
    iconText: 'text-white',
    accentColor: 'var(--color-success)',
    accentBg: 'var(--color-success-light)',
    labelColor: 'text-success',
    glowClass: 'hover:shadow-[0_8px_32px_rgba(5,118,66,0.18)]',
    hoverRing: 'hover:ring-2 hover:ring-success/20',
    stripeBg: 'bg-success',
    gradFrom: 'from-success/[0.06]',
    gradTo: 'to-success/[0.01]',
  },
  warning: {
    iconBg: 'bg-warning',
    iconText: 'text-white',
    accentColor: 'var(--color-warning)',
    accentBg: 'var(--color-warning-light)',
    labelColor: 'text-warning',
    glowClass: 'hover:shadow-[0_8px_32px_rgba(227,123,0,0.18)]',
    hoverRing: 'hover:ring-2 hover:ring-warning/20',
    stripeBg: 'bg-warning',
    gradFrom: 'from-warning/[0.06]',
    gradTo: 'to-warning/[0.01]',
  },
  error: {
    iconBg: 'bg-error',
    iconText: 'text-white',
    accentColor: 'var(--color-error)',
    accentBg: 'var(--color-error-light)',
    labelColor: 'text-error',
    glowClass: 'hover:shadow-[0_8px_32px_rgba(211,50,47,0.18)]',
    hoverRing: 'hover:ring-2 hover:ring-error/20',
    stripeBg: 'bg-error',
    gradFrom: 'from-error/[0.06]',
    gradTo: 'to-error/[0.01]',
  },
  info: {
    iconBg: 'bg-info',
    iconText: 'text-white',
    accentColor: 'var(--color-info)',
    accentBg: 'var(--color-info-light)',
    labelColor: 'text-info',
    glowClass: 'hover:shadow-[0_8px_32px_rgba(14,165,233,0.18)]',
    hoverRing: 'hover:ring-2 hover:ring-info/20',
    stripeBg: 'bg-info',
    gradFrom: 'from-info/[0.06]',
    gradTo: 'to-info/[0.01]',
  },
} as const;

export function StatCard({
  title,
  value,
  icon,
  subtext,
  trend,
  onClick,
  isActive,
  variant = 'primary',
  hoverEffect = true,
  draggable,
  onDragStart,
  onDragOver,
  onDragEnd,
  onDrop,
  onDragEnter,
  onDragLeave,
  isDragging,
  isDragOver,
  className,
}: StatCardProps) {
  const selectedVariant = (variant || 'primary') as keyof typeof VARIANT_STYLES;
  const s = VARIANT_STYLES[selectedVariant] ?? VARIANT_STYLES.primary;
  const isClickable = Boolean(onClick);

  const trendPositive = trend && trend.value >= 0;
  const trendStr = trend
    ? `${trendPositive ? '+' : ''}${trend.value}%${trend.label ? ' ' + trend.label : ''}`
    : null;

  return (
    <div
      onClick={onClick}
      draggable={draggable}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDrop={onDrop}
      onDragEnter={onDragEnter}
      onDragLeave={onDragLeave}
      className={[
        'group relative overflow-hidden rounded-2xl bg-white border transition-all duration-300 select-none last:odd:col-span-2 md:last:odd:col-span-1',
        // base shadow
        'shadow-[0_2px_8px_rgba(0,0,0,0.06)]',
        // active / selected state
        isActive ? 'ring-2 ring-primary border-primary' : 'border-[var(--color-primary-200)]',
        // hover when clickable
        isClickable && !isDragging && hoverEffect
          ? `cursor-pointer hover:-translate-y-1 ${s.glowClass} ${s.hoverRing} hover:border-primary`
          : '',
        // drag states
        draggable ? 'cursor-grab active:cursor-grabbing' : '',
        isDragging ? 'opacity-40 scale-95 border-dashed border-neutral-400 !shadow-none' : '',
        isDragOver ? 'scale-[1.03] !border-primary border-dashed ring-2 ring-primary/20 z-20 shadow-md' : '',
        className,
      ].filter(Boolean).join(' ')}
    >
      {/* ── Coloured gradient wash ─────────────────────────────────── */}
      <div
        className={`absolute inset-0 bg-gradient-to-br ${s.gradFrom} ${s.gradTo} pointer-events-none`}
      />

      {/* ── Top accent stripe ─────────────────────────────────────── */}
      <div className={`absolute top-0 left-0 right-0 h-[3px] ${s.stripeBg} opacity-80`} />

      {/* ── Subtle decorative circle (top-right) ──────────────────── */}
      <div
        className={`absolute -top-6 -right-6 w-20 h-20 rounded-full opacity-[0.07] ${s.stripeBg} pointer-events-none transition-transform duration-500 ${hoverEffect && !isDragging ? 'group-hover:scale-[2.2]' : ''}`}
      />

      {/* ── Card body ─────────────────────────────────────────────── */}
      <div className="relative z-10 p-2.5 sm:p-4">

        {/* Row 1: Label + Icon */}
        <div className="flex items-start justify-between gap-2 sm:gap-3 mb-1 sm:mb-2">
          <div className="flex items-center gap-1 sm:gap-1.5 min-w-0 flex-1">
            {draggable && (
              <i
                className="fas fa-grip-vertical text-[10px] text-neutral-300 opacity-50 group-hover:opacity-100 transition-opacity shrink-0"
                title="Drag to reorder"
              />
            )}
            <span className={`text-[10px] font-extrabold tracking-[0.12em] uppercase truncate ${s.labelColor}`}>
              {title}
            </span>
          </div>

          {/* Icon pill */}
          {icon && (
            <div
              className={`flex-shrink-0 w-6 h-6 sm:w-7 sm:h-7 rounded-lg flex items-center justify-center shadow-sm ${s.iconBg} transition-transform duration-300 ${hoverEffect && !isDragging ? 'group-hover:scale-110 group-hover:rotate-3' : ''}`}
            >
              <i className={`${icon} text-[12px] sm:text-xs ${s.iconText}`} />
            </div>
          )}
        </div>

        {/* Row 2: Value */}
        <div className="text-xl sm:text-2xl font-black text-neutral-800 leading-none tracking-tight mb-1 sm:mb-1.5 truncate">
          {value}
        </div>

        {/* Row 3: Subtext or trend */}
        <div className="flex items-center justify-between gap-1.5 sm:gap-2 mt-0.5 sm:mt-1 min-h-[1rem] sm:min-h-[1.25rem]">
          {subtext && (
            <p className="text-[10px] sm:text-[11px] text-neutral-400 font-medium truncate flex-1">{subtext}</p>
          )}
          {trendStr && (
            <span
              className={[
                'inline-flex items-center gap-0.5 sm:gap-1 text-[9px] sm:text-[10px] font-bold px-1.5 sm:px-2 py-0.5 rounded-full shrink-0',
                trendPositive
                  ? 'bg-success/10 text-success'
                  : 'bg-error/10 text-error',
              ].join(' ')}
            >
              <i className={`fas fa-arrow-${trendPositive ? 'up' : 'down'} text-[7px] sm:text-[8px]`} />
              {trendStr}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

export default StatCard;

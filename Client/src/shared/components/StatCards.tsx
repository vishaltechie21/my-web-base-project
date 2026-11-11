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
  minimal?: boolean; // When true, renders compact modern minimal card with 4-bar indicator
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

const MINIMAL_COLOR_MAP: Record<string, { text: string; bar: string }> = {
  primary: { text: 'text-[#0D9488]', bar: 'bg-[#0D9488]' },
  teal: { text: 'text-[#0D9488]', bar: 'bg-[#0D9488]' },
  success: { text: 'text-[#059669]', bar: 'bg-[#059669]' },
  emerald: { text: 'text-[#059669]', bar: 'bg-[#059669]' },
  info: { text: 'text-[#0284C7]', bar: 'bg-[#0284C7]' },
  sky: { text: 'text-[#0284C7]', bar: 'bg-[#0284C7]' },
  warning: { text: 'text-[#D97706]', bar: 'bg-[#D97706]' },
  amber: { text: 'text-[#D97706]', bar: 'bg-[#D97706]' },
  orange: { text: 'text-[#EA580C]', bar: 'bg-[#EA580C]' },
  purple: { text: 'text-[#7C3AED]', bar: 'bg-[#7C3AED]' },
  error: { text: 'text-[#E11D48]', bar: 'bg-[#E11D48]' },
  rose: { text: 'text-[#E11D48]', bar: 'bg-[#E11D48]' },
  neutral: { text: 'text-[#475569]', bar: 'bg-[#475569]' },
  slate: { text: 'text-[#475569]', bar: 'bg-[#475569]' },
  gray: { text: 'text-[#475569]', bar: 'bg-[#475569]' },
};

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
  color,
  hoverEffect = true,
  minimal = false,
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
  const isClickable = Boolean(onClick);

  if (minimal) {
    const key = (color || variant || 'primary').toLowerCase();
    const mColor = MINIMAL_COLOR_MAP[key] || MINIMAL_COLOR_MAP.primary;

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
          'group relative overflow-hidden rounded-lg sm:rounded-xl bg-white border transition-all duration-200 select-none flex flex-col justify-between',
          // Sleek, compact padding and height
          'px-3 py-2 sm:px-3.5 sm:py-2.5 min-h-[50px] sm:min-h-[56px]',
          'shadow-[0_1px_2px_rgba(0,0,0,0.03)]',
          isActive ? 'ring-2 ring-primary border-primary' : 'border-neutral-200/70 hover:border-neutral-300',
          isClickable && !isDragging && hoverEffect ? 'cursor-pointer hover:shadow-xs hover:-translate-y-0.5' : '',
          draggable ? 'cursor-grab active:cursor-grabbing' : '',
          isDragging ? 'opacity-40 scale-95 border-dashed border-neutral-400 !shadow-none' : '',
          isDragOver ? 'scale-[1.02] !border-primary border-dashed ring-2 ring-primary/20 z-20 shadow-md' : '',
          className,
        ].filter(Boolean).join(' ')}
      >
        {/* Top: Uppercase label */}
        <div className="flex items-center justify-between gap-1.5 min-w-0">
          <div className="flex items-center gap-1 min-w-0">
            {draggable && (
              <i
                className="fas fa-grip-vertical text-[8px] text-neutral-300 opacity-60 group-hover:opacity-100 transition-opacity shrink-0"
                title="Drag to reorder"
              />
            )}
            <span className={`text-[9px] sm:text-[10px] font-bold tracking-wider uppercase truncate ${mColor.text}`}>
              {title}
            </span>
          </div>
          {subtext && (
            <span className="text-[9px] text-neutral-400 font-medium truncate shrink-0">
              {subtext}
            </span>
          )}
        </div>

        {/* Bottom: Big bold metric value + 4-bar equalizer indicator */}
        <div className="flex items-baseline justify-between gap-2 mt-0.5 sm:mt-1">
          <span className={`text-lg sm:text-xl font-extrabold tracking-tight truncate ${mColor.text} leading-none`}>
            {value}
          </span>
          <div className="flex items-end gap-0.5 h-3.5 sm:h-4 pb-0.5 shrink-0" aria-hidden="true">
            <div className={`w-0.5 sm:w-1 rounded-2xs ${mColor.bar} opacity-30 h-1 sm:h-1.5`} />
            <div className={`w-0.5 sm:w-1 rounded-2xs ${mColor.bar} opacity-45 h-1.5 sm:h-2.5`} />
            <div className={`w-0.5 sm:w-1 rounded-2xs ${mColor.bar} opacity-65 h-2.5 sm:h-3.5`} />
            <div className={`w-0.5 sm:w-1 rounded-2xs ${mColor.bar} opacity-100 h-3 sm:h-4`} />
          </div>
        </div>
      </div>
    );
  }

  const selectedVariant = (variant || 'primary') as keyof typeof VARIANT_STYLES;
  const s = VARIANT_STYLES[selectedVariant] ?? VARIANT_STYLES.primary;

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
      {/* Mobile view (< md): Inline layout with Logo, Title, and Value in a single row */}
      <div className="md:hidden relative z-10 px-2.5 py-2 flex items-center justify-between gap-2 min-h-[42px]">
        {/* Left: Grip + Icon + Title */}
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {draggable && (
            <i
              className="fas fa-grip-vertical text-[9px] text-neutral-300 opacity-60 shrink-0"
              title="Drag to reorder"
            />
          )}
          {icon && (
            <div
              className={`flex-shrink-0 w-6 h-6 rounded-lg flex items-center justify-center shadow-xs ${s.iconBg}`}
            >
              <i className={`${icon} text-[11px] ${s.iconText}`} />
            </div>
          )}
          <span className={`text-[10.5px] font-bold tracking-tight uppercase truncate ${s.labelColor}`}>
            {title}
          </span>
        </div>

        {/* Right: Value + Trend */}
        <div className="flex items-center gap-1 shrink-0 ml-auto">
          <span className="text-base font-black text-neutral-800 leading-none">
            {value}
          </span>
          {trend && (
            <span
              className={`inline-flex items-center gap-0.5 text-[8px] font-bold px-1 py-0.2 rounded-full shrink-0 ${
                trendPositive ? 'bg-success/10 text-success' : 'bg-error/10 text-error'
              }`}
            >
              <i className={`fas fa-arrow-${trendPositive ? 'up' : 'down'} text-[6px]`} />
              {trend.value}%
            </span>
          )}
        </div>
      </div>

      {/* Desktop view (>= md): Standard multi-row layout */}
      <div className="hidden md:block relative z-10 p-4">
        {/* Row 1: Label + Icon */}
        <div className="flex items-start justify-between gap-3 mb-2">
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            {draggable && (
              <i
                className="fas fa-grip-vertical text-[10px] text-neutral-300 opacity-50 group-hover:opacity-100 transition-opacity shrink-0"
                title="Drag to reorder"
              />
            )}
            <span className={`text-xs font-extrabold tracking-[0.12em] uppercase truncate ${s.labelColor}`}>
              {title}
            </span>
          </div>

          {/* Icon pill */}
          {icon && (
            <div
              className={`flex-shrink-0 w-7 h-7 rounded-lg flex items-center justify-center shadow-sm ${s.iconBg} transition-transform duration-300 ${hoverEffect && !isDragging ? 'group-hover:scale-110 group-hover:rotate-3' : ''}`}
            >
              <i className={`${icon} text-xs ${s.iconText}`} />
            </div>
          )}
        </div>

        {/* Row 2: Value */}
        <div className="text-2xl font-black text-neutral-800 leading-none tracking-tight mb-1.5 truncate">
          {value}
        </div>

        {/* Row 3: Subtext or trend */}
        <div className="flex items-center justify-between gap-2 mt-1 min-h-[1.25rem]">
          {subtext && (
            <p className="text-[11px] text-neutral-400 font-medium truncate flex-1">{subtext}</p>
          )}
          {trendStr && (
            <span
              className={[
                'inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0',
                trendPositive
                  ? 'bg-success/10 text-success'
                  : 'bg-error/10 text-error',
              ].join(' ')}
            >
              <i className={`fas fa-arrow-${trendPositive ? 'up' : 'down'} text-[8px]`} />
              {trendStr}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

export function PageStatCard(props: StatCardProps) {
  return <StatCard minimal {...props} />;
}

export interface StatCardRowItem {
  key: string;
  title: React.ReactNode;
  value: React.ReactNode;
  subtext?: React.ReactNode;
  icon?: string;
  variant?: 'primary' | 'success' | 'warning' | 'error' | 'info';
  color?: string;
  isActive?: boolean;
  onClick?: () => void;
  ariaLabel?: string;
}

export interface StatCardRowProps {
  items: StatCardRowItem[];
  columns?: 2 | 3 | 4 | 5;
  minimal?: boolean;
  loading?: boolean;
  className?: string;
}

const STAT_ROW_GRID_COLS: Record<2 | 3 | 4 | 5, string> = {
  2: 'grid-cols-1 sm:grid-cols-2',
  3: 'grid-cols-1 sm:grid-cols-3',
  4: 'grid-cols-2 lg:grid-cols-4',
  5: 'grid-cols-2 md:grid-cols-3 lg:grid-cols-5',
};

export function StatCardRow({
  items,
  columns = 4,
  minimal = true,
  loading = false,
  className = '',
}: StatCardRowProps) {
  const gridClass = STAT_ROW_GRID_COLS[columns] || STAT_ROW_GRID_COLS[4];

  if (loading) {
    return (
      <div className={`grid ${gridClass} gap-3 sm:gap-4 ${className}`} aria-busy="true">
        {Array.from({ length: columns }).map((_, idx) => (
          <div
            key={idx}
            className="h-[64px] rounded-xl bg-white border border-neutral-200 px-3.5 py-2.5 animate-pulse flex flex-col justify-between"
          >
            <div className="h-2.5 w-20 bg-neutral-200 rounded" />
            <div className="h-5 w-12 bg-neutral-200 rounded" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className={`grid ${gridClass} gap-3 sm:gap-4 ${className}`}>
      {items.map((item) => {
        const card = (
          <StatCard
            title={item.title}
            value={item.value}
            subtext={item.subtext}
            icon={item.icon}
            variant={item.variant}
            color={item.color}
            isActive={item.isActive}
            minimal={minimal}
            hoverEffect={Boolean(item.onClick)}
            className="h-full w-full"
          />
        );

        if (item.onClick) {
          return (
            <button
              key={item.key}
              type="button"
              onClick={item.onClick}
              aria-pressed={Boolean(item.isActive)}
              aria-label={item.ariaLabel || (typeof item.title === 'string' ? `Filter by ${item.title}` : undefined)}
              className="w-full h-full text-left rounded-xl transition-transform duration-200 hover:-translate-y-0.5 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
            >
              {card}
            </button>
          );
        }

        return (
          <div key={item.key} className="w-full h-full">
            {card}
          </div>
        );
      })}
    </div>
  );
}

export default StatCard;

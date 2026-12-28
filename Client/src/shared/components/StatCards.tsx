import React from 'react';
import ModuleStatCard from '@shared/components/ui/ModuleStatCard';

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
  primary: { text: 'text-primary', bar: 'bg-primary' },
  teal: { text: 'text-primary', bar: 'bg-primary' },
  success: { text: 'text-[#047857]', bar: 'bg-[#059669]' },
  emerald: { text: 'text-[#047857]', bar: 'bg-[#059669]' },
  info: { text: 'text-[#0369A1]', bar: 'bg-[#0284C7]' },
  sky: { text: 'text-[#0369A1]', bar: 'bg-[#0284C7]' },
  blue: { text: 'text-[#0369A1]', bar: 'bg-[#0284C7]' },
  indigo: { text: 'text-[#4F46E5]', bar: 'bg-[#4F46E5]' },
  warning: { text: 'text-[#B45309]', bar: 'bg-[#D97706]' },
  amber: { text: 'text-[#B45309]', bar: 'bg-[#D97706]' },
  orange: { text: 'text-[#C2410C]', bar: 'bg-[#EA580C]' },
  purple: { text: 'text-[#7C3AED]', bar: 'bg-[#7C3AED]' },
  error: { text: 'text-[#E11D48]', bar: 'bg-[#E11D48]' },
  rose: { text: 'text-[#E11D48]', bar: 'bg-[#E11D48]' },
  neutral: { text: 'text-[#475569]', bar: 'bg-[#475569]' },
  slate: { text: 'text-[#475569]', bar: 'bg-[#475569]' },
  gray: { text: 'text-[#475569]', bar: 'bg-[#475569]' },
};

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
            <span className={`text-[9px] sm:text-[10px] font-bold tracking-wider uppercase leading-tight ${mColor.text}`}>
              {title}
            </span>
          </div>
          {subtext && (
            <span className="hidden max-w-[45%] truncate text-right text-[10px] font-medium text-neutral-500 sm:block">
              {subtext}
            </span>
          )}
        </div>

        {/* Bottom: Big bold metric value + 4-bar equalizer indicator */}
        <div className="flex items-baseline justify-between gap-2 mt-0.5 sm:mt-1">
          <span className={`text-lg sm:text-xl font-extrabold tracking-tight truncate ${mColor.text} leading-tight`}>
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

  const trendPositive = trend && trend.value >= 0;
  const trendStr = trend
    ? `${trendPositive ? '+' : ''}${trend.value}%${trend.label ? ' ' + trend.label : ''}`
    : undefined;

  return (
    <ModuleStatCard
      label={title}
      value={value}
      icon={icon}
      tone={color || variant || 'primary'}
      hint={subtext}
      badge={trendStr}
      badgePositive={trend ? Boolean(trendPositive) : undefined}
      onClick={onClick}
      isActive={isActive}
      className={className}
      draggable={draggable}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDrop={onDrop}
      onDragEnter={onDragEnter}
      onDragLeave={onDragLeave}
      isDragging={isDragging}
      isDragOver={isDragOver}
    />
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

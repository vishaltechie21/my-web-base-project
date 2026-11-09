import React from 'react';

export interface AccountsMetric {
  label: string;
  value: string | number;
  change?: string;
  isPositive?: boolean;
  icon?: string;
}

export interface AccountsPageHeaderProps {
  title: string;
  subtitle?: string;
  badge?: string;
  metrics?: AccountsMetric[];
  children?: React.ReactNode; // Actions / Buttons slot
}

export const AccountsPageHeader: React.FC<AccountsPageHeaderProps> = ({
  title,
  subtitle,
  badge,
  metrics = [],
  children
}) => {
  return (
    <div className="mb-6 space-y-4">
      {/* Top Row: Title, Badge, and Action Buttons */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-bold tracking-tight text-neutral-900 sm:text-2xl">
              {title}
            </h1>
            {badge && (
              <span className="inline-flex items-center rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
                {badge}
              </span>
            )}
          </div>
          {subtitle && (
            <p className="mt-1 text-xs text-neutral-500 sm:text-sm">
              {subtitle}
            </p>
          )}
        </div>

        {/* Action Buttons Slot */}
        {children && (
          <div className="flex flex-wrap items-center gap-2">
            {children}
          </div>
        )}
      </div>

      {/* Metrics Row (if provided) */}
      {metrics.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4 pt-1">
          {metrics.map((metric, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-neutral-200/80 bg-white p-3.5 shadow-xs transition-shadow hover:shadow-sm"
            >
              <div className="flex items-center justify-between text-neutral-500">
                <span className="text-xs font-medium uppercase tracking-wider">{metric.label}</span>
                {metric.icon && <i className={`${metric.icon} text-sm text-neutral-400`} />}
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-lg font-bold text-neutral-900 sm:text-xl">
                  {metric.value}
                </span>
                {metric.change && (
                  <span
                    className={`text-xs font-semibold ${
                      metric.isPositive ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {metric.change}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default AccountsPageHeader;

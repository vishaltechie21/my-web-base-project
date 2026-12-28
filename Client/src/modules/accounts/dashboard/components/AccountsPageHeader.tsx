import React from 'react';
import PageHeader from '@shared/components/ui/PageHeader';
import ModuleStatCard, { type ModuleStatTone } from '@shared/components/ui/ModuleStatCard';

export interface AccountsMetric {
  label: string;
  value: string | number;
  change?: string;
  isPositive?: boolean;
  icon?: string;
  tone?: ModuleStatTone;
  hint?: string;
  onClick?: () => void;
}

const DEFAULT_METRIC_TONES: ModuleStatTone[] = ['primary', 'blue', 'amber', 'emerald'];

export interface AccountsPageHeaderProps {
  title: string;
  subtitle?: string;
  badge?: string;
  metrics?: AccountsMetric[];
  children?: React.ReactNode;
}

export const AccountsPageHeader: React.FC<AccountsPageHeaderProps> = ({
  title,
  subtitle,
  badge,
  metrics = [],
  children,
}) => {
  return (
    <div className="mb-4 sm:mb-6">
      <PageHeader
        title={
          <>
            {title}
            {badge && (
              <span className="ml-2 inline-flex items-center rounded-full bg-primary/10 px-2 py-0.5 align-middle text-xs font-semibold text-primary-700">
                {badge}
              </span>
            )}
          </>
        }
        subtitle={subtitle}
        actions={children}
      />

      {metrics.length > 0 && (
        <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2 lg:grid-cols-4 sm:gap-4">
          {metrics.map((metric, idx) => (
            <ModuleStatCard
              key={metric.label}
              label={metric.label}
              value={metric.value}
              icon={metric.icon}
              tone={
                metric.tone ??
                (metric.isPositive === true
                  ? 'emerald'
                  : metric.isPositive === false
                  ? 'rose'
                  : DEFAULT_METRIC_TONES[idx % DEFAULT_METRIC_TONES.length])
              }
              badge={metric.change}
              badgePositive={metric.isPositive}
              hint={metric.hint}
              onClick={metric.onClick}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export default AccountsPageHeader;

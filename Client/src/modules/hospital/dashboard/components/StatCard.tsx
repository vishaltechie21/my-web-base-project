/** Single KPI tile used by the hospital dashboard stat grid (matches CRM compact minimal StatCard). */
import { StatCard as SharedStatCard } from '@shared/components/StatCards';
import type { ModuleStatTone } from '@shared/components/ui/ModuleStatCard';

export type StatTone = Extract<
  ModuleStatTone,
  'primary' | 'blue' | 'emerald' | 'amber' | 'rose' | 'purple' | 'neutral'
>;

export interface StatCardProps {
  label: string;
  value: string;
  icon: string;
  tone?: StatTone;
  hint?: string;
  onClick?: () => void;
}

export default function StatCard({
  label,
  value,
  icon,
  tone = 'primary',
  hint,
  onClick,
}: StatCardProps) {
  const card = (
    <SharedStatCard
      title={label}
      value={value}
      icon={icon}
      color={tone}
      minimal={true}
      hoverEffect={Boolean(onClick)}
      onClick={onClick}
      className="h-full"
    />
  );

  if (hint) {
    return (
      <div title={hint} className="h-full">
        {card}
      </div>
    );
  }

  return card;
}

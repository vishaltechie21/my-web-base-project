/** Single KPI tile used by the hospital dashboard stat grid (delegates to shared ModuleStatCard). */
import ModuleStatCard, { type ModuleStatTone } from '@shared/components/ui/ModuleStatCard';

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
  return (
    <ModuleStatCard
      label={label}
      value={value}
      icon={icon}
      tone={tone}
      hint={hint}
      onClick={onClick}
    />
  );
}

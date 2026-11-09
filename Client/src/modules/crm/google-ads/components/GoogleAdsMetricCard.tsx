import { useNavigate } from 'react-router-dom';
import StatCard from '@shared/components/StatCards';

interface GoogleAdsMetricCardProps {
  title: string;
  value: string | number;
  icon: string;
  change?: string;
  changeType?: 'increase' | 'decrease' | 'neutral';
  subtitle?: string;
  to?: string;
  onClick?: () => void;
}

export default function GoogleAdsMetricCard({
  title,
  value,
  icon,
  change,
  changeType = 'neutral',
  subtitle,
  to,
  onClick,
}: GoogleAdsMetricCardProps) {
  const navigate = useNavigate();

  const getChangeArrow = () => {
    switch (changeType) {
      case 'increase':
        return '↑ ';
      case 'decrease':
        return '↓ ';
      default:
        return '';
    }
  };

  const handleClick = () => {
    if (onClick) {
      onClick();
      return;
    }
    if (to) {
      navigate(to);
    }
  };

  const subtextStr = [
    subtitle,
    change ? `${getChangeArrow()}${change}` : null
  ].filter(Boolean).join(' | ');

  return (
    <StatCard
      title={title}
      value={value}
      icon={icon}
      subtext={subtextStr || undefined}
      onClick={to || onClick ? handleClick : undefined}
    />
  );
}

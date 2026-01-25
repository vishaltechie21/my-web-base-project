import { useNavigate } from 'react-router-dom';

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

  const getChangeColor = () => {
    switch (changeType) {
      case 'increase':
        return 'text-success';
      case 'decrease':
        return 'text-error';
      default:
        return 'text-neutral-500';
    }
  };

  const isClickable = Boolean(to || onClick);

  const handleClick = () => {
    if (onClick) {
      onClick();
      return;
    }
    if (to) {
      navigate(to);
    }
  };

  return (
    <div
      className={`bg-background-secondary p-6 rounded-lg shadow-lg border ${isClickable ? 'cursor-pointer hover:shadow-xl transition-shadow' : ''}`}
      onClick={isClickable ? handleClick : undefined}
      role={isClickable ? 'button' : undefined}
      tabIndex={isClickable ? 0 : undefined}
      title={isClickable ? undefined : "Static Card"}
      onKeyDown={
        isClickable
          ? (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleClick();
            }
          }
          : undefined
      }
    >
      <div className="flex items-center justify-between">
        <div className="flex-1">
          <p className="text-sm text-neutral-600 mb-1">{title}</p>
          <p className="text-2xl font-bold text-neutral-900">{value}</p>
          {subtitle && <p className="text-xs text-neutral-500 mt-1">{subtitle}</p>}
          {change && (
            <p className={`text-xs mt-2 ${getChangeColor()}`}>
              {changeType === 'increase' && '↑ '}
              {changeType === 'decrease' && '↓ '}
              {change}
            </p>
          )}
        </div>
        <div className="ml-4">
          <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center">
            <i className={`${icon} text-primary text-xl`}></i>
          </div>
        </div>
      </div>
    </div>
  );
}

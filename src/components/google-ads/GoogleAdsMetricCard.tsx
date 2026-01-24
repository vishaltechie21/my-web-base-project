interface GoogleAdsMetricCardProps {
  title: string;
  value: string | number;
  icon: string;
  change?: string;
  changeType?: 'increase' | 'decrease' | 'neutral';
  subtitle?: string;
}

export default function GoogleAdsMetricCard({
  title,
  value,
  icon,
  change,
  changeType = 'neutral',
  subtitle,
}: GoogleAdsMetricCardProps) {
  const getChangeColor = () => {
    switch (changeType) {
      case 'increase':
        return 'text-success';
      case 'decrease':
        return 'text-error';
      default:
        return 'text-gray-500';
    }
  };

  return (
    <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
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

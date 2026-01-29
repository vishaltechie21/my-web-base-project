interface GoogleAdsStatusBadgeProps {
  status: string;
}

export default function GoogleAdsStatusBadge({ status }: GoogleAdsStatusBadgeProps) {
  const getStatusStyles = () => {
    switch (status) {
      case 'ENABLED':
        return 'bg-success/10 text-success border-success/20';
      case 'PAUSED':
        return 'bg-warning/10 text-warning border-warning/20';
      case 'REMOVED':
        return 'bg-error/10 text-error border-error/20';
      default:
        return 'bg-neutral-100 text-neutral-600 border-neutral-200';
    }
  };

  const getStatusText = () => {
    switch (status) {
      case 'ENABLED':
        return 'Active';
      case 'PAUSED':
        return 'Paused';
      case 'REMOVED':
        return 'Removed';
      default:
        return status;
    }
  };

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${getStatusStyles()}`}
    >
      {getStatusText()}
    </span>
  );
}

interface GoogleAdsCampaignTypeIconProps {
  campaignType: string;
  className?: string;
}

export default function GoogleAdsCampaignTypeIcon({
  campaignType,
  className = 'text-lg',
}: GoogleAdsCampaignTypeIconProps) {
  const getIcon = () => {
    switch (campaignType) {
      case 'SEARCH':
        return 'fas fa-search';
      case 'DISPLAY':
        return 'fas fa-image';
      case 'SHOPPING':
        return 'fas fa-shopping-cart';
      case 'VIDEO':
        return 'fas fa-video';
      case 'PERFORMANCE_MAX':
        return 'fas fa-rocket';
      case 'DISCOVERY':
        return 'fas fa-compass';
      case 'LOCAL':
        return 'fas fa-map-marker-alt';
      case 'APP':
        return 'fas fa-mobile-alt';
      case 'SMART':
        return 'fas fa-brain';
      default:
        return 'fas fa-bullhorn';
    }
  };

  const getColor = () => {
    switch (campaignType) {
      case 'SEARCH':
        return 'text-info';
      case 'DISPLAY':
        return 'text-primary';
      case 'SHOPPING':
        return 'text-success';
      case 'VIDEO':
        return 'text-error';
      case 'PERFORMANCE_MAX':
        return 'text-warning';
      default:
        return 'text-neutral-600';
    }
  };

  return (
    <i
      className={`${getIcon()} ${getColor()} ${className}`}
      title={campaignType}
    ></i>
  );
}

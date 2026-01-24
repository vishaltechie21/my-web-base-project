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
        return 'text-blue-600';
      case 'DISPLAY':
        return 'text-purple-600';
      case 'SHOPPING':
        return 'text-green-600';
      case 'VIDEO':
        return 'text-red-600';
      case 'PERFORMANCE_MAX':
        return 'text-orange-600';
      default:
        return 'text-gray-600';
    }
  };

  return (
    <i
      className={`${getIcon()} ${getColor()} ${className}`}
      title={campaignType}
    ></i>
  );
}

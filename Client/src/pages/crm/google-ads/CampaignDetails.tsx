import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useProfile } from '../../../hooks/useProfile';
import { useGoogleAdsAccount } from '../../../hooks/useGoogleAdsData';
import type { GoogleAdsCampaign } from '../../../types/google-ads';
import { GoogleAdsManagementService } from '../../../services/GoogleAdsManagementService';
import GoogleAdsMetricCard from '../../../components/google-ads/GoogleAdsMetricCard';
import GoogleAdsStatusBadge from '../../../components/google-ads/GoogleAdsStatusBadge';
import GoogleAdsCampaignTypeIcon from '../../../components/google-ads/GoogleAdsCampaignTypeIcon';

export default function GoogleAdsCampaignDetails() {
  const navigate = useNavigate();
  const { campaignId } = useParams<{ campaignId: string }>();

  const { data: profile } = useProfile();
  const { account } = useGoogleAdsAccount(profile?.id || '');

  const [campaign, setCampaign] = useState<GoogleAdsCampaign | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const run = async () => {
      if (!account?.id || !campaignId) return;

      try {
        setLoading(true);
        setError(null);
        const data = await GoogleAdsManagementService.getCampaignById(account.id, campaignId);
        setCampaign(data);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load campaign');
      } finally {
        setLoading(false);
      }
    };

    void run();
  }, [account?.id, campaignId]);

  const getCampaignTypeLabel = (type: string) => {
    switch (type) {
      case 'SEARCH':
        return 'Search';
      case 'DISPLAY':
        return 'Display';
      case 'SHOPPING':
        return 'Shopping';
      case 'VIDEO':
        return 'Video';
      case 'PERFORMANCE_MAX':
        return 'Performance Max';
      case 'DISCOVERY':
        return 'Discovery';
      case 'LOCAL':
        return 'Local';
      case 'APP':
        return 'App';
      case 'SMART':
        return 'Smart';
      default:
        return type;
    }
  };

  return (
    <div className="mx-auto w-full max-w-7xl">
      <div className="flex flex-col mb-8">
        <div className="flex items-center mb-2">
          <button
            onClick={() => navigate(-1)}
            className="mr-4 p-2 rounded-lg text-neutral-600 hover:text-neutral-800 hover:bg-neutral-100 transition-colors cursor-pointer"
          >
            <i className="fas fa-arrow-left text-xl"></i>
          </button>
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <i className="fas fa-bullhorn text-white text-xl"></i>
          </div>
          <h1 className="text-4xl font-bold text-neutral-800">Campaign Details</h1>
        </div>
        <div className="ml-14 pl-2">
          <p className="text-neutral-600 text-lg">{campaign?.campaignName ?? '—'}</p>
        </div>
      </div>

      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <i className="fas fa-spinner fa-spin text-2xl text-primary"></i>
          </div>
        ) : error ? (
          <div className="text-sm text-error">{error}</div>
        ) : !campaign ? (
          <div className="text-sm text-neutral-600">Campaign not found.</div>
        ) : (
          <div className="space-y-8">
            <div className="flex flex-wrap items-center gap-3">
              <GoogleAdsStatusBadge status={campaign.status} />
              <div className="inline-flex items-center text-sm text-neutral-700">
                <GoogleAdsCampaignTypeIcon campaignType={campaign.campaignType} className="mr-2" />
                <span>{getCampaignTypeLabel(campaign.campaignType)}</span>
              </div>
              <div className="text-sm text-neutral-600">
                ID: <span className="font-medium text-neutral-900">{campaign.campaignId}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
              <GoogleAdsMetricCard title="Impressions" value={(campaign.impressions || 0).toLocaleString()} icon="fas fa-eye" />
              <GoogleAdsMetricCard title="Clicks" value={(campaign.clicks || 0).toLocaleString()} icon="fas fa-mouse-pointer" />
              <GoogleAdsMetricCard
                title="CTR"
                value={GoogleAdsManagementService.formatPercentage(campaign.ctr || 0)}
                icon="fas fa-percentage"
              />
              <GoogleAdsMetricCard title="Conversions" value={(campaign.conversions || 0).toFixed(2)} icon="fas fa-trophy" />
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <div className="bg-background-secondary p-6 rounded-lg border">
                <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-6">
                  <i className="fas fa-cog w-5 h-5 mr-2 text-neutral-600"></i>
                  Settings
                </h2>
                <div className="space-y-3 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-neutral-600">Bidding strategy</span>
                    <span className="font-medium text-neutral-900">{campaign.biddingStrategyType}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-neutral-600">Campaign Type</span>
                    <span className="font-medium text-neutral-900">
                      {getCampaignTypeLabel(campaign.campaignType)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="bg-background-secondary p-6 rounded-lg border">
                <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-6">
                  <i className="fas fa-calendar-alt w-5 h-5 mr-2 text-neutral-600"></i>
                  Dates
                </h2>
                <div className="space-y-3 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-neutral-600">Start</span>
                    <span className="font-medium text-neutral-900">{campaign.startDate || '—'}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-neutral-600">End</span>
                    <span className="font-medium text-neutral-900">{campaign.endDate || '—'}</span>
                  </div>
                </div>
              </div>

              <div className="bg-background-secondary p-6 rounded-lg border">
                <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-6">
                  <i className="fas fa-chart-line w-5 h-5 mr-2 text-neutral-600"></i>
                  Efficiency
                </h2>
                <div className="space-y-3 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-neutral-600">CTR</span>
                    <span className="font-medium text-neutral-900">
                      {GoogleAdsManagementService.formatPercentage(campaign.ctr || 0)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-neutral-600">Conversion Rate</span>
                    <span className="font-medium text-neutral-900">
                      {GoogleAdsManagementService.formatPercentage((campaign.clicks || 0) > 0 ? (campaign.conversions || 0) / (campaign.clicks || 1) : 0)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}


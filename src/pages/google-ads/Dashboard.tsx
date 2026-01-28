import { useNavigate } from 'react-router-dom';
import { useProfile } from '../../hooks/useProfile';
import { useGoogleAdsAccount, useGoogleAdsCampaigns, useGoogleAdsSync } from '../../hooks/useGoogleAdsData';
import { GoogleAdsManagementService } from '../../services/GoogleAdsManagementService';
import GoogleAdsMetricCard from '../../components/google-ads/GoogleAdsMetricCard';
import GoogleAdsSyncIndicator from '../../components/google-ads/GoogleAdsSyncIndicator';
import GoogleAdsStatusBadge from '../../components/google-ads/GoogleAdsStatusBadge';
import GoogleAdsCampaignTypeIcon from '../../components/google-ads/GoogleAdsCampaignTypeIcon';
import GoogleAdsEmptyState from '../../components/google-ads/GoogleAdsEmptyState';

export default function GoogleAdsDashboard() {
  const navigate = useNavigate();
  const { data: profile } = useProfile();
  const { account, loading: accountLoading, error: accountError } = useGoogleAdsAccount(profile?.id || '');
  const { campaigns, loading: campaignsLoading, lastSynced, refresh } = useGoogleAdsCampaigns(account?.id || '');
  const { syncing, syncAll } = useGoogleAdsSync(account?.id || '');

  if (accountLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <i className="fas fa-spinner fa-spin text-4xl text-primary mb-4"></i>
          <p className="text-neutral-600">Loading Google Ads account...</p>
        </div>
      </div>
    );
  }

  if (accountError || !account) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <GoogleAdsEmptyState
          icon="fas fa-exclamation-triangle"
          title="No Google Ads Account Connected"
          description="Please connect your Google Ads account in the Integrations page to view your dashboard."
          actionLabel="Go to Integrations"
          onAction={() => window.location.href = '/integrations/ad-platforms'}
        />
      </div>
    );
  }

  // Calculate aggregate metrics
  const totalImpressions = campaigns.reduce((sum, c) => sum + (c.impressions || 0), 0);
  const totalClicks = campaigns.reduce((sum, c) => sum + (c.clicks || 0), 0);
  const totalCostMicros = campaigns.reduce((sum, c) => sum + (c.costMicros || 0), 0);
  const totalConversions = campaigns.reduce((sum, c) => sum + (c.conversions || 0), 0);
  const totalConversionsValue = campaigns.reduce((sum, c) => sum + (c.conversionsValue || 0), 0);
  const avgCTR = totalImpressions > 0 ? totalClicks / totalImpressions : 0;
  const avgCPC = totalClicks > 0 ? totalCostMicros / totalClicks : 0;

  // Campaign status breakdown
  const enabledCount = campaigns.filter(c => c.status === 'ENABLED').length;
  const pausedCount = campaigns.filter(c => c.status === 'PAUSED').length;
  const removedCount = campaigns.filter(c => c.status === 'REMOVED').length;

  // Top 5 campaigns by conversions
  const topCampaigns = [...campaigns]
    .sort((a, b) => (b.conversions || 0) - (a.conversions || 0))
    .slice(0, 5);

  const handleSync = async () => {
    if (account?.id) {
      await syncAll();
      await refresh();
    }
  };

  return (
    <div className="mx-auto w-full max-w-7xl">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center">
          <div className="w-12 h-12 rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <img src="/google-ads-logo.png" alt="Google Ads" className="w-8 h-8" />
          </div>
          <div>
            <h1 className="text-4xl font-bold text-neutral-800 mb-2">Google Ads Dashboard</h1>
            <p className="text-neutral-600 text-lg">
              {account.descriptiveName} ({account.customerId})
            </p>
          </div>
        </div>
        {/* Sync Indicator */}
        <div>
          <GoogleAdsSyncIndicator
            lastSyncedAt={lastSynced}
            onSync={handleSync}
            syncing={syncing}
          />
        </div>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4 mb-8">
        <GoogleAdsMetricCard
          title="Total Impressions"
          value={totalImpressions.toLocaleString()}
          icon="fas fa-eye"
          to="/google-ads/campaigns"
        />
        <GoogleAdsMetricCard
          title="Total Clicks"
          value={totalClicks.toLocaleString()}
          icon="fas fa-mouse-pointer"
          to="/google-ads/campaigns"
        />
        <GoogleAdsMetricCard
          title="Average CTR"
          value={GoogleAdsManagementService.formatPercentage(avgCTR)}
          icon="fas fa-percentage"
          to="/google-ads/campaigns"
        />
        <GoogleAdsMetricCard
          title="Active Campaigns"
          value={enabledCount.toString()}
          icon="fas fa-play-circle"
          to="/google-ads/campaigns"
        />
      </div>

      {/* Commented out money-related cards 
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 mb-8">
        <GoogleAdsMetricCard
          title="Total Cost"
          value={GoogleAdsManagementService.formatCurrency(totalCostMicros, account.currencyCode)}
          icon="fas fa-dollar-sign"
          to="/google-ads/campaigns"
        />
        <GoogleAdsMetricCard
          title="Average CPC"
          value={GoogleAdsManagementService.formatCurrency(avgCPC, account.currencyCode)}
          icon="fas fa-hand-pointer"
          to="/google-ads/campaigns"
        />
        <GoogleAdsMetricCard
          title="Conversion Value"
          value={GoogleAdsManagementService.formatCurrency(totalConversionsValue * 1000000, account.currencyCode)}
          icon="fas fa-chart-line"
          to="/google-ads/campaigns"
        />
      </div>
      */}

      {/* Campaign Status Breakdown */}
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-8">
        <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-6">
          <i className="fas fa-chart-pie w-5 h-5 mr-2 text-neutral-600"></i>
          Campaign Status Overview
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div
            className="bg-success/10 p-4 rounded-lg border border-success/20 cursor-pointer hover:shadow-md transition-shadow"
            onClick={() => navigate('/google-ads/campaigns?status=ENABLED')}
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-neutral-600 mb-1">Active Campaigns</p>
                <p className="text-3xl font-bold text-success">{enabledCount}</p>
              </div>
              <i className="fas fa-play-circle text-success text-3xl"></i>
            </div>
          </div>
          <div
            className="bg-warning/10 p-4 rounded-lg border border-warning/20 cursor-pointer hover:shadow-md transition-shadow"
            onClick={() => navigate('/google-ads/campaigns?status=PAUSED')}
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-neutral-600 mb-1">Paused Campaigns</p>
                <p className="text-3xl font-bold text-warning">{pausedCount}</p>
              </div>
              <i className="fas fa-pause-circle text-warning text-3xl"></i>
            </div>
          </div>
          <div
            className="bg-neutral-100 p-4 rounded-lg border border-neutral-200 cursor-pointer hover:shadow-md transition-shadow"
            onClick={() => navigate('/google-ads/campaigns')}
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-neutral-600 mb-1">Total Campaigns</p>
                <p className="text-3xl font-bold text-neutral-900">{campaigns.length}</p>
                <p className="text-xs text-neutral-600 mt-1">Removed: {removedCount}</p>
              </div>
              <i className="fas fa-bullhorn text-neutral-600 text-3xl"></i>
            </div>
          </div>
        </div>
      </div>

      {/* Top Performing Campaigns */}
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
        <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-6">
          <i className="fas fa-star w-5 h-5 mr-2 text-neutral-600"></i>
          Top Performing Campaigns
        </h2>

        {campaignsLoading ? (
          <div className="flex items-center justify-center py-12">
            <i className="fas fa-spinner fa-spin text-2xl text-primary"></i>
          </div>
        ) : topCampaigns.length === 0 ? (
          <GoogleAdsEmptyState
            icon="fas fa-bullhorn"
            title="No Campaigns Found"
            description="Sync your Google Ads data to see your campaigns here."
            actionLabel="Sync Now"
            onAction={handleSync}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead>
                <tr className="border-b border-neutral-200">
                  <th className="px-4 py-3 text-left text-xs font-medium text-neutral-600 uppercase tracking-wider">
                    Campaign
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-neutral-600 uppercase tracking-wider">
                    Type
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-neutral-600 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-neutral-600 uppercase tracking-wider">
                    Impressions
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-neutral-600 uppercase tracking-wider">
                    Clicks
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-neutral-600 uppercase tracking-wider">
                    Cost
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-neutral-600 uppercase tracking-wider">
                    Conversions
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-neutral-600 uppercase tracking-wider">
                    CTR
                  </th>
                </tr>
              </thead>
              <tbody>
                {topCampaigns.map((campaign, index) => (
                  <tr
                    key={campaign.campaignId}
                    className={`${index % 2 === 0 ? 'bg-background-secondary' : 'bg-neutral-50'} hover:bg-neutral-100 transition-colors cursor-pointer`}
                    onClick={() => navigate(`/google-ads/campaigns/${campaign.campaignId}`)}
                  >
                    <td className="px-4 py-3 text-sm font-medium text-neutral-900">
                      {campaign.campaignName}
                    </td>
                    <td className="px-4 py-3 text-sm">
                      <GoogleAdsCampaignTypeIcon campaignType={campaign.campaignType} />
                    </td>
                    <td className="px-4 py-3 text-sm">
                      <GoogleAdsStatusBadge status={campaign.status} />
                    </td>
                    <td className="px-4 py-3 text-sm text-right text-neutral-900">
                      {(campaign.impressions || 0).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-sm text-right text-neutral-900">
                      {(campaign.clicks || 0).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-sm text-right text-neutral-900">
                      {GoogleAdsManagementService.formatCurrency(campaign.costMicros || 0, account.currencyCode)}
                    </td>
                    <td className="px-4 py-3 text-sm text-right text-neutral-900">
                      {(campaign.conversions || 0).toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-sm text-right text-neutral-900">
                      {GoogleAdsManagementService.formatPercentage(campaign.ctr || 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

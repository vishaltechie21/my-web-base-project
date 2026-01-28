import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProfile } from '../../hooks/useProfile';
import { useGoogleAdsAccount, useGoogleAdsCampaigns, useGoogleAdsSync } from '../../hooks/useGoogleAdsData';
import { GoogleAdsManagementService } from '../../services/GoogleAdsManagementService';
import GoogleAdsMetricCard from '../../components/google-ads/GoogleAdsMetricCard';
import GoogleAdsEmptyState from '../../components/google-ads/GoogleAdsEmptyState';
import GoogleAdsSyncIndicator from '../../components/google-ads/GoogleAdsSyncIndicator';
import GoogleAdsDateRangePicker from '../../components/google-ads/GoogleAdsDateRangePicker';

type ReportType = 'overview' | 'campaigns' | 'performance';

export default function GoogleAdsReports() {
  const navigate = useNavigate();
  const { data: profile } = useProfile();
  const { account, loading: accountLoading } = useGoogleAdsAccount(profile?.id || '');
  const { campaigns, loading, lastSynced, refresh } = useGoogleAdsCampaigns(account?.id || '');
  const { syncing, syncAll } = useGoogleAdsSync(account?.id || '');

  // Date range state
  const [dateRange, setDateRange] = useState({
    startDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    endDate: new Date().toISOString().split('T')[0],
  });

  // Report type state
  const [reportType, setReportType] = useState<ReportType>('overview');

  const handleSync = async () => {
    if (account?.id) {
      await syncAll();
      await refresh();
    }
  };

  // Calculate aggregate metrics
  const metrics = useMemo(() => {
    const activeCampaigns = campaigns.filter((c) => c.status === 'ENABLED');
    const allCampaigns = campaigns;

    const totals = allCampaigns.reduce(
      (acc, campaign) => ({
        impressions: acc.impressions + (campaign.impressions || 0),
        clicks: acc.clicks + (campaign.clicks || 0),
        costMicros: acc.costMicros + (campaign.costMicros || 0),
        conversions: acc.conversions + (campaign.conversions || 0),
        conversionsValue: acc.conversionsValue + (campaign.conversionsValue || 0),
      }),
      { impressions: 0, clicks: 0, costMicros: 0, conversions: 0, conversionsValue: 0 }
    );

    const ctr = totals.impressions > 0 ? totals.clicks / totals.impressions : 0;
    const avgCpc = totals.clicks > 0 ? totals.costMicros / totals.clicks : 0;
    const conversionRate = totals.clicks > 0 ? totals.conversions / totals.clicks : 0;
    const costPerConversion = totals.conversions > 0 ? totals.costMicros / totals.conversions : 0;
    const roas = totals.costMicros > 0 ? (totals.conversionsValue * 1000000) / totals.costMicros : 0;

    return {
      totalCampaigns: allCampaigns.length,
      activeCampaigns: activeCampaigns.length,
      ...totals,
      ctr,
      avgCpc,
      conversionRate,
      costPerConversion,
      roas,
    };
  }, [campaigns]);

  // Campaign performance breakdown
  const campaignPerformance = useMemo(() => {
    return campaigns
      .filter((c) => c.status !== 'REMOVED')
      .sort((a, b) => (b.conversions || 0) - (a.conversions || 0))
      .slice(0, 10);
  }, [campaigns]);

  // Campaign type breakdown
  const campaignTypeBreakdown = useMemo(() => {
    const typeMap = new Map<string, { count: number; impressions: number; clicks: number; cost: number; conversions: number }>();

    for (const campaign of campaigns) {
      const type = campaign.campaignType || 'UNKNOWN';
      const existing = typeMap.get(type) || { count: 0, impressions: 0, clicks: 0, cost: 0, conversions: 0 };
      typeMap.set(type, {
        count: existing.count + 1,
        impressions: existing.impressions + (campaign.impressions || 0),
        clicks: existing.clicks + (campaign.clicks || 0),
        cost: existing.cost + (campaign.costMicros || 0),
        conversions: existing.conversions + (campaign.conversions || 0),
      });
    }

    return Array.from(typeMap.entries())
      .map(([type, data]) => ({ type, ...data }))
      .sort((a, b) => b.conversions - a.conversions);
  }, [campaigns]);

  if (accountLoading || !account) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <div className="flex items-center justify-center h-64">
          <i className="fas fa-spinner fa-spin text-4xl text-primary"></i>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-7xl">
      {/* Header */}
      <div className="flex items-start mb-8">
        <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
          <i className="fas fa-chart-bar text-white text-xl"></i>
        </div>
        <div className="flex-1">
          <h1 className="text-4xl font-bold text-neutral-800 mb-2">Reports</h1>
          <p className="text-neutral-600 text-lg">View your performance reports and analytics</p>
        </div>
      </div>

      {/* Sync Indicator */}
      <div className="mb-6">
        <GoogleAdsSyncIndicator
          lastSyncedAt={lastSynced}
          onSync={handleSync}
          syncing={syncing}
        />
      </div>

      {/* Date Range Picker */}
      <div className="mb-6">
        <GoogleAdsDateRangePicker value={dateRange} onChange={setDateRange} />
      </div>

      {/* Report Type Tabs */}
      <div className="flex gap-2 mb-6">
        {[
          { id: 'overview', label: 'Overview', icon: 'fas fa-chart-pie' },
          { id: 'campaigns', label: 'Campaign Performance', icon: 'fas fa-bullhorn' },
          { id: 'performance', label: 'By Campaign Type', icon: 'fas fa-layer-group' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setReportType(tab.id as ReportType)}
            className={`inline-flex items-center px-4 py-2 rounded-lg text-sm font-medium transition-colors ${reportType === tab.id
              ? 'bg-primary text-white'
              : 'bg-background-secondary text-neutral-700 hover:bg-neutral-100 border'
              }`}
          >
            <i className={`${tab.icon} mr-2`}></i>
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <i className="fas fa-spinner fa-spin text-2xl text-primary"></i>
        </div>
      ) : campaigns.length === 0 ? (
        <GoogleAdsEmptyState
          icon="fas fa-chart-bar"
          title="No Data Available"
          description="Sync your data to see performance reports."
          actionLabel="Sync Now"
          onAction={handleSync}
        />
      ) : (
        <>
          {/* Overview Report */}
          {reportType === 'overview' && (
            <div className="space-y-6">
              {/* Key Metrics */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <GoogleAdsMetricCard
                  title="Total Impressions"
                  value={metrics.impressions.toLocaleString()}
                  icon="fas fa-eye"
                  to="/google-ads/campaigns"
                />
                <GoogleAdsMetricCard
                  title="Total Clicks"
                  value={metrics.clicks.toLocaleString()}
                  icon="fas fa-mouse-pointer"
                  to="/google-ads/campaigns"
                />
                <GoogleAdsMetricCard
                  title="Total Cost"
                  value={GoogleAdsManagementService.formatCurrency(metrics.costMicros, account.currencyCode)}
                  icon="fas fa-dollar-sign"
                  to="/google-ads/campaigns"
                />
                <GoogleAdsMetricCard
                  title="Total Conversions"
                  value={metrics.conversions.toFixed(2)}
                  icon="fas fa-trophy"
                  to="/google-ads/campaigns"
                />
              </div>

              {/* Performance Metrics */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <GoogleAdsMetricCard
                  title="Click-Through Rate"
                  value={GoogleAdsManagementService.formatPercentage(metrics.ctr)}
                  icon="fas fa-percentage"
                  subtitle="Clicks / Impressions"
                  to="/google-ads/campaigns"
                />
                <GoogleAdsMetricCard
                  title="Average CPC"
                  value={GoogleAdsManagementService.formatCurrency(metrics.avgCpc, account.currencyCode)}
                  icon="fas fa-hand-pointer"
                  subtitle="Cost / Clicks"
                  to="/google-ads/campaigns"
                />
                <GoogleAdsMetricCard
                  title="Conversion Rate"
                  value={GoogleAdsManagementService.formatPercentage(metrics.conversionRate)}
                  icon="fas fa-chart-line"
                  subtitle="Conversions / Clicks"
                  to="/google-ads/campaigns"
                />
                <GoogleAdsMetricCard
                  title="Cost per Conversion"
                  value={GoogleAdsManagementService.formatCurrency(metrics.costPerConversion, account.currencyCode)}
                  icon="fas fa-calculator"
                  subtitle="Cost / Conversions"
                  to="/google-ads/campaigns"
                />
              </div>

              {/* Campaign Status Summary */}
              <div className="bg-background-secondary rounded-lg shadow-lg border p-6">
                <h2 className="text-lg font-semibold text-neutral-900 mb-4 flex items-center">
                  <i className="fas fa-chart-pie mr-2 text-neutral-600"></i>
                  Campaign Status Summary
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div
                    className="p-4 bg-success/10 rounded-lg border border-success/20 cursor-pointer hover:shadow-md transition-all"
                    onClick={() => navigate('/google-ads/campaigns?status=ENABLED')}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-neutral-600">Active Campaigns</span>
                      <span className="text-2xl font-bold text-success">{metrics.activeCampaigns}</span>
                    </div>
                  </div>
                  <div
                    className="p-4 bg-warning/10 rounded-lg border border-warning/20 cursor-pointer hover:shadow-md transition-all"
                    onClick={() => navigate('/google-ads/campaigns?status=PAUSED')}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-neutral-600">Paused Campaigns</span>
                      <span className="text-2xl font-bold text-warning">
                        {campaigns.filter((c) => c.status === 'PAUSED').length}
                      </span>
                    </div>
                  </div>
                  <div
                    className="p-4 bg-neutral-100 rounded-lg border border-neutral-200 cursor-pointer hover:shadow-md transition-all"
                    onClick={() => navigate('/google-ads/campaigns')}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-neutral-600">Total Campaigns</span>
                      <span className="text-2xl font-bold text-neutral-900">{metrics.totalCampaigns}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Campaign Performance Report */}
          {reportType === 'campaigns' && (
            <div className="bg-background-secondary rounded-lg shadow-lg border">
              <div className="p-6 border-b border-neutral-200">
                <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
                  <i className="fas fa-bullhorn mr-2 text-neutral-600"></i>
                  Top Performing Campaigns
                </h2>
                <p className="text-sm text-neutral-600 mt-1">Sorted by conversions</p>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full">
                  <thead>
                    <tr className="border-b border-neutral-200 bg-neutral-50">
                      <th className="px-6 py-3 text-left text-xs font-medium text-neutral-600 uppercase tracking-wider">
                        Campaign
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-neutral-600 uppercase tracking-wider">
                        Status
                      </th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase tracking-wider">
                        Impressions
                      </th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase tracking-wider">
                        Clicks
                      </th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase tracking-wider">
                        CTR
                      </th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase tracking-wider">
                        Cost
                      </th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase tracking-wider">
                        Conversions
                      </th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase tracking-wider">
                        Conv. Rate
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-background-secondary divide-y divide-neutral-200">
                    {campaignPerformance.map((campaign) => {
                      const ctr = campaign.impressions > 0 ? campaign.clicks / campaign.impressions : 0;
                      const convRate = campaign.clicks > 0 ? campaign.conversions / campaign.clicks : 0;
                      return (
                        <tr key={campaign.campaignId} className="hover:bg-neutral-50 transition-colors">
                          <td className="px-6 py-4">
                            <div className="text-sm font-medium text-neutral-900">{campaign.campaignName}</div>
                            <div className="text-xs text-neutral-500">{campaign.campaignType}</div>
                          </td>
                          <td className="px-6 py-4">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${campaign.status === 'ENABLED'
                                ? 'bg-success/10 text-success'
                                : campaign.status === 'PAUSED'
                                  ? 'bg-warning/10 text-warning'
                                  : 'bg-neutral-100 text-neutral-600'
                                }`}
                            >
                              {campaign.status === 'ENABLED' ? 'Active' : campaign.status === 'PAUSED' ? 'Paused' : campaign.status}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-sm text-right text-neutral-900">
                            {(campaign.impressions || 0).toLocaleString()}
                          </td>
                          <td className="px-6 py-4 text-sm text-right text-neutral-900">
                            {(campaign.clicks || 0).toLocaleString()}
                          </td>
                          <td className="px-6 py-4 text-sm text-right text-neutral-900">
                            {GoogleAdsManagementService.formatPercentage(ctr)}
                          </td>
                          <td className="px-6 py-4 text-sm text-right text-neutral-900">
                            {GoogleAdsManagementService.formatCurrency(campaign.costMicros || 0, account.currencyCode)}
                          </td>
                          <td className="px-6 py-4 text-sm text-right text-neutral-900 font-medium">
                            {(campaign.conversions || 0).toFixed(2)}
                          </td>
                          <td className="px-6 py-4 text-sm text-right text-neutral-900">
                            {GoogleAdsManagementService.formatPercentage(convRate)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Campaign Type Performance Report */}
          {reportType === 'performance' && (
            <div className="bg-background-secondary rounded-lg shadow-lg border">
              <div className="p-6 border-b border-neutral-200">
                <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
                  <i className="fas fa-layer-group mr-2 text-neutral-600"></i>
                  Performance by Campaign Type
                </h2>
                <p className="text-sm text-neutral-600 mt-1">Aggregated metrics by campaign type</p>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full">
                  <thead>
                    <tr className="border-b border-neutral-200 bg-neutral-50">
                      <th className="px-6 py-3 text-left text-xs font-medium text-neutral-600 uppercase tracking-wider">
                        Campaign Type
                      </th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase tracking-wider">
                        Campaigns
                      </th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase tracking-wider">
                        Impressions
                      </th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase tracking-wider">
                        Clicks
                      </th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase tracking-wider">
                        CTR
                      </th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase tracking-wider">
                        Cost
                      </th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase tracking-wider">
                        Conversions
                      </th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase tracking-wider">
                        Cost/Conv
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-background-secondary divide-y divide-neutral-200">
                    {campaignTypeBreakdown.map((typeData) => {
                      const ctr = typeData.impressions > 0 ? typeData.clicks / typeData.impressions : 0;
                      const costPerConv = typeData.conversions > 0 ? typeData.cost / typeData.conversions : 0;
                      return (
                        <tr key={typeData.type} className="hover:bg-neutral-50 transition-colors">
                          <td className="px-6 py-4">
                            <div className="flex items-center">
                              <i
                                className={`mr-3 text-primary ${typeData.type === 'SEARCH'
                                  ? 'fas fa-search'
                                  : typeData.type === 'DISPLAY'
                                    ? 'fas fa-image'
                                    : typeData.type === 'SHOPPING'
                                      ? 'fas fa-shopping-cart'
                                      : typeData.type === 'VIDEO'
                                        ? 'fas fa-video'
                                        : typeData.type === 'PERFORMANCE_MAX'
                                          ? 'fas fa-rocket'
                                          : 'fas fa-bullhorn'
                                  }`}
                              ></i>
                              <span className="text-sm font-medium text-neutral-900">{typeData.type}</span>
                            </div>
                          </td>
                          <td className="px-6 py-4 text-sm text-right text-neutral-900">{typeData.count}</td>
                          <td className="px-6 py-4 text-sm text-right text-neutral-900">
                            {typeData.impressions.toLocaleString()}
                          </td>
                          <td className="px-6 py-4 text-sm text-right text-neutral-900">
                            {typeData.clicks.toLocaleString()}
                          </td>
                          <td className="px-6 py-4 text-sm text-right text-neutral-900">
                            {GoogleAdsManagementService.formatPercentage(ctr)}
                          </td>
                          <td className="px-6 py-4 text-sm text-right text-neutral-900">
                            {GoogleAdsManagementService.formatCurrency(typeData.cost, account.currencyCode)}
                          </td>
                          <td className="px-6 py-4 text-sm text-right text-neutral-900 font-medium">
                            {typeData.conversions.toFixed(2)}
                          </td>
                          <td className="px-6 py-4 text-sm text-right text-neutral-900">
                            {GoogleAdsManagementService.formatCurrency(costPerConv, account.currencyCode)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

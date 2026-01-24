import { useState } from 'react';
import { useProfile } from '../../hooks/useProfile';
import { useGoogleAdsAccount, useGoogleAdsCampaigns, useGoogleAdsSync } from '../../hooks/useGoogleAdsData';
import { GoogleAdsManagementService } from '../../services/GoogleAdsManagementService';
import GoogleAdsStatusBadge from '../../components/google-ads/GoogleAdsStatusBadge';
import GoogleAdsCampaignTypeIcon from '../../components/google-ads/GoogleAdsCampaignTypeIcon';
import GoogleAdsSyncIndicator from '../../components/google-ads/GoogleAdsSyncIndicator';
import GoogleAdsEmptyState from '../../components/google-ads/GoogleAdsEmptyState';

export default function GoogleAdsCampaigns() {
  const { data: profile } = useProfile();
  const { account, loading: accountLoading } = useGoogleAdsAccount(profile?.id || '');
  const { campaigns, loading, lastSynced, refresh } = useGoogleAdsCampaigns(account?.id || '');
  const { syncing, syncAll } = useGoogleAdsSync(account?.id || '');
  
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const handleSync = async () => {
    if (account?.id) {
      await syncAll();
      await refresh();
    }
  };

  // Filter campaigns
  const filteredCampaigns = campaigns.filter(campaign => {
    if (statusFilter !== 'all' && campaign.status !== statusFilter) return false;
    if (typeFilter !== 'all' && campaign.campaignType !== typeFilter) return false;
    if (searchQuery && !campaign.campaignName.toLowerCase().includes(searchQuery.toLowerCase())) return false;
    return true;
  });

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
          <i className="fas fa-bullhorn text-white text-xl"></i>
        </div>
        <div className="flex-1">
          <h1 className="text-4xl font-bold text-neutral-800 mb-2">Campaigns</h1>
          <p className="text-neutral-600 text-lg">Manage your Google Ads campaigns</p>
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

      {/* Filters */}
      <div className="bg-background-secondary p-4 rounded-lg shadow-lg border mb-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              Search Campaigns
            </label>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name..."
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              Status
            </label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
            >
              <option value="all">All Statuses</option>
              <option value="ENABLED">Active</option>
              <option value="PAUSED">Paused</option>
              <option value="REMOVED">Removed</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              Campaign Type
            </label>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
            >
              <option value="all">All Types</option>
              <option value="SEARCH">Search</option>
              <option value="DISPLAY">Display</option>
              <option value="SHOPPING">Shopping</option>
              <option value="VIDEO">Video</option>
              <option value="PERFORMANCE_MAX">Performance Max</option>
            </select>
          </div>
        </div>
      </div>

      {/* Campaigns Table */}
      <div className="bg-background-secondary rounded-lg shadow-lg border">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <i className="fas fa-spinner fa-spin text-2xl text-primary"></i>
          </div>
        ) : filteredCampaigns.length === 0 ? (
          <GoogleAdsEmptyState
            icon="fas fa-bullhorn"
            title={campaigns.length === 0 ? "No Campaigns Found" : "No Matching Campaigns"}
            description={campaigns.length === 0 ? "Sync your data to see campaigns." : "Try adjusting your filters."}
            actionLabel={campaigns.length === 0 ? "Sync Now" : undefined}
            onAction={campaigns.length === 0 ? handleSync : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50">
                  <th className="px-6 py-3 text-left text-xs font-medium text-neutral-600 uppercase tracking-wider">
                    Campaign
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-neutral-600 uppercase tracking-wider">
                    Type
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-neutral-600 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase tracking-wider">
                    Budget
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase tracking-wider">
                    Impressions
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase tracking-wider">
                    Clicks
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase tracking-wider">
                    Cost
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase tracking-wider">
                    Conversions
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase tracking-wider">
                    CTR
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase tracking-wider">
                    CPC
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {filteredCampaigns.map((campaign) => (
                  <tr key={campaign.campaignId} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-4">
                      <div className="text-sm font-medium text-neutral-900">
                        {campaign.campaignName}
                      </div>
                      <div className="text-xs text-neutral-500">
                        {campaign.biddingStrategyType}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-sm">
                      <div className="flex items-center">
                        <GoogleAdsCampaignTypeIcon campaignType={campaign.campaignType} className="mr-2" />
                        <span className="text-xs text-neutral-600">{campaign.campaignType}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <GoogleAdsStatusBadge status={campaign.status} />
                    </td>
                    <td className="px-6 py-4 text-sm text-right text-neutral-900">
                      {GoogleAdsManagementService.formatCurrency(campaign.budgetAmountMicros || 0, account.currencyCode)}
                    </td>
                    <td className="px-6 py-4 text-sm text-right text-neutral-900">
                      {(campaign.impressions || 0).toLocaleString()}
                    </td>
                    <td className="px-6 py-4 text-sm text-right text-neutral-900">
                      {(campaign.clicks || 0).toLocaleString()}
                    </td>
                    <td className="px-6 py-4 text-sm text-right text-neutral-900">
                      {GoogleAdsManagementService.formatCurrency(campaign.costMicros || 0, account.currencyCode)}
                    </td>
                    <td className="px-6 py-4 text-sm text-right text-neutral-900">
                      {(campaign.conversions || 0).toFixed(2)}
                    </td>
                    <td className="px-6 py-4 text-sm text-right text-neutral-900">
                      {GoogleAdsManagementService.formatPercentage(campaign.ctr || 0)}
                    </td>
                    <td className="px-6 py-4 text-sm text-right text-neutral-900">
                      {GoogleAdsManagementService.formatCurrency(campaign.averageCpcMicros || 0, account.currencyCode)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Summary */}
      {filteredCampaigns.length > 0 && (
        <div className="mt-4 text-sm text-neutral-600">
          Showing {filteredCampaigns.length} of {campaigns.length} campaigns
        </div>
      )}
    </div>
  );
}

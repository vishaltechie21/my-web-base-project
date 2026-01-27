import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useProfile } from '../../hooks/useProfile';
import { useGoogleAdsAccount, useGoogleAdsCampaigns, useGoogleAdsSync } from '../../hooks/useGoogleAdsData';
import { GoogleAdsManagementService } from '../../services/GoogleAdsManagementService';
import GoogleAdsStatusBadge from '../../components/google-ads/GoogleAdsStatusBadge';
import GoogleAdsCampaignTypeIcon from '../../components/google-ads/GoogleAdsCampaignTypeIcon';
import GoogleAdsSyncIndicator from '../../components/google-ads/GoogleAdsSyncIndicator';
import GoogleAdsEmptyState from '../../components/google-ads/GoogleAdsEmptyState';
import ZohoStyleFilterPanel from '../../components/filters/FilterSlidebar';
import type { ZohoFilterData } from '../../components/filters/FilterSlidebar';
import { countActiveZohoFilters, matchesZohoFilters } from '../../utils/zohoFilters';

export default function GoogleAdsCampaigns() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { data: profile } = useProfile();
  const { account, loading: accountLoading } = useGoogleAdsAccount(profile?.id || '');
  const { campaigns, loading, lastSynced, refresh } = useGoogleAdsCampaigns(account?.id || '');
  const { syncing, syncAll } = useGoogleAdsSync(account?.id || '');

  const [showZohoFilters, setShowZohoFilters] = useState(false);
  const [zohoFilters, setZohoFilters] = useState<ZohoFilterData>({ fieldFilters: [] });
  const [activeZohoFiltersCount, setActiveZohoFiltersCount] = useState(0);
  const [isFilterCollapsed, setIsFilterCollapsed] = useState(false);
  const [isFilterHovered, setIsFilterHovered] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const handleSync = async () => {
    if (account?.id) {
      await syncAll();
      await refresh();
    }
  };

  const handleApplyZohoFilters = (filters: ZohoFilterData) => {
    setZohoFilters(filters);
    setActiveZohoFiltersCount(countActiveZohoFilters(filters));
    setShowZohoFilters(false);
  };

  const handleClearZohoFilters = () => {
    setZohoFilters({ fieldFilters: [] });
    setActiveZohoFiltersCount(0);
  };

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

  const filteredCampaigns = useMemo(() => {
    return campaigns.filter((campaign) => {
      const matchesFilter = matchesZohoFilters(campaign, zohoFilters);
      if (!matchesFilter) return false;

      if (!searchTerm) return true;
      const s = searchTerm.toLowerCase();
      return (
        campaign.campaignName.toLowerCase().includes(s) ||
        campaign.campaignType.toLowerCase().includes(s) ||
        campaign.status.toLowerCase().includes(s) ||
        campaign.biddingStrategyType?.toLowerCase().includes(s)
      );
    });
  }, [campaigns, zohoFilters, searchTerm]);

  type SortField =
    | 'campaignName'
    | 'campaignType'
    | 'status'
    | 'budgetAmountMicros'
    | 'impressions'
    | 'clicks'
    | 'costMicros'
    | 'conversions'
    | 'ctr'
    | 'averageCpcMicros';

  const [sortField, setSortField] = useState<SortField>('impressions');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
      return;
    }
    setSortField(field);
    setSortDirection('asc');
  };

  const sortedCampaigns = useMemo(() => {
    const copy = [...filteredCampaigns];
    const dir = sortDirection === 'asc' ? 1 : -1;

    copy.sort((a, b) => {
      const av = a[sortField];
      const bv = b[sortField];

      if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir;
      const as = String(av ?? '').toLowerCase();
      const bs = String(bv ?? '').toLowerCase();
      return as.localeCompare(bs) * dir;
    });

    return copy;
  }, [filteredCampaigns, sortDirection, sortField]);

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) return <i className="fas fa-sort ml-2 text-neutral-400"></i>;
    return (
      <i
        className={`fas ${sortDirection === 'asc' ? 'fa-sort-up' : 'fa-sort-down'} ml-2 text-neutral-600`}
      ></i>
    );
  };

  useEffect(() => {
    const status = searchParams.get('status');
    if (!status) return;

    const preset: ZohoFilterData = {
      fieldFilters: [
        {
          id: 'status',
          field: 'status',
          label: 'Status',
          type: 'multiselect',
          operator: 'include',
          value: [status],
          options: ['ENABLED', 'PAUSED', 'REMOVED'],
          active: true
        }
      ]
    };

    setZohoFilters(preset);
    setActiveZohoFiltersCount(countActiveZohoFilters(preset));
  }, [searchParams]);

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
    <div className="flex w-full min-h-0 overflow-x-hidden">
      {/* Filter Sidebar */}
      {showZohoFilters && profile && (
        <div
          className={`${(isFilterCollapsed && !isFilterHovered) ? 'w-20' : 'w-80'} flex-shrink-0 overflow-hidden border-r border-neutral-200 shadow-lg rounded-lg mr-5 transition-all duration-300 relative`}
          onMouseEnter={() => setIsFilterHovered(true)}
          onMouseLeave={() => setIsFilterHovered(false)}
        >
          <ZohoStyleFilterPanel
            entityType="google_ads_campaigns"
            userRole={profile.role}
            userId={profile.id}
            onApplyFilters={handleApplyZohoFilters}
            onClearFilters={handleClearZohoFilters}
            activeFilterCount={activeZohoFiltersCount}
            isCollapsed={isFilterCollapsed && !isFilterHovered}
            onClose={() => setShowZohoFilters(false)}
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0">
        <div className="mx-auto w-full max-w-7xl">
          {/* Header */}
          <div className="flex items-start justify-between mb-8">
            <div className="flex items-start">
              <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                <i className="fas fa-bullhorn text-white text-xl"></i>
              </div>
              <div className="flex-1">
                <h1 className="text-4xl font-bold text-neutral-800 mb-2">Campaigns</h1>
                <p className="text-neutral-600 text-lg">Manage your Google Ads campaigns</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {activeZohoFiltersCount > 0 && (
                <button
                  type="button"
                  onClick={handleClearZohoFilters}
                  className="text-sm text-neutral-600 hover:text-neutral-900 mr-2"
                >
                  Clear filters
                </button>
              )}

              <div className="relative">
                <i className="fas fa-search absolute left-3 top-1/2 transform -translate-y-1/2 text-neutral-400"></i>
                <input
                  type="text"
                  placeholder="Search campaigns..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10 pr-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary w-64 text-sm"
                />
              </div>

              <button
                type="button"
                onClick={() => setShowZohoFilters(!showZohoFilters)}
                className="inline-flex items-center px-4 py-2 bg-background-secondary border rounded-lg shadow-sm hover:bg-background-secondary/80 transition-colors"
              >
                <i className="fas fa-filter mr-2 text-neutral-700"></i>
                <span className="text-sm font-medium text-neutral-900">{showZohoFilters ? 'Hide Filters' : 'Filters'}</span>
                {activeZohoFiltersCount > 0 && (
                  <span className="ml-2 text-xs font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                    {activeZohoFiltersCount}
                  </span>
                )}
              </button>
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
                    <tr className="border-b border-neutral-200 bg-neutral-50">
                      <th className="px-6 py-3 text-left text-xs font-medium text-neutral-600 uppercase tracking-wider">
                        <button type="button" className="inline-flex items-center" onClick={() => handleSort('campaignName')}>
                          Campaign {renderSortIcon('campaignName')}
                        </button>
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-neutral-600 uppercase tracking-wider">
                        <button type="button" className="inline-flex items-center" onClick={() => handleSort('campaignType')}>
                          Type {renderSortIcon('campaignType')}
                        </button>
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-neutral-600 uppercase tracking-wider">
                        <button type="button" className="inline-flex items-center" onClick={() => handleSort('status')}>
                          Status {renderSortIcon('status')}
                        </button>
                      </th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase tracking-wider">
                        <button type="button" className="inline-flex items-center" onClick={() => handleSort('budgetAmountMicros')}>
                          Budget {renderSortIcon('budgetAmountMicros')}
                        </button>
                      </th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase tracking-wider">
                        <button type="button" className="inline-flex items-center" onClick={() => handleSort('impressions')}>
                          Impressions {renderSortIcon('impressions')}
                        </button>
                      </th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase tracking-wider">
                        <button type="button" className="inline-flex items-center" onClick={() => handleSort('clicks')}>
                          Clicks {renderSortIcon('clicks')}
                        </button>
                      </th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase tracking-wider">
                        <button type="button" className="inline-flex items-center" onClick={() => handleSort('costMicros')}>
                          Cost {renderSortIcon('costMicros')}
                        </button>
                      </th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase tracking-wider">
                        <button type="button" className="inline-flex items-center" onClick={() => handleSort('conversions')}>
                          Conversions {renderSortIcon('conversions')}
                        </button>
                      </th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase tracking-wider">
                        <button type="button" className="inline-flex items-center" onClick={() => handleSort('ctr')}>
                          CTR {renderSortIcon('ctr')}
                        </button>
                      </th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase tracking-wider">
                        <button type="button" className="inline-flex items-center" onClick={() => handleSort('averageCpcMicros')}>
                          CPC {renderSortIcon('averageCpcMicros')}
                        </button>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-background-secondary divide-y divide-neutral-200">
                    {sortedCampaigns.map((campaign) => (
                      <tr
                        key={campaign.campaignId}
                        className="hover:bg-neutral-50 transition-colors cursor-pointer"
                        onClick={() => navigate(`/google-ads/campaigns/${campaign.campaignId}`)}
                      >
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
                            <span className="text-xs text-neutral-600">{getCampaignTypeLabel(campaign.campaignType)}</span>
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
      </div>
    </div>
  );
}

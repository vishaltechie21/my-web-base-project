import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProfile } from '../../hooks/useProfile';
import { useGoogleAdsAccount, useGoogleAdsBiddingStrategies, useGoogleAdsSync } from '../../hooks/useGoogleAdsData';
import { GoogleAdsManagementService } from '../../services/GoogleAdsManagementService';
import GoogleAdsEmptyState from '../../components/google-ads/GoogleAdsEmptyState';
import GoogleAdsSyncIndicator from '../../components/google-ads/GoogleAdsSyncIndicator';
import ZohoStyleFilterPanel from '../../components/filters/FilterSlidebar';
import type { ZohoFilterData } from '../../components/filters/FilterSlidebar';
import { countActiveZohoFilters, matchesZohoFilters } from '../../utils/zohoFilters';

type SortField = 'biddingStrategyType' | 'campaignCount' | 'totalBudgetMicros' | 'totalImpressions' | 'totalClicks' | 'totalCostMicros' | 'totalConversions' | 'avgCtr';

// Helper to get readable bidding strategy name
const getBiddingStrategyLabel = (type: string): string => {
  const labels: Record<string, string> = {
    'MAXIMIZE_CONVERSIONS': 'Maximize Conversions',
    'MAXIMIZE_CONVERSION_VALUE': 'Maximize Conversion Value',
    'TARGET_CPA': 'Target CPA',
    'TARGET_ROAS': 'Target ROAS',
    'TARGET_SPEND': 'Target Spend',
    'MAXIMIZE_CLICKS': 'Maximize Clicks',
    'MANUAL_CPC': 'Manual CPC',
    'MANUAL_CPM': 'Manual CPM',
    'MANUAL_CPV': 'Manual CPV',
    'ENHANCED_CPC': 'Enhanced CPC',
    'TARGET_IMPRESSION_SHARE': 'Target Impression Share',
    'COMMISSION': 'Commission',
    'PERCENT_CPC': 'Percent CPC',
    'UNSPECIFIED': 'Unspecified',
    'UNKNOWN': 'Unknown',
  };
  return labels[type] || type;
};

// Helper to get bidding strategy icon
const getBiddingStrategyIcon = (type: string): string => {
  const icons: Record<string, string> = {
    'MAXIMIZE_CONVERSIONS': 'fas fa-chart-line',
    'MAXIMIZE_CONVERSION_VALUE': 'fas fa-coins',
    'TARGET_CPA': 'fas fa-bullseye',
    'TARGET_ROAS': 'fas fa-percentage',
    'TARGET_SPEND': 'fas fa-wallet',
    'MAXIMIZE_CLICKS': 'fas fa-mouse-pointer',
    'MANUAL_CPC': 'fas fa-hand-pointer',
    'MANUAL_CPM': 'fas fa-eye',
    'MANUAL_CPV': 'fas fa-video',
    'ENHANCED_CPC': 'fas fa-bolt',
    'TARGET_IMPRESSION_SHARE': 'fas fa-chart-pie',
  };
  return icons[type] || 'fas fa-dollar-sign';
};

export default function GoogleAdsBiddingStrategies() {
  const navigate = useNavigate();
  const { data: profile } = useProfile();
  const { account, loading: accountLoading } = useGoogleAdsAccount(profile?.id || '');
  const { biddingStrategies, loading, refresh } = useGoogleAdsBiddingStrategies(account?.id || '');
  const { syncing, syncAll } = useGoogleAdsSync(account?.id || '');

  // Filter state
  const [showZohoFilters, setShowZohoFilters] = useState(false);
  const [zohoFilters, setZohoFilters] = useState<ZohoFilterData>({ fieldFilters: [] });
  const [activeZohoFiltersCount, setActiveZohoFiltersCount] = useState(0);

  // Sorting state
  const [sortField, setSortField] = useState<SortField>('campaignCount');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');

  // Expanded rows state
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());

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

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
      return;
    }
    setSortField(field);
    setSortDirection('desc');
  };

  const toggleRowExpand = (strategyType: string) => {
    setExpandedRows((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(strategyType)) {
        newSet.delete(strategyType);
      } else {
        newSet.add(strategyType);
      }
      return newSet;
    });
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) return <i className="fas fa-sort ml-2 text-neutral-400"></i>;
    return (
      <i
        className={`fas ${sortDirection === 'asc' ? 'fa-sort-up' : 'fa-sort-down'} ml-2 text-neutral-600`}
      ></i>
    );
  };

  // Filter and sort bidding strategies
  const filteredStrategies = biddingStrategies.filter((strategy) => matchesZohoFilters(strategy, zohoFilters));

  const sortedStrategies = useMemo(() => {
    const copy = [...filteredStrategies];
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
  }, [filteredStrategies, sortDirection, sortField]);

  // Calculate totals
  const totals = useMemo(() => {
    return filteredStrategies.reduce(
      (acc, strategy) => ({
        campaigns: acc.campaigns + strategy.campaignCount,
        budget: acc.budget + strategy.totalBudgetMicros,
        impressions: acc.impressions + strategy.totalImpressions,
        clicks: acc.clicks + strategy.totalClicks,
        cost: acc.cost + strategy.totalCostMicros,
        conversions: acc.conversions + strategy.totalConversions,
      }),
      { campaigns: 0, budget: 0, impressions: 0, clicks: 0, cost: 0, conversions: 0 }
    );
  }, [filteredStrategies]);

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
          <i className="fas fa-dollar-sign text-white text-xl"></i>
        </div>
        <div className="flex-1">
          <h1 className="text-4xl font-bold text-neutral-800 mb-2">Bidding Strategies</h1>
          <p className="text-neutral-600 text-lg">View your bidding strategies and their performance</p>
        </div>
      </div>

      {/* Sync Indicator */}
      <div className="mb-6">
        <GoogleAdsSyncIndicator
          lastSyncedAt={null}
          onSync={handleSync}
          syncing={syncing}
        />
      </div>

      {/* Filters */}
      <div className="flex items-center justify-between mb-6">
        <button
          type="button"
          onClick={() => setShowZohoFilters(true)}
          className="inline-flex items-center px-4 py-2 bg-background-secondary border rounded-lg shadow-sm hover:bg-background-secondary/80 transition-colors"
        >
          <i className="fas fa-filter mr-2 text-neutral-700"></i>
          <span className="text-sm font-medium text-neutral-900">Filters</span>
          {activeZohoFiltersCount > 0 && (
            <span className="ml-2 text-xs font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-full">
              {activeZohoFiltersCount}
            </span>
          )}
        </button>

        {activeZohoFiltersCount > 0 && (
          <button
            type="button"
            onClick={handleClearZohoFilters}
            className="text-sm text-neutral-600 hover:text-neutral-900"
          >
            Clear filters
          </button>
        )}
      </div>

      {showZohoFilters && profile && (
        <ZohoStyleFilterPanel
          entityType="google_ads_bidding_strategies"
          userRole={profile.role}
          userId={profile.id}
          onApplyFilters={handleApplyZohoFilters}
          onClearFilters={handleClearZohoFilters}
          activeFilterCount={activeZohoFiltersCount}
          onClose={() => setShowZohoFilters(false)}
        />
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-6">
        <div className="bg-background-secondary p-4 rounded-lg shadow border">
          <p className="text-sm text-neutral-600">Strategies</p>
          <p className="text-2xl font-bold text-neutral-900">{filteredStrategies.length}</p>
        </div>
        <div className="bg-background-secondary p-4 rounded-lg shadow border">
          <p className="text-sm text-neutral-600">Campaigns</p>
          <p className="text-2xl font-bold text-neutral-900">{totals.campaigns}</p>
        </div>
        <div className="bg-background-secondary p-4 rounded-lg shadow border">
          <p className="text-sm text-neutral-600">Total Budget</p>
          <p className="text-2xl font-bold text-neutral-900">
            {GoogleAdsManagementService.formatCurrency(totals.budget, account.currencyCode)}
          </p>
        </div>
        <div className="bg-background-secondary p-4 rounded-lg shadow border">
          <p className="text-sm text-neutral-600">Total Clicks</p>
          <p className="text-2xl font-bold text-neutral-900">{totals.clicks.toLocaleString()}</p>
        </div>
        <div className="bg-background-secondary p-4 rounded-lg shadow border">
          <p className="text-sm text-neutral-600">Total Cost</p>
          <p className="text-2xl font-bold text-neutral-900">
            {GoogleAdsManagementService.formatCurrency(totals.cost, account.currencyCode)}
          </p>
        </div>
        <div className="bg-background-secondary p-4 rounded-lg shadow border">
          <p className="text-sm text-neutral-600">Conversions</p>
          <p className="text-2xl font-bold text-neutral-900">{totals.conversions.toFixed(2)}</p>
        </div>
      </div>

      {/* Bidding Strategies Table */}
      <div className="bg-background-secondary rounded-lg shadow-lg border">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <i className="fas fa-spinner fa-spin text-2xl text-primary"></i>
          </div>
        ) : filteredStrategies.length === 0 ? (
          <GoogleAdsEmptyState
            icon="fas fa-dollar-sign"
            title={biddingStrategies.length === 0 ? 'No Bidding Strategies Found' : 'No Matching Strategies'}
            description={
              biddingStrategies.length === 0
                ? 'Sync your data to see bidding strategies.'
                : 'Try adjusting your filters.'
            }
            actionLabel={biddingStrategies.length === 0 ? 'Sync Now' : undefined}
            onAction={biddingStrategies.length === 0 ? handleSync : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead>
                <tr className="border-b border-neutral-200 bg-neutral-50">
                  <th className="px-6 py-3 text-left text-xs font-medium text-neutral-600 uppercase tracking-wider w-8"></th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-neutral-600 uppercase tracking-wider">
                    <button type="button" className="inline-flex items-center" onClick={() => handleSort('biddingStrategyType')}>
                      Strategy {renderSortIcon('biddingStrategyType')}
                    </button>
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase tracking-wider">
                    <button type="button" className="inline-flex items-center" onClick={() => handleSort('campaignCount')}>
                      Campaigns {renderSortIcon('campaignCount')}
                    </button>
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase tracking-wider">
                    <button type="button" className="inline-flex items-center" onClick={() => handleSort('totalBudgetMicros')}>
                      Budget {renderSortIcon('totalBudgetMicros')}
                    </button>
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase tracking-wider">
                    <button type="button" className="inline-flex items-center" onClick={() => handleSort('totalImpressions')}>
                      Impressions {renderSortIcon('totalImpressions')}
                    </button>
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase tracking-wider">
                    <button type="button" className="inline-flex items-center" onClick={() => handleSort('totalClicks')}>
                      Clicks {renderSortIcon('totalClicks')}
                    </button>
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase tracking-wider">
                    <button type="button" className="inline-flex items-center" onClick={() => handleSort('avgCtr')}>
                      CTR {renderSortIcon('avgCtr')}
                    </button>
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase tracking-wider">
                    <button type="button" className="inline-flex items-center" onClick={() => handleSort('totalCostMicros')}>
                      Cost {renderSortIcon('totalCostMicros')}
                    </button>
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase tracking-wider">
                    <button type="button" className="inline-flex items-center" onClick={() => handleSort('totalConversions')}>
                      Conversions {renderSortIcon('totalConversions')}
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="bg-background-secondary divide-y divide-neutral-200">
                {sortedStrategies.map((strategy) => {
                  const isExpanded = expandedRows.has(strategy.biddingStrategyType);
                  return (
                    <>
                      <tr
                        key={strategy.biddingStrategyType}
                        className="hover:bg-neutral-50 transition-colors cursor-pointer"
                        onClick={() => toggleRowExpand(strategy.biddingStrategyType)}
                      >
                        <td className="px-6 py-4">
                          <i className={`fas ${isExpanded ? 'fa-chevron-down' : 'fa-chevron-right'} text-neutral-400`}></i>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center">
                            <i className={`${getBiddingStrategyIcon(strategy.biddingStrategyType)} text-primary mr-3`}></i>
                            <div>
                              <div className="text-sm font-medium text-neutral-900">
                                {getBiddingStrategyLabel(strategy.biddingStrategyType)}
                              </div>
                              <div className="text-xs text-neutral-500">{strategy.biddingStrategyType}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4 text-sm text-right text-neutral-900">
                          {strategy.campaignCount}
                        </td>
                        <td className="px-6 py-4 text-sm text-right text-neutral-900">
                          {GoogleAdsManagementService.formatCurrency(strategy.totalBudgetMicros, account.currencyCode)}
                        </td>
                        <td className="px-6 py-4 text-sm text-right text-neutral-900">
                          {strategy.totalImpressions.toLocaleString()}
                        </td>
                        <td className="px-6 py-4 text-sm text-right text-neutral-900">
                          {strategy.totalClicks.toLocaleString()}
                        </td>
                        <td className="px-6 py-4 text-sm text-right text-neutral-900">
                          {GoogleAdsManagementService.formatPercentage(strategy.avgCtr)}
                        </td>
                        <td className="px-6 py-4 text-sm text-right text-neutral-900">
                          {GoogleAdsManagementService.formatCurrency(strategy.totalCostMicros, account.currencyCode)}
                        </td>
                        <td className="px-6 py-4 text-sm text-right text-neutral-900">
                          {strategy.totalConversions.toFixed(2)}
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr key={`${strategy.biddingStrategyType}-expanded`}>
                          <td colSpan={9} className="px-6 py-4 bg-neutral-50">
                            <div className="ml-8">
                              <h4 className="text-sm font-medium text-neutral-700 mb-3">Campaigns using this strategy:</h4>
                              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                                {strategy.campaigns.map((campaign) => (
                                  <div
                                    key={campaign.campaignId}
                                    className="bg-background-secondary p-3 rounded-lg border cursor-pointer hover:border-primary transition-colors"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      navigate(`/google-ads/campaigns/${campaign.campaignId}`);
                                    }}
                                  >
                                    <div className="flex items-center justify-between">
                                      <span className="text-sm font-medium text-neutral-900 truncate">
                                        {campaign.campaignName}
                                      </span>
                                      <span
                                        className={`text-xs px-2 py-0.5 rounded-full ${
                                          campaign.status === 'ENABLED'
                                            ? 'bg-success/10 text-success'
                                            : campaign.status === 'PAUSED'
                                            ? 'bg-warning/10 text-warning'
                                            : 'bg-neutral-100 text-neutral-600'
                                        }`}
                                      >
                                        {campaign.status === 'ENABLED' ? 'Active' : campaign.status === 'PAUSED' ? 'Paused' : campaign.status}
                                      </span>
                                    </div>
                                    <div className="text-xs text-neutral-500 mt-1">
                                      Budget: {GoogleAdsManagementService.formatCurrency(campaign.budgetAmountMicros, account.currencyCode)}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Summary */}
      {filteredStrategies.length > 0 && (
        <div className="mt-4 text-sm text-neutral-600">
          Showing {filteredStrategies.length} bidding strategies across {totals.campaigns} campaigns
        </div>
      )}
    </div>
  );
}

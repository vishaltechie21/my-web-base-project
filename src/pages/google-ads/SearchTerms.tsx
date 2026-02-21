import { useMemo, useState } from 'react';
import { useProfile } from '../../hooks/useProfile';
import { useGoogleAdsAccount, useGoogleAdsSearchTerms, useGoogleAdsSync } from '../../hooks/useGoogleAdsData';
import { GoogleAdsManagementService } from '../../services/GoogleAdsManagementService';
import GoogleAdsEmptyState from '../../components/google-ads/GoogleAdsEmptyState';
import GoogleAdsSyncIndicator from '../../components/google-ads/GoogleAdsSyncIndicator';
import GoogleAdsDateRangePicker from '../../components/google-ads/GoogleAdsDateRangePicker';
import ZohoStyleFilterPanel from '../../components/filters/FilterSlidebar';
import type { ZohoFilterData } from '../../components/filters/FilterSlidebar';
import { countActiveZohoFilters, matchesZohoFilters } from '../../utils/zohoFilters';
import { useUnsavedChangesPrompt } from '../../hooks/useUnsavedChangesPrompt';

type SortField = 'searchTerm' | 'campaignName' | 'adGroupName' | 'matchType' | 'impressions' | 'clicks' | 'costMicros' | 'conversions' | 'ctr';

export default function GoogleAdsSearchTerms() {
  const { data: profile } = useProfile();
  const { account, loading: accountLoading } = useGoogleAdsAccount(profile?.id || '');

  // Date range state
  const [dateRange, setDateRange] = useState({
    startDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    endDate: new Date().toISOString().split('T')[0],
  });

  const { searchTerms, loading, refresh } = useGoogleAdsSearchTerms(
    account?.id || '',
    dateRange.startDate,
    dateRange.endDate
  );
  const { syncing, syncAll } = useGoogleAdsSync(account?.id || '');

  const handleSync = async () => {
    if (account?.id) {
      await syncAll();
      await refresh(dateRange.startDate, dateRange.endDate);
    }
  };

  // Filter state
  const [showZohoFilters, setShowZohoFilters] = useState(false);
  const [zohoFilters, setZohoFilters] = useState<ZohoFilterData>({ fieldFilters: [] });
  const [activeZohoFiltersCount, setActiveZohoFiltersCount] = useState(0);
  const [isFilterCollapsed] = useState(false);
  const [isFilterHovered, setIsFilterHovered] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  // Sorting state
  const [sortField, setSortField] = useState<SortField>('clicks');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');

  const handleApplyZohoFilters = (filters: ZohoFilterData) => {
    setZohoFilters(filters);
    setActiveZohoFiltersCount(countActiveZohoFilters(filters));
    setShowZohoFilters(false);
  };

  const handleClearZohoFilters = () => {
    setZohoFilters({ fieldFilters: [] });
    setActiveZohoFiltersCount(0);
  };
  const handleClearAllFilters = () => {
    setSearchTerm('');
    handleClearZohoFilters();
  };
  const hasActiveFilters = Boolean(searchTerm.trim()) || activeZohoFiltersCount > 0;

  useUnsavedChangesPrompt({
    active: hasActiveFilters,
    message: 'Please clear the filters before leaving this tab.',
    confirmText: 'Clear Filters',
    cancelText: 'Stay',
    icon: 'warning',
    onConfirm: () => {
      handleClearAllFilters();
    },
    beforeUnload: false
  });

  const handleDateRangeChange = (range: { startDate: string; endDate: string }) => {
    setDateRange(range);
    refresh(range.startDate, range.endDate);
  };

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
      return;
    }
    setSortField(field);
    setSortDirection('desc');
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) return <i className="fas fa-sort ml-2 text-neutral-400"></i>;
    return (
      <i
        className={`fas ${sortDirection === 'asc' ? 'fa-sort-up' : 'fa-sort-down'} ml-2 text-neutral-600`}
      ></i>
    );
  };

  // Filter and sort search terms
  const filteredSearchTerms = useMemo(() => {
    return searchTerms.filter((term) => {
      const matchesFilter = matchesZohoFilters(term, zohoFilters);
      if (!matchesFilter) return false;

      if (!searchTerm) return true;
      const s = searchTerm.toLowerCase();
      return (
        term.searchTerm.toLowerCase().includes(s) ||
        term.campaignName.toLowerCase().includes(s) ||
        term.adGroupName.toLowerCase().includes(s) ||
        term.matchType.toLowerCase().includes(s)
      );
    });
  }, [searchTerms, zohoFilters, searchTerm]);

  const sortedSearchTerms = useMemo(() => {
    const copy = [...filteredSearchTerms];
    const dir = sortDirection === 'asc' ? 1 : -1;

    copy.sort((a, b) => {
      let av: string | number;
      let bv: string | number;

      if (sortField === 'ctr') {
        av = a.impressions > 0 ? a.clicks / a.impressions : 0;
        bv = b.impressions > 0 ? b.clicks / b.impressions : 0;
      } else {
        av = a[sortField];
        bv = b[sortField];
      }

      if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir;
      const as = String(av ?? '').toLowerCase();
      const bs = String(bv ?? '').toLowerCase();
      return as.localeCompare(bs) * dir;
    });

    return copy;
  }, [filteredSearchTerms, sortDirection, sortField]);

  // Calculate totals
  const totals = useMemo(() => {
    return filteredSearchTerms.reduce(
      (acc, term) => ({
        impressions: acc.impressions + (term.impressions || 0),
        clicks: acc.clicks + (term.clicks || 0),
        costMicros: acc.costMicros + (term.costMicros || 0),
        conversions: acc.conversions + (term.conversions || 0),
      }),
      { impressions: 0, clicks: 0, costMicros: 0, conversions: 0 }
    );
  }, [filteredSearchTerms]);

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
            entityType="google_ads_search_terms"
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
                <i className="fas fa-search text-white text-xl"></i>
              </div>
              <div className="flex-1">
                <h1 className="text-4xl font-bold text-neutral-800 mb-2">Search Terms</h1>
                <p className="text-neutral-600 text-lg">View search terms that triggered your ads</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <GoogleAdsSyncIndicator
                lastSyncedAt={account?.lastSyncAt ? new Date(account.lastSyncAt) : null}
                onSync={handleSync}
                syncing={syncing}
              />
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
                  placeholder="Search terms..."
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

          {/* Date Range Picker */}
          <div className="mb-6">
            <GoogleAdsDateRangePicker value={dateRange} onChange={handleDateRangeChange} />
          </div>


          {/* Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
            <div className="bg-background-secondary p-4 rounded-lg shadow border">
              <p className="text-sm text-neutral-600">Total Impressions</p>
              <p className="text-2xl font-bold text-neutral-900">{totals.impressions.toLocaleString()}</p>
            </div>
            <div className="bg-background-secondary p-4 rounded-lg shadow border">
              <p className="text-sm text-neutral-600">Total Clicks</p>
              <p className="text-2xl font-bold text-neutral-900">{totals.clicks.toLocaleString()}</p>
            </div>
            <div className="bg-background-secondary p-4 rounded-lg shadow border">
              <p className="text-sm text-neutral-600">Total Cost</p>
              <p className="text-2xl font-bold text-neutral-900">
                {GoogleAdsManagementService.formatCurrency(totals.costMicros, account?.currencyCode)}
              </p>
            </div>
            <div className="bg-background-secondary p-4 rounded-lg shadow border">
              <p className="text-sm text-neutral-600">Total Conversions</p>
              <p className="text-2xl font-bold text-neutral-900">{totals.conversions.toFixed(2)}</p>
            </div>
          </div>

          {/* Search Terms Table */}
          <div className="bg-background-secondary rounded-lg shadow-lg border">
            {loading ? (
              <div className="flex items-center justify-center py-12">
                <i className="fas fa-spinner fa-spin text-2xl text-primary"></i>
              </div>
            ) : filteredSearchTerms.length === 0 ? (
              <GoogleAdsEmptyState
                icon="fas fa-search"
                title={searchTerms.length === 0 ? 'No Search Terms Found' : 'No Matching Search Terms'}
                description={
                  searchTerms.length === 0
                    ? 'Search terms data will appear here once your ads receive search traffic.'
                    : 'Try adjusting your filters or date range.'
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full">
                  <thead>
                    <tr className="border-b border-neutral-200 bg-neutral-50">
                      <th className="px-6 py-3 text-left text-xs font-medium text-neutral-600 uppercase tracking-wider">
                        <button type="button" className="inline-flex items-center" onClick={() => handleSort('searchTerm')}>
                          Search Term {renderSortIcon('searchTerm')}
                        </button>
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-neutral-600 uppercase tracking-wider">
                        <button type="button" className="inline-flex items-center" onClick={() => handleSort('campaignName')}>
                          Campaign {renderSortIcon('campaignName')}
                        </button>
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-neutral-600 uppercase tracking-wider">
                        <button type="button" className="inline-flex items-center" onClick={() => handleSort('adGroupName')}>
                          Ad Group {renderSortIcon('adGroupName')}
                        </button>
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-neutral-600 uppercase tracking-wider">
                        <button type="button" className="inline-flex items-center" onClick={() => handleSort('matchType')}>
                          Match Type {renderSortIcon('matchType')}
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
                        <button type="button" className="inline-flex items-center" onClick={() => handleSort('ctr')}>
                          CTR {renderSortIcon('ctr')}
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
                    </tr>
                  </thead>
                  <tbody className="bg-background-secondary divide-y divide-neutral-200">
                    {sortedSearchTerms.map((term, index) => {
                      const ctr = term.impressions > 0 ? term.clicks / term.impressions : 0;
                      return (
                        <tr
                          key={`${term.searchTerm}-${term.campaignId}-${term.adGroupId}-${index}`}
                          className="hover:bg-neutral-50 transition-colors"
                        >
                          <td className="px-6 py-4">
                            <div className="text-sm font-medium text-neutral-900">{term.searchTerm}</div>
                          </td>
                          <td className="px-6 py-4 text-sm text-neutral-700">{term.campaignName}</td>
                          <td className="px-6 py-4 text-sm text-neutral-700">{term.adGroupName}</td>
                          <td className="px-6 py-4">
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-neutral-100 text-neutral-700">
                              {term.matchType}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-sm text-right text-neutral-900">
                            {(term.impressions || 0).toLocaleString()}
                          </td>
                          <td className="px-6 py-4 text-sm text-right text-neutral-900">
                            {(term.clicks || 0).toLocaleString()}
                          </td>
                          <td className="px-6 py-4 text-sm text-right text-neutral-900">
                            {GoogleAdsManagementService.formatPercentage(ctr)}
                          </td>
                          <td className="px-6 py-4 text-sm text-right text-neutral-900">
                            {GoogleAdsManagementService.formatCurrency(term.costMicros || 0, account?.currencyCode)}
                          </td>
                          <td className="px-6 py-4 text-sm text-right text-neutral-900">
                            {(term.conversions || 0).toFixed(2)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Summary */}
          {filteredSearchTerms.length > 0 && (
            <div className="mt-4 text-sm text-neutral-600">
              Showing {filteredSearchTerms.length} of {searchTerms.length} search terms
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProfile } from '../../hooks/useProfile';
import { useGoogleAdsAccount, useGoogleAdsKeywords, useGoogleAdsSync } from '../../hooks/useGoogleAdsData';
import GoogleAdsStatusBadge from '../../components/google-ads/GoogleAdsStatusBadge';
import GoogleAdsSyncIndicator from '../../components/google-ads/GoogleAdsSyncIndicator';
import GoogleAdsEmptyState from '../../components/google-ads/GoogleAdsEmptyState';
import ZohoStyleFilterPanel from '../../components/filters/FilterSlidebar';
import type { ZohoFilterData } from '../../components/filters/FilterSlidebar';
import { countActiveZohoFilters, matchesZohoFilters } from '../../utils/zohoFilters';
import { useUnsavedChangesPrompt } from '../../hooks/useUnsavedChangesPrompt';

export default function GoogleAdsKeywords() {
  const navigate = useNavigate();
  const { data: profile } = useProfile();
  const { account } = useGoogleAdsAccount(profile?.id || '');
  const { keywords, loading, refresh } = useGoogleAdsKeywords(account?.id || '');
  const { syncing, syncAll } = useGoogleAdsSync(account?.id || '');

  const handleSync = async () => {
    if (account?.id) {
      await syncAll();
      await refresh();
    }
  };

  const [showZohoFilters, setShowZohoFilters] = useState(false);
  const [zohoFilters, setZohoFilters] = useState<ZohoFilterData>({ fieldFilters: [] });
  const [activeZohoFiltersCount, setActiveZohoFiltersCount] = useState(0);
  const [isFilterHovered, setIsFilterHovered] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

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

  const filteredKeywords = useMemo(() => {
    return keywords.filter((keyword) => {
      const matchesFilter = matchesZohoFilters(keyword, zohoFilters);
      if (!matchesFilter) return false;

      if (!searchTerm) return true;
      const s = searchTerm.toLowerCase();
      return (
        keyword.keywordText.toLowerCase().includes(s) ||
        keyword.status.toLowerCase().includes(s) ||
        keyword.matchType.toLowerCase().includes(s)
      );
    });
  }, [keywords, zohoFilters, searchTerm]);

  type SortField = 'keywordText' | 'matchType' | 'status' | 'qualityScore' | 'impressions' | 'clicks' | 'costMicros';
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

  const sortedKeywords = useMemo(() => {
    const copy = [...filteredKeywords];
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
  }, [filteredKeywords, sortDirection, sortField]);

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) return <i className="fas fa-sort ml-2 text-neutral-400"></i>;
    return (
      <i className={`fas ${sortDirection === 'asc' ? 'fa-sort-up' : 'fa-sort-down'} ml-2 text-neutral-600`}></i>
    );
  };

  return (
    <div className="flex w-full min-h-0 overflow-x-hidden">
      {/* Filter Sidebar */}
      {showZohoFilters && profile && (
        <div
          className={`${!isFilterHovered ? 'w-20' : 'w-80'} flex-shrink-0 overflow-hidden border-r border-neutral-200 shadow-lg rounded-lg mr-5 transition-all duration-300 relative`}
          onMouseEnter={() => setIsFilterHovered(true)}
          onMouseLeave={() => setIsFilterHovered(false)}
        >
          <ZohoStyleFilterPanel
            entityType="google_ads_keywords"
            userRole={profile.role}
            userId={profile.id}
            onApplyFilters={handleApplyZohoFilters}
            onClearFilters={handleClearZohoFilters}
            activeFilterCount={activeZohoFiltersCount}
            isCollapsed={!isFilterHovered}
            onClose={() => setShowZohoFilters(false)}
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0">
        <div className="mx-auto w-full max-w-7xl">
          <div className="flex items-start justify-between mb-8">
            <div className="flex items-start">
              <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                <i className="fas fa-key text-white text-xl"></i>
              </div>
              <div className="flex-1">
                <h1 className="text-4xl font-bold text-neutral-800 mb-2">Keywords</h1>
                <p className="text-neutral-600 text-lg">Manage your Google Ads keywords</p>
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
                  placeholder="Search keywords..."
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

          <div className="bg-background-secondary rounded-lg shadow-lg border p-6">

            {loading ? (
              <div className="flex items-center justify-center py-12">
                <i className="fas fa-spinner fa-spin text-2xl text-primary"></i>
              </div>
            ) : filteredKeywords.length === 0 ? (
              <GoogleAdsEmptyState
                icon="fas fa-key"
                title={keywords.length === 0 ? "No Keywords Found" : "No Matching Keywords"}
                description={keywords.length === 0 ? "Sync your data to see keywords." : "Try adjusting your filters."}
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full">
                  <thead>
                    <tr className="border-b border-neutral-200">
                      <th className="px-6 py-3 text-left text-xs font-medium text-neutral-600 uppercase">
                        <button type="button" className="inline-flex items-center" onClick={() => handleSort('keywordText')}>
                          Keyword {renderSortIcon('keywordText')}
                        </button>
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-neutral-600 uppercase">
                        <button type="button" className="inline-flex items-center" onClick={() => handleSort('matchType')}>
                          Match Type {renderSortIcon('matchType')}
                        </button>
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-neutral-600 uppercase">
                        <button type="button" className="inline-flex items-center" onClick={() => handleSort('status')}>
                          Status {renderSortIcon('status')}
                        </button>
                      </th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase">
                        <button type="button" className="inline-flex items-center" onClick={() => handleSort('qualityScore')}>
                          Quality Score {renderSortIcon('qualityScore')}
                        </button>
                      </th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase">
                        <button type="button" className="inline-flex items-center" onClick={() => handleSort('impressions')}>
                          Impressions {renderSortIcon('impressions')}
                        </button>
                      </th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase">
                        <button type="button" className="inline-flex items-center" onClick={() => handleSort('clicks')}>
                          Clicks {renderSortIcon('clicks')}
                        </button>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedKeywords.map((keyword) => (
                      <tr
                        key={keyword.criterionId}
                        className="hover:bg-neutral-50 cursor-pointer"
                        onClick={() => navigate(`/google-ads/keywords/${keyword.criterionId}`)}
                      >
                        <td className="px-6 py-4 text-sm font-medium text-neutral-900">{keyword.keywordText}</td>
                        <td className="px-6 py-4 text-sm">{keyword.matchType}</td>
                        <td className="px-6 py-4"><GoogleAdsStatusBadge status={keyword.status} /></td>
                        <td className="px-6 py-4 text-sm text-right">{keyword.qualityScore || 'N/A'}</td>
                        <td className="px-6 py-4 text-sm text-right">{(keyword.impressions || 0).toLocaleString()}</td>
                        <td className="px-6 py-4 text-sm text-right">{(keyword.clicks || 0).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

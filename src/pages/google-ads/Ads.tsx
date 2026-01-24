import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProfile } from '../../hooks/useProfile';
import { useGoogleAdsAccount, useGoogleAdsAds } from '../../hooks/useGoogleAdsData';
import GoogleAdsStatusBadge from '../../components/google-ads/GoogleAdsStatusBadge';
import GoogleAdsEmptyState from '../../components/google-ads/GoogleAdsEmptyState';
import ZohoStyleFilterPanel from '../../components/filters/FilterSlidebar';
import type { ZohoFilterData } from '../../components/filters/FilterSlidebar';
import { countActiveZohoFilters, matchesZohoFilters } from '../../utils/zohoFilters';

export default function GoogleAdsAds() {
  const navigate = useNavigate();
  const { data: profile } = useProfile();
  const { account } = useGoogleAdsAccount(profile?.id || '');
  const { ads, loading } = useGoogleAdsAds(account?.id || '');

  const [showZohoFilters, setShowZohoFilters] = useState(false);
  const [zohoFilters, setZohoFilters] = useState<ZohoFilterData>({ fieldFilters: [] });
  const [activeZohoFiltersCount, setActiveZohoFiltersCount] = useState(0);

  const handleApplyZohoFilters = (filters: ZohoFilterData) => {
    setZohoFilters(filters);
    setActiveZohoFiltersCount(countActiveZohoFilters(filters));
    setShowZohoFilters(false);
  };

  const handleClearZohoFilters = () => {
    setZohoFilters({ fieldFilters: [] });
    setActiveZohoFiltersCount(0);
  };

  const filteredAds = ads.filter((ad) => matchesZohoFilters(ad, zohoFilters));

  return (
    <div className="mx-auto w-full max-w-7xl">
      <div className="flex items-start mb-8">
        <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
          <i className="fas fa-ad text-white text-xl"></i>
        </div>
        <div className="flex-1">
          <h1 className="text-4xl font-bold text-neutral-800 mb-2">Ads</h1>
          <p className="text-neutral-600 text-lg">View your Google Ads</p>
        </div>
      </div>

      <div className="bg-background-secondary rounded-lg shadow-lg border p-6">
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
            entityType="google_ads_ads"
            userRole={profile.role}
            userId={profile.id}
            onApplyFilters={handleApplyZohoFilters}
            onClearFilters={handleClearZohoFilters}
            activeFilterCount={activeZohoFiltersCount}
            onClose={() => setShowZohoFilters(false)}
          />
        )}

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <i className="fas fa-spinner fa-spin text-2xl text-primary"></i>
          </div>
        ) : filteredAds.length === 0 ? (
          <GoogleAdsEmptyState
            icon="fas fa-ad"
            title={ads.length === 0 ? "No Ads Found" : "No Matching Ads"}
            description={ads.length === 0 ? "Sync your data to see ads." : "Try adjusting your filters."}
          />
        ) : (
          <div className="space-y-4">
            {filteredAds.map((ad) => (
              <div
                key={ad.adId}
                className="border rounded-lg p-4 hover:bg-neutral-50 cursor-pointer"
                onClick={() => navigate(`/google-ads/ads/${ad.adId}`)}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium">{ad.adType}</span>
                  <GoogleAdsStatusBadge status={ad.status} />
                </div>
                <div className="text-sm text-neutral-900">
                  {ad.headlines?.slice(0, 3).map((h, i) => (
                    <div key={i} className="font-semibold">{h.text}</div>
                  ))}
                  {ad.descriptions?.slice(0, 2).map((d, i) => (
                    <div key={i} className="text-neutral-600">{d.text}</div>
                  ))}
                </div>
                <div className="mt-3 flex gap-4 text-xs text-neutral-600">
                  <span>Impressions: {ad.impressions.toLocaleString()}</span>
                  <span>Clicks: {ad.clicks.toLocaleString()}</span>
                  <span>Conversions: {ad.conversions.toFixed(2)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

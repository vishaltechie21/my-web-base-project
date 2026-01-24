import { useProfile } from '../../hooks/useProfile';
import { useGoogleAdsAccount, useGoogleAdsAds } from '../../hooks/useGoogleAdsData';
import GoogleAdsStatusBadge from '../../components/google-ads/GoogleAdsStatusBadge';
import GoogleAdsEmptyState from '../../components/google-ads/GoogleAdsEmptyState';

export default function GoogleAdsAds() {
  const { data: profile } = useProfile();
  const { account } = useGoogleAdsAccount(profile?.id || '');
  const { ads, loading } = useGoogleAdsAds(account?.id || '');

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
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <i className="fas fa-spinner fa-spin text-2xl text-primary"></i>
          </div>
        ) : ads.length === 0 ? (
          <GoogleAdsEmptyState
            icon="fas fa-ad"
            title="No Ads Found"
            description="Sync your data to see ads."
          />
        ) : (
          <div className="space-y-4">
            {ads.map((ad) => (
              <div key={ad.adId} className="border rounded-lg p-4 hover:bg-gray-50">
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

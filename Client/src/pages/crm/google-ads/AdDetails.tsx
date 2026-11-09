import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useProfile } from '../../../hooks/useProfile';
import { useGoogleAdsAccount } from '../../../hooks/useGoogleAdsData';
import type { GoogleAdsAd } from '../../../types/google-ads';
import { GoogleAdsManagementService } from '../../../services/GoogleAdsManagementService';
import GoogleAdsMetricCard from '../../../components/google-ads/GoogleAdsMetricCard';
import GoogleAdsStatusBadge from '../../../components/google-ads/GoogleAdsStatusBadge';

export default function GoogleAdsAdDetails() {
  const navigate = useNavigate();
  const { adId } = useParams<{ adId: string }>();

  const { data: profile } = useProfile();
  const { account } = useGoogleAdsAccount(profile?.id || '');

  const [ad, setAd] = useState<GoogleAdsAd | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const run = async () => {
      if (!account?.id || !adId) return;

      try {
        setLoading(true);
        setError(null);
        const data = await GoogleAdsManagementService.getAdById(account.id, adId);
        setAd(data);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load ad');
      } finally {
        setLoading(false);
      }
    };

    void run();
  }, [account?.id, adId]);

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
            <i className="fas fa-ad text-white text-xl"></i>
          </div>
          <h1 className="text-4xl font-bold text-neutral-800">Ad Details</h1>
        </div>
        <div className="ml-14 pl-2">
          <p className="text-neutral-600 text-lg">{ad?.adType ?? '—'}</p>
        </div>
      </div>

      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <i className="fas fa-spinner fa-spin text-2xl text-primary"></i>
          </div>
        ) : error ? (
          <div className="text-sm text-error">{error}</div>
        ) : !ad ? (
          <div className="text-sm text-neutral-600">Ad not found.</div>
        ) : (
          <div className="space-y-8">
            <div className="flex flex-wrap items-center gap-3">
              <GoogleAdsStatusBadge status={ad.status} />
              <div className="text-sm text-neutral-600">
                ID: <span className="font-medium text-neutral-900">{ad.adId}</span>
              </div>
              <div className="text-sm text-neutral-600">
                Campaign ID: <span className="font-medium text-neutral-900">{ad.campaignId}</span>
              </div>
              <div className="text-sm text-neutral-600">
                Ad group ID: <span className="font-medium text-neutral-900">{ad.adGroupId}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
              <GoogleAdsMetricCard title="Impressions" value={(ad.impressions || 0).toLocaleString()} icon="fas fa-eye" />
              <GoogleAdsMetricCard title="Clicks" value={(ad.clicks || 0).toLocaleString()} icon="fas fa-mouse-pointer" />
              <GoogleAdsMetricCard
                title="Cost"
                value={GoogleAdsManagementService.formatCurrency(ad.costMicros || 0, account?.currencyCode)}
                icon="fas fa-dollar-sign"
              />
              <GoogleAdsMetricCard title="Conversions" value={(ad.conversions || 0).toFixed(2)} icon="fas fa-trophy" />
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="bg-background-secondary p-6 rounded-lg border">
                <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-6">
                  <i className="fas fa-heading w-5 h-5 mr-2 text-neutral-600"></i>
                  Headlines
                </h2>
                {ad.headlines && ad.headlines.length > 0 ? (
                  <div className="space-y-2">
                    {ad.headlines.map((h, idx) => (
                      <div key={idx} className="text-sm text-neutral-900">
                        {h.text}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-sm text-neutral-600">No headlines available.</div>
                )}
              </div>

              <div className="bg-background-secondary p-6 rounded-lg border">
                <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-6">
                  <i className="fas fa-align-left w-5 h-5 mr-2 text-neutral-600"></i>
                  Descriptions
                </h2>
                {ad.descriptions && ad.descriptions.length > 0 ? (
                  <div className="space-y-2">
                    {ad.descriptions.map((d, idx) => (
                      <div key={idx} className="text-sm text-neutral-700">
                        {d.text}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-sm text-neutral-600">No descriptions available.</div>
                )}
              </div>
            </div>

            <div className="bg-background-secondary p-6 rounded-lg border">
              <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-6">
                <i className="fas fa-link w-5 h-5 mr-2 text-neutral-600"></i>
                Final URLs
              </h2>
              {ad.finalUrls && ad.finalUrls.length > 0 ? (
                <ul className="space-y-2 text-sm">
                  {ad.finalUrls.map((url) => (
                    <li key={url} className="text-primary break-all">
                      {url}
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="text-sm text-neutral-600">No final URLs available.</div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}


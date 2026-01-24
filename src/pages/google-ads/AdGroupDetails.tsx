import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useProfile } from '../../hooks/useProfile';
import { useGoogleAdsAccount } from '../../hooks/useGoogleAdsData';
import type { GoogleAdsAdGroup } from '../../types/google-ads';
import { GoogleAdsManagementService } from '../../services/GoogleAdsManagementService';
import GoogleAdsMetricCard from '../../components/google-ads/GoogleAdsMetricCard';
import GoogleAdsStatusBadge from '../../components/google-ads/GoogleAdsStatusBadge';

export default function GoogleAdsAdGroupDetails() {
  const navigate = useNavigate();
  const { adGroupId } = useParams<{ adGroupId: string }>();

  const { data: profile } = useProfile();
  const { account } = useGoogleAdsAccount(profile?.id || '');

  const [adGroup, setAdGroup] = useState<GoogleAdsAdGroup | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const run = async () => {
      if (!account?.id || !adGroupId) return;

      try {
        setLoading(true);
        setError(null);
        const data = await GoogleAdsManagementService.getAdGroupById(account.id, adGroupId);
        setAdGroup(data);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load ad group');
      } finally {
        setLoading(false);
      }
    };

    void run();
  }, [account?.id, adGroupId]);

  return (
    <div className="mx-auto w-full max-w-7xl">
      <div className="mb-6">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center text-sm text-neutral-600 hover:text-neutral-900"
        >
          <i className="fas fa-arrow-left mr-2"></i>
          Back
        </button>
      </div>

      <div className="flex items-start mb-8">
        <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
          <i className="fas fa-layer-group text-white text-xl"></i>
        </div>
        <div className="flex-1">
          <h1 className="text-4xl font-bold text-neutral-800 mb-2">Ad Group Details</h1>
          <p className="text-neutral-600 text-lg">{adGroup?.adGroupName ?? '—'}</p>
        </div>
      </div>

      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <i className="fas fa-spinner fa-spin text-2xl text-primary"></i>
          </div>
        ) : error ? (
          <div className="text-sm text-error">{error}</div>
        ) : !adGroup ? (
          <div className="text-sm text-neutral-600">Ad group not found.</div>
        ) : (
          <div className="space-y-8">
            <div className="flex flex-wrap items-center gap-3">
              <GoogleAdsStatusBadge status={adGroup.status} />
              <div className="text-sm text-neutral-600">
                ID: <span className="font-medium text-neutral-900">{adGroup.adGroupId}</span>
              </div>
              <div className="text-sm text-neutral-600">
                Campaign ID: <span className="font-medium text-neutral-900">{adGroup.campaignId}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
              <GoogleAdsMetricCard title="Impressions" value={(adGroup.impressions || 0).toLocaleString()} icon="fas fa-eye" />
              <GoogleAdsMetricCard title="Clicks" value={(adGroup.clicks || 0).toLocaleString()} icon="fas fa-mouse-pointer" />
              <GoogleAdsMetricCard
                title="Cost"
                value={GoogleAdsManagementService.formatCurrency(adGroup.costMicros || 0, account?.currencyCode)}
                icon="fas fa-dollar-sign"
              />
              <GoogleAdsMetricCard title="Conversions" value={(adGroup.conversions || 0).toFixed(2)} icon="fas fa-trophy" />
            </div>

            <div className="bg-background-secondary p-6 rounded-lg border">
              <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-6">
                <i className="fas fa-cog w-5 h-5 mr-2 text-neutral-600"></i>
                Settings
              </h2>
              <div className="space-y-3 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-neutral-600">Type</span>
                  <span className="font-medium text-neutral-900">{adGroup.type || '—'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-neutral-600">CPC bid</span>
                  <span className="font-medium text-neutral-900">
                    {GoogleAdsManagementService.formatCurrency(adGroup.cpcBidMicros || 0, account?.currencyCode)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}


import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useProfile } from '@shared/hooks/useProfile';
import { useGoogleAdsAccount } from '@crm/google-ads/hooks/useGoogleAdsData';
import type { GoogleAdsAdGroup } from '@crm/google-ads/types';
import { GoogleAdsManagementService } from '@crm/google-ads/api/GoogleAdsManagementService';
import GoogleAdsMetricCard from '@crm/google-ads/components/GoogleAdsMetricCard';
import GoogleAdsStatusBadge from '@crm/google-ads/components/GoogleAdsStatusBadge';
import { PageHeader } from '@shared/components/ui';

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
      <PageHeader
        title="Ad Group Details"
        subtitle={adGroup?.adGroupName ?? '—'}
        icon="fas fa-layer-group"
        onBack={() => navigate(-1)}
      />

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
                title="CTR" 
                value={GoogleAdsManagementService.formatPercentage((adGroup.impressions || 0) > 0 ? (adGroup.clicks || 0) / (adGroup.impressions || 0) : 0)} 
                icon="fas fa-percentage" 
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
                  <span className="text-neutral-600">Ad Group ID</span>
                  <span className="font-medium text-neutral-900">{adGroup.adGroupId}</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}


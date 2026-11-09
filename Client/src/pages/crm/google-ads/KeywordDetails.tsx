import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useProfile } from '../../../hooks/useProfile';
import { useGoogleAdsAccount } from '../../../hooks/useGoogleAdsData';
import type { GoogleAdsKeyword } from '../../../types/google-ads';
import { GoogleAdsManagementService } from '../../../services/GoogleAdsManagementService';
import GoogleAdsMetricCard from '../../../components/google-ads/GoogleAdsMetricCard';
import GoogleAdsStatusBadge from '../../../components/google-ads/GoogleAdsStatusBadge';

export default function GoogleAdsKeywordDetails() {
  const navigate = useNavigate();
  const { criterionId } = useParams<{ criterionId: string }>();

  const { data: profile } = useProfile();
  const { account } = useGoogleAdsAccount(profile?.id || '');

  const [keyword, setKeyword] = useState<GoogleAdsKeyword | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const run = async () => {
      if (!account?.id || !criterionId) return;

      try {
        setLoading(true);
        setError(null);
        const data = await GoogleAdsManagementService.getKeywordById(account.id, criterionId);
        setKeyword(data);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load keyword');
      } finally {
        setLoading(false);
      }
    };

    void run();
  }, [account?.id, criterionId]);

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
            <i className="fas fa-key text-white text-xl"></i>
          </div>
          <h1 className="text-4xl font-bold text-neutral-800">Keyword Details</h1>
        </div>
        <div className="ml-14 pl-2">
          <p className="text-neutral-600 text-lg">{keyword?.keywordText ?? '—'}</p>
        </div>
      </div>

      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <i className="fas fa-spinner fa-spin text-2xl text-primary"></i>
          </div>
        ) : error ? (
          <div className="text-sm text-error">{error}</div>
        ) : !keyword ? (
          <div className="text-sm text-neutral-600">Keyword not found.</div>
        ) : (
          <div className="space-y-8">
            <div className="flex flex-wrap items-center gap-3">
              <GoogleAdsStatusBadge status={keyword.status} />
              <div className="text-sm text-neutral-600">
                Match type: <span className="font-medium text-neutral-900">{keyword.matchType}</span>
              </div>
              <div className="text-sm text-neutral-600">
                Quality score: <span className="font-medium text-neutral-900">{keyword.qualityScore ?? '—'}</span>
              </div>
              <div className="text-sm text-neutral-600">
                ID: <span className="font-medium text-neutral-900">{keyword.criterionId}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
              <GoogleAdsMetricCard title="Impressions" value={(keyword.impressions || 0).toLocaleString()} icon="fas fa-eye" />
              <GoogleAdsMetricCard title="Clicks" value={(keyword.clicks || 0).toLocaleString()} icon="fas fa-mouse-pointer" />
              <GoogleAdsMetricCard
                title="CTR"
                value={GoogleAdsManagementService.formatPercentage((keyword.impressions || 0) > 0 ? (keyword.clicks || 0) / (keyword.impressions || 0) : 0)}
                icon="fas fa-percentage"
              />
              <GoogleAdsMetricCard title="Conversions" value={(keyword.conversions || 0).toFixed(2)} icon="fas fa-trophy" />
            </div>

            <div className="bg-background-secondary p-6 rounded-lg border">
              <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-6">
                <i className="fas fa-link w-5 h-5 mr-2 text-neutral-600"></i>
                Relationships
              </h2>
              <div className="space-y-3 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-neutral-600">Campaign ID</span>
                  <span className="font-medium text-neutral-900">{keyword.campaignId}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-neutral-600">Ad group ID</span>
                  <span className="font-medium text-neutral-900">{keyword.adGroupId}</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}


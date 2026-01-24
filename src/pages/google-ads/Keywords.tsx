import { useProfile } from '../../hooks/useProfile';
import { useGoogleAdsAccount, useGoogleAdsKeywords } from '../../hooks/useGoogleAdsData';
import { GoogleAdsManagementService } from '../../services/GoogleAdsManagementService';
import GoogleAdsStatusBadge from '../../components/google-ads/GoogleAdsStatusBadge';
import GoogleAdsEmptyState from '../../components/google-ads/GoogleAdsEmptyState';

export default function GoogleAdsKeywords() {
  const { data: profile } = useProfile();
  const { account } = useGoogleAdsAccount(profile?.id || '');
  const { keywords, loading } = useGoogleAdsKeywords(account?.id || '');

  return (
    <div className="mx-auto w-full max-w-7xl">
      <div className="flex items-start mb-8">
        <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
          <i className="fas fa-key text-white text-xl"></i>
        </div>
        <div className="flex-1">
          <h1 className="text-4xl font-bold text-neutral-800 mb-2">Keywords</h1>
          <p className="text-neutral-600 text-lg">Manage your Google Ads keywords</p>
        </div>
      </div>

      <div className="bg-background-secondary rounded-lg shadow-lg border p-6">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <i className="fas fa-spinner fa-spin text-2xl text-primary"></i>
          </div>
        ) : keywords.length === 0 ? (
          <GoogleAdsEmptyState
            icon="fas fa-key"
            title="No Keywords Found"
            description="Sync your data to see keywords."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="px-6 py-3 text-left text-xs font-medium text-neutral-600 uppercase">Keyword</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-neutral-600 uppercase">Match Type</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-neutral-600 uppercase">Status</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase">Quality Score</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase">Impressions</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase">Clicks</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase">Cost</th>
                </tr>
              </thead>
              <tbody>
                {keywords.map((keyword) => (
                  <tr key={keyword.criterionId} className="hover:bg-gray-50">
                    <td className="px-6 py-4 text-sm font-medium text-neutral-900">{keyword.keywordText}</td>
                    <td className="px-6 py-4 text-sm">{keyword.matchType}</td>
                    <td className="px-6 py-4"><GoogleAdsStatusBadge status={keyword.status} /></td>
                    <td className="px-6 py-4 text-sm text-right">{keyword.qualityScore || 'N/A'}</td>
                    <td className="px-6 py-4 text-sm text-right">{(keyword.impressions || 0).toLocaleString()}</td>
                    <td className="px-6 py-4 text-sm text-right">{(keyword.clicks || 0).toLocaleString()}</td>
                    <td className="px-6 py-4 text-sm text-right">{GoogleAdsManagementService.formatCurrency(keyword.costMicros || 0, account?.currencyCode)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

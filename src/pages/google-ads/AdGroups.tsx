import { useProfile } from '../../hooks/useProfile';
import { useGoogleAdsAccount, useGoogleAdsAdGroups } from '../../hooks/useGoogleAdsData';
import { GoogleAdsManagementService } from '../../services/GoogleAdsManagementService';
import GoogleAdsStatusBadge from '../../components/google-ads/GoogleAdsStatusBadge';
import GoogleAdsEmptyState from '../../components/google-ads/GoogleAdsEmptyState';

export default function GoogleAdsAdGroups() {
  const { data: profile } = useProfile();
  const { account } = useGoogleAdsAccount(profile?.id || '');
  const { adGroups, loading } = useGoogleAdsAdGroups(account?.id || '');

  return (
    <div className="mx-auto w-full max-w-7xl">
      <div className="flex items-start mb-8">
        <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
          <i className="fas fa-layer-group text-white text-xl"></i>
        </div>
        <div className="flex-1">
          <h1 className="text-4xl font-bold text-neutral-800 mb-2">Ad Groups</h1>
          <p className="text-neutral-600 text-lg">Manage your Google Ads ad groups</p>
        </div>
      </div>

      <div className="bg-background-secondary rounded-lg shadow-lg border p-6">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <i className="fas fa-spinner fa-spin text-2xl text-primary"></i>
          </div>
        ) : adGroups.length === 0 ? (
          <GoogleAdsEmptyState
            icon="fas fa-layer-group"
            title="No Ad Groups Found"
            description="Sync your data to see ad groups."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="px-6 py-3 text-left text-xs font-medium text-neutral-600 uppercase">Ad Group</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-neutral-600 uppercase">Status</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase">CPC Bid</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase">Impressions</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase">Clicks</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-neutral-600 uppercase">Cost</th>
                </tr>
              </thead>
              <tbody>
                {adGroups.map((adGroup) => (
                  <tr key={adGroup.adGroupId} className="hover:bg-gray-50">
                    <td className="px-6 py-4 text-sm font-medium text-neutral-900">{adGroup.adGroupName}</td>
                    <td className="px-6 py-4"><GoogleAdsStatusBadge status={adGroup.status} /></td>
                    <td className="px-6 py-4 text-sm text-right">{GoogleAdsManagementService.formatCurrency(adGroup.cpcBidMicros || 0, account?.currencyCode)}</td>
                    <td className="px-6 py-4 text-sm text-right">{(adGroup.impressions || 0).toLocaleString()}</td>
                    <td className="px-6 py-4 text-sm text-right">{(adGroup.clicks || 0).toLocaleString()}</td>
                    <td className="px-6 py-4 text-sm text-right">{GoogleAdsManagementService.formatCurrency(adGroup.costMicros || 0, account?.currencyCode)}</td>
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

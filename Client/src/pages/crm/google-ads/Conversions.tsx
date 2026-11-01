import { useNavigate } from 'react-router-dom';
import { useProfile } from '../../../hooks/useProfile';
import { useGoogleAdsAccount, useGoogleAdsConversions, useGoogleAdsSync } from '../../../hooks/useGoogleAdsData';
import GoogleAdsStatusBadge from '../../../components/google-ads/GoogleAdsStatusBadge';
import GoogleAdsEmptyState from '../../../components/google-ads/GoogleAdsEmptyState';
import GoogleAdsSyncIndicator from '../../../components/google-ads/GoogleAdsSyncIndicator';

export default function GoogleAdsConversions() {
  const navigate = useNavigate();
  const { data: profile } = useProfile();
  const { account } = useGoogleAdsAccount(profile?.id || '');
  const { conversions, loading, refresh } = useGoogleAdsConversions(account?.id || '');
  const { syncing, syncAll } = useGoogleAdsSync(account?.id || '');

  const handleSync = async () => {
    if (account?.id) {
      await syncAll();
      await refresh();
    }
  };

  return (
    <div className="mx-auto w-full max-w-7xl">
      <div className="flex flex-col mb-8">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center">
            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
              <i className="fas fa-trophy text-white text-xl"></i>
            </div>
            <h1 className="text-4xl font-bold text-neutral-800">Conversions</h1>
          </div>
          <GoogleAdsSyncIndicator
            lastSyncedAt={null}
            onSync={handleSync}
            syncing={syncing}
          />
        </div>
        <p className="text-neutral-600 text-lg">Track your conversion actions</p>
      </div>

      <div className="bg-background-secondary rounded-lg shadow-lg border p-6">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <i className="fas fa-spinner fa-spin text-2xl text-primary"></i>
          </div>
        ) : conversions.length === 0 ? (
          <GoogleAdsEmptyState
            icon="fas fa-trophy"
            title="No Conversions Found"
            description="Sync your data to see conversion actions."
            actionLabel="Sync Now"
            onAction={handleSync}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead>
                <tr className="border-b">
                  <th className="px-6 py-3 text-left text-xs font-medium text-neutral-600 uppercase">Name</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-neutral-600 uppercase">Type</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-neutral-600 uppercase">Category</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-neutral-600 uppercase">Status</th>
                </tr>
              </thead>
              <tbody>
                {conversions.map((conv) => (
                  <tr
                    key={conv.conversionActionId}
                    className="hover:bg-neutral-50 cursor-pointer"
                    onClick={() => navigate(`/google-ads/conversions/${conv.conversionActionId}`)}
                  >
                    <td className="px-6 py-4 text-sm font-medium text-neutral-900">{conv.conversionActionName}</td>
                    <td className="px-6 py-4 text-sm">{conv.conversionType}</td>
                    <td className="px-6 py-4 text-sm">{conv.category}</td>
                    <td className="px-6 py-4"><GoogleAdsStatusBadge status={conv.status} /></td>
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

import { useProfile } from '../../hooks/useProfile';
import { useGoogleAdsAccount, useGoogleAdsConversions } from '../../hooks/useGoogleAdsData';
import GoogleAdsStatusBadge from '../../components/google-ads/GoogleAdsStatusBadge';
import GoogleAdsEmptyState from '../../components/google-ads/GoogleAdsEmptyState';

export default function GoogleAdsConversions() {
  const { data: profile } = useProfile();
  const { account } = useGoogleAdsAccount(profile?.id || '');
  const { conversions, loading } = useGoogleAdsConversions(account?.id || '');

  return (
    <div className="mx-auto w-full max-w-7xl">
      <div className="flex items-start mb-8">
        <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
          <i className="fas fa-trophy text-white text-xl"></i>
        </div>
        <div className="flex-1">
          <h1 className="text-4xl font-bold text-neutral-800 mb-2">Conversions</h1>
          <p className="text-neutral-600 text-lg">Track your conversion actions</p>
        </div>
      </div>

      <div className="bg-background-secondary rounded-lg shadow-lg border p-6">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <i className="fas fa-spinner fa-spin text-2xl text-primary"></i>
          </div>
        ) : conversions.length === 0 ? (
          <GoogleAdsEmptyState icon="fas fa-trophy" title="No Conversions Found" description="Sync your data to see conversion actions." />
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
                  <tr key={conv.conversionActionId} className="hover:bg-neutral-50">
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

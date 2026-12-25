import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useProfile } from '@shared/hooks/useProfile';
import { useGoogleAdsAccount } from '@crm/google-ads/hooks/useGoogleAdsData';
import type { GoogleAdsConversionAction } from '@crm/google-ads/types';
import { GoogleAdsManagementService } from '@crm/google-ads/api/GoogleAdsManagementService';
import GoogleAdsStatusBadge from '@crm/google-ads/components/GoogleAdsStatusBadge';
import { PageHeader } from '@shared/components/ui';

export default function GoogleAdsConversionDetails() {
    const navigate = useNavigate();
    const { conversionId } = useParams<{ conversionId: string }>();

    const { data: profile } = useProfile();
    const { account } = useGoogleAdsAccount(profile?.id || '');

    const [conversion, setConversion] = useState<GoogleAdsConversionAction | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const run = async () => {
            if (!account?.id || !conversionId) return;

            try {
                setLoading(true);
                setError(null);
                // We need to fetch all conversions and find the one that matches, 
                // or add a getConversionById method to the service if it exists.
                // Assuming fetchConversions returns a list we can filter.
                const conversions = await GoogleAdsManagementService.getConversions(account.id);
                const found = conversions.find(c => String(c.conversionActionId) === conversionId);

                if (found) {
                    setConversion(found);
                } else {
                    setError('Conversion action not found');
                }
            } catch (e) {
                setError(e instanceof Error ? e.message : 'Failed to load conversion action');
            } finally {
                setLoading(false);
            }
        };

        void run();
    }, [account?.id, conversionId]);

    return (
        <div className="mx-auto w-full max-w-7xl">
            <PageHeader
              title="Conversion Details"
              subtitle={conversion?.conversionActionName ?? '—'}
              icon="fas fa-trophy"
              onBack={() => navigate(-1)}
            />

            <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
                {loading ? (
                    <div className="flex items-center justify-center py-12">
                        <i className="fas fa-spinner fa-spin text-2xl text-primary"></i>
                    </div>
                ) : error ? (
                    <div className="text-sm text-error">{error}</div>
                ) : !conversion ? (
                    <div className="text-sm text-neutral-600">Conversion action not found.</div>
                ) : (
                    <div className="space-y-8">
                        <div className="flex flex-wrap items-center gap-3">
                            <GoogleAdsStatusBadge status={conversion.status} />
                            <div className="text-sm text-neutral-600">
                                ID: <span className="font-medium text-neutral-900">{conversion.conversionActionId}</span>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                            <div className="bg-background-secondary p-6 rounded-lg border">
                                <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-6">
                                    <i className="fas fa-info-circle w-5 h-5 mr-2 text-neutral-600"></i>
                                    General Info
                                </h2>
                                <div className="space-y-4 text-sm">
                                    <div className="flex items-center justify-between">
                                        <span className="text-neutral-600">Name</span>
                                        <span className="font-medium text-neutral-900">{conversion.conversionActionName}</span>
                                    </div>
                                    <div className="flex items-center justify-between">
                                        <span className="text-neutral-600">Type</span>
                                        <span className="font-medium text-neutral-900">{conversion.conversionType}</span>
                                    </div>
                                    <div className="flex items-center justify-between">
                                        <span className="text-neutral-600">Category</span>
                                        <span className="font-medium text-neutral-900">{conversion.category}</span>
                                    </div>
                                </div>
                            </div>

                            <div className="bg-background-secondary p-6 rounded-lg border">
                                <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-6">
                                    <i className="fas fa-cog w-5 h-5 mr-2 text-neutral-600"></i>
                                    Configuration
                                </h2>
                                <div className="space-y-4 text-sm">
                                    <div className="flex items-center justify-between">
                                        <span className="text-neutral-600">Default Value</span>
                                        <span className="font-medium text-neutral-900">{conversion.defaultValue ? conversion.defaultValue : '—'}</span>
                                    </div>
                                    <div className="flex items-center justify-between">
                                        <span className="text-neutral-600">Default Currency Code</span>
                                        <span className="font-medium text-neutral-900">{conversion.defaultCurrencyCode || '—'}</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

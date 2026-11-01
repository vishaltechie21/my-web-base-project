import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useProfile } from '../../../hooks/useProfile';
import { useGoogleAdsAccount } from '../../../hooks/useGoogleAdsData';
import type { GoogleAdsConversionAction } from '../../../types/google-ads';
import { GoogleAdsManagementService } from '../../../services/GoogleAdsManagementService';
import GoogleAdsStatusBadge from '../../../components/google-ads/GoogleAdsStatusBadge';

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
            <div className="flex flex-col mb-8">
                <div className="flex items-center mb-2">
                    <button
                        onClick={() => navigate(-1)}
                        className="mr-4 p-2 rounded-lg text-neutral-600 hover:text-neutral-800 hover:bg-neutral-100 transition-colors cursor-pointer"
                    >
                        <i className="fas fa-arrow-left text-xl"></i>
                    </button>
                    <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                        <i className="fas fa-trophy text-white text-xl"></i>
                    </div>
                    <h1 className="text-4xl font-bold text-neutral-800">Conversion Details</h1>
                </div>
                <div className="ml-14 pl-2">
                    <p className="text-neutral-600 text-lg">{conversion?.conversionActionName ?? '—'}</p>
                </div>
            </div>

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

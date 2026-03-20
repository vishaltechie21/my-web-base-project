import { useState, useEffect, useCallback } from 'react';
import Swal from 'sweetalert2';
import { useProfile } from '../../hooks/useProfile';
import { useGoogleAdsAccount } from '../../hooks/useGoogleAdsData';
import { GoogleAdsManagementService } from '../../services/GoogleAdsManagementService';
import GoogleAdsEmptyState from '../../components/google-ads/GoogleAdsEmptyState';

interface NegativeKeywordSuggestion {
    type: 'WASTED_SPEND' | 'LOW_CTR';
    searchTerm: string;
    campaignId: string;
    campaignName: string;
    adGroupId: string;
    adGroupName: string;
    metrics: {
        cost: number;
        conversions: number;
        impressions: number;
        ctr: number;
    };
    reason: string;
    recommendation: string;
}

interface MetricSet {
    cost: number;
    conversions: number;
    impressions: number;
    ctr: number;
    clicks: number;
}

interface AudienceInsight {
    segment: string;
    metrics: MetricSet;
}

interface LocationInsight {
    geoTarget: string;
    locationType: string;
    metrics: MetricSet;
    roiScore: number;
    roiLabel: 'High' | 'Medium' | 'Low';
    insight: string;
}

interface AccountAlert {
    type: string;
    severity: 'HIGH' | 'MEDIUM' | 'LOW';
    title: string;
    message: string;
    metadata: Record<string, unknown>;
}

export default function GoogleAdsOptimization() {
    const { data: profile } = useProfile();
    const { account, loading: accountLoading } = useGoogleAdsAccount(profile?.id || '');

    const [activeTab, setActiveTab] = useState<'negative' | 'audience' | 'location' | 'alerts'>('negative');

    // Data States
    const [suggestions, setSuggestions] = useState<NegativeKeywordSuggestion[]>([]);
    const [audienceData, setAudienceData] = useState<{ gender: AudienceInsight[], age: AudienceInsight[] } | null>(null);
    const [locationData, setLocationData] = useState<LocationInsight[]>([]);
    const [alerts, setAlerts] = useState<AccountAlert[]>([]);

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const fetchDataForTab = useCallback(async () => {
        if (!account?.id) return;

        setLoading(true);
        setError(null);
        try {
            if (activeTab === 'negative') {
                const data = await GoogleAdsManagementService.getNegativeKeywordSuggestions(account.id);
                setSuggestions(data as unknown as NegativeKeywordSuggestion[]);
            } else if (activeTab === 'audience') {
                const data = await GoogleAdsManagementService.getAudienceInsights(account.id);
                setAudienceData(data as unknown as { gender: AudienceInsight[], age: AudienceInsight[] });
            } else if (activeTab === 'location') {
                const data = await GoogleAdsManagementService.getLocationInsights(account.id);
                setLocationData(data as unknown as LocationInsight[]);
            } else if (activeTab === 'alerts') {
                const data = await GoogleAdsManagementService.getAccountAlerts(account.id);
                setAlerts(data as unknown as AccountAlert[]);
            }
        } catch (err) {
            console.error('Error fetching optimization data:', err);
            setError('Failed to load optimization data.');
        } finally {
            setLoading(false);
        }
    }, [account?.id, activeTab]);

    useEffect(() => {
        if (account?.id) {
            void fetchDataForTab();
        }
    }, [account?.id, activeTab, fetchDataForTab]);

    const handleApplyNegative = async (suggestion: NegativeKeywordSuggestion) => {
        const result = await Swal.fire({
            title: 'Add Negative Keyword',
            html: `
                <div class="text-left">
                    <p class="mb-2">Search Term: <strong>${suggestion.searchTerm}</strong></p>
                    <p class="mb-4">Recommendation from AI: ${suggestion.recommendation}</p>
                    
                    <label class="block text-sm font-medium text-neutral-700 mb-1">Match Type</label>
                    <select id="swal-match-type" class="w-full border rounded p-2 mb-4">
                        <option value="EXACT" selected>Exact Match (Recommended)</option>
                        <option value="PHRASE">Phrase Match</option>
                        <option value="BROAD">Broad Match (Caution)</option>
                    </select>

                    <label class="block text-sm font-medium text-neutral-700 mb-1">Apply Level</label>
                    <select id="swal-level" class="w-full border rounded p-2">
                        <option value="AD_GROUP" selected>Ad Group (${suggestion.adGroupName})</option>
                        <option value="CAMPAIGN">Campaign (${suggestion.campaignName})</option>
                    </select>
                </div>
            `,
            showCancelButton: true,
            confirmButtonText: 'Add to Negatives',
            confirmButtonColor: '#EF4444',
            preConfirm: () => {
                return {
                    matchType: (document.getElementById('swal-match-type') as HTMLSelectElement).value,
                    level: (document.getElementById('swal-level') as HTMLSelectElement).value
                };
            }
        });

        if (result.isConfirmed && account?.id && result.value) {
            try {
                Swal.fire({
                    title: 'Applying Changes...',
                    allowOutsideClick: false,
                    didOpen: () => Swal.showLoading()
                });

                await GoogleAdsManagementService.applyNegativeKeyword(account.id, {
                    campaignId: suggestion.campaignId,
                    adGroupId: suggestion.adGroupId,
                    keywordText: suggestion.searchTerm,
                    matchType: result.value.matchType as 'EXACT' | 'PHRASE' | 'BROAD',
                    level: result.value.level as 'CAMPAIGN' | 'AD_GROUP'
                });

                await Swal.fire({
                    icon: 'success',
                    title: 'Applied!',
                    text: `"${suggestion.searchTerm}" has been added as a negative keyword.`,
                    timer: 2000,
                    showConfirmButton: false
                });

                setSuggestions(prev => prev.filter(s => s.searchTerm !== suggestion.searchTerm));

            } catch (err) {
                console.error(err);
                void Swal.fire({
                    icon: 'error',
                    title: 'Failed',
                    text: 'Could not apply negative keyword. Please try again.'
                });
            }
        }
    };

    const handleDismiss = (suggestion: NegativeKeywordSuggestion) => {
        setSuggestions(prev => prev.filter(s => s.searchTerm !== suggestion.searchTerm));
    };

    const handleLocationClick = (loc: LocationInsight) => {
        void Swal.fire({
            title: `Location: ${loc.geoTarget}`,
            html: `
                <div class="text-left">
                    <p class="text-neutral-600 mb-4">${loc.insight}</p>
                    <div class="grid grid-cols-2 gap-4 mb-4">
                        <div class="p-3 bg-neutral-50 rounded border">
                            <div class="text-xs text-neutral-500">Cost</div>
                            <div class="font-bold">${GoogleAdsManagementService.formatCurrency(loc.metrics.cost, account?.currencyCode)}</div>
                        </div>
                        <div class="p-3 bg-neutral-50 rounded border">
                            <div class="text-xs text-neutral-500">Conversions</div>
                            <div class="font-bold">${loc.metrics.conversions}</div>
                        </div>
                        <div class="p-3 bg-neutral-50 rounded border">
                            <div class="text-xs text-neutral-500">CTR</div>
                            <div class="font-bold">${GoogleAdsManagementService.formatPercentage(loc.metrics.ctr)}</div>
                        </div>
                        <div class="p-3 bg-neutral-50 rounded border">
                            <div class="text-xs text-neutral-500">ROI Score</div>
                            <div class="font-bold ${loc.roiLabel === 'High' ? 'text-green-600' : 'text-neutral-600'}">${loc.roiScore.toFixed(0)} (${loc.roiLabel})</div>
                        </div>
                    </div>
                </div>
            `,
            icon: 'info',
            showCancelButton: true,
            confirmButtonText: 'Close',
            cancelButtonText: 'Exclude Location',
            cancelButtonColor: '#d33'
        }).then((result) => {
            if (result.dismiss === Swal.DismissReason.cancel) {
                // Placeholder for logic
                void Swal.fire('Action Queued', 'Location exclusion added to queue.', 'success');
            }
        });
    };

    if (accountLoading) {
        return (
            <div className="flex items-center justify-center h-64">
                <i className="fas fa-spinner fa-spin text-4xl text-primary"></i>
            </div>
        );
    }


    if (!account) {
        return <GoogleAdsEmptyState icon="fas fa-magic" title="No Google Ads Account" description="Connect an account to see optimization insights." />;
    }

    return (
        <div className="mx-auto w-full max-w-7xl">
            <div className="flex items-start mb-8">
                <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                    <i className="fas fa-magic text-white text-xl"></i>
                </div>
                <div className="flex-1">
                    <h1 className="text-4xl font-bold text-neutral-800 mb-2">Optimization</h1>
                    <p className="text-neutral-600 text-lg">AI-driven insights to improve campaign performance</p>
                </div>
                <button
                    onClick={fetchDataForTab}
                    disabled={loading}
                    className="px-4 py-2 bg-background-secondary border rounded-lg hover:bg-neutral-50 transition-colors flex items-center"
                >
                    <i className={`fas fa-sync-alt mr-2 ${loading ? 'fa-spin' : ''}`}></i>
                    Refresh
                </button>
            </div>

            {/* Tabs */}
            <div className="flex border-b border-neutral-200 mb-6 overflow-x-auto">
                <button
                    onClick={() => setActiveTab('negative')}
                    className={`px-6 py-3 font-medium text-sm transition-colors border-b-2 whitespace-nowrap ${activeTab === 'negative'
                        ? 'border-primary text-primary'
                        : 'border-transparent text-neutral-500 hover:text-neutral-700'
                        }`}
                >
                    Negative Keywords
                </button>
                <button
                    onClick={() => setActiveTab('audience')}
                    className={`px-6 py-3 font-medium text-sm transition-colors border-b-2 whitespace-nowrap ${activeTab === 'audience'
                        ? 'border-primary text-primary'
                        : 'border-transparent text-neutral-500 hover:text-neutral-700'
                        }`}
                >
                    Audience Insights
                </button>
                <button
                    onClick={() => setActiveTab('location')}
                    className={`px-6 py-3 font-medium text-sm transition-colors border-b-2 whitespace-nowrap ${activeTab === 'location'
                        ? 'border-primary text-primary'
                        : 'border-transparent text-neutral-500 hover:text-neutral-700'
                        }`}
                >
                    Location Performance
                </button>
                <button
                    onClick={() => setActiveTab('alerts')}
                    className={`px-6 py-3 font-medium text-sm transition-colors border-b-2 whitespace-nowrap ${activeTab === 'alerts'
                        ? 'border-primary text-primary'
                        : 'border-transparent text-neutral-500 hover:text-neutral-700'
                        }`}
                >
                    Alerts & Automation
                </button>
            </div>

            {error && (
                <div className="bg-red-50 text-red-700 p-4 rounded-lg mb-6 flex items-center">
                    <i className="fas fa-exclamation-circle mr-3"></i>
                    {error}
                </div>
            )}

            {/* Tab Content */}
            {loading ? (
                <div className="p-12 text-center bg-background-secondary rounded-lg border">
                    <i className="fas fa-circle-notch fa-spin text-3xl text-primary mb-4"></i>
                    <p className="text-neutral-600">Analyzing data...</p>
                </div>
            ) : (
                <>
                    {activeTab === 'negative' && (
                        <div className="bg-background-secondary rounded-lg shadow-lg border overflow-hidden">
                            <div className="p-6 border-b border-neutral-200 flex justify-between items-center">
                                <h2 className="text-lg font-bold text-neutral-900 flex items-center">
                                    <i className="fas fa-ban text-red-500 mr-2"></i>
                                    Negative Keyword Opportunities
                                </h2>
                                <span className="bg-primary/10 text-primary px-3 py-1 rounded-full text-xs font-bold">
                                    {suggestions.length} Suggestions
                                </span>
                            </div>

                            {suggestions.length === 0 ? (
                                <div className="p-12 text-center">
                                    <div className="w-16 h-16 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto mb-4">
                                        <i className="fas fa-check text-2xl"></i>
                                    </div>
                                    <h3 className="text-lg font-bold text-neutral-900 mb-2">No Waste Detected</h3>
                                    <p className="text-neutral-600">Your search terms are performing well.</p>
                                </div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="min-w-full divide-y divide-neutral-200">
                                        <thead className="bg-neutral-50">
                                            <tr>
                                                <th className="px-6 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider">Search Term</th>
                                                <th className="px-6 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider">Campaign / Ad Group</th>
                                                <th className="px-6 py-3 text-right text-xs font-medium text-neutral-500 uppercase tracking-wider">Metrics</th>
                                                <th className="px-6 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider">AI Insight</th>
                                                <th className="px-6 py-3 text-right text-xs font-medium text-neutral-500 uppercase tracking-wider">Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody className="bg-background-secondary divide-y divide-neutral-200">
                                            {suggestions.map((suggestion, idx) => (
                                                <tr key={idx} className="hover:bg-neutral-50 transition-colors">
                                                    <td className="px-6 py-4 whitespace-nowrap">
                                                        <div className="text-sm font-medium text-neutral-900">{suggestion.searchTerm}</div>
                                                        <div className="text-xs text-neutral-500 mt-1">
                                                            {suggestion.type === 'WASTED_SPEND' ? (
                                                                <span className="text-red-600 font-semibold">High Spend, 0 Conv</span>
                                                            ) : (
                                                                <span className="text-orange-600 font-semibold">Low CTR</span>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="px-6 py-4 whitespace-nowrap">
                                                        <div className="text-sm text-neutral-900">{suggestion.campaignName}</div>
                                                        <div className="text-xs text-neutral-500">{suggestion.adGroupName}</div>
                                                    </td>
                                                    <td className="px-6 py-4 whitespace-nowrap text-right">
                                                        <div className="text-sm text-neutral-900 font-medium">
                                                            {GoogleAdsManagementService.formatCurrency(suggestion.metrics.cost, account.currencyCode)}
                                                        </div>
                                                        <div className="text-xs text-neutral-500">
                                                            {suggestion.metrics.conversions} Conv. | {GoogleAdsManagementService.formatPercentage(suggestion.metrics.ctr)} CTR
                                                        </div>
                                                    </td>
                                                    <td className="px-6 py-4">
                                                        <div className="text-sm text-neutral-700 italic border-l-2 border-primary pl-3 py-1 bg-primary/5 rounded-r">
                                                            "{suggestion.reason}"
                                                        </div>
                                                    </td>
                                                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                                                        <button
                                                            onClick={() => handleApplyNegative(suggestion)}
                                                            className="text-primary hover:text-primary-dark mr-4 font-semibold"
                                                        >
                                                            Apply
                                                        </button>
                                                        <button
                                                            onClick={() => handleDismiss(suggestion)}
                                                            className="text-neutral-400 hover:text-neutral-600"
                                                        >
                                                            Dismiss
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    )}

                    {activeTab === 'audience' && audienceData && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            {/* Gender Performance */}
                            <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
                                <h3 className="text-lg font-bold text-neutral-900 mb-4 flex items-center">
                                    <i className="fas fa-venus-mars text-primary mr-2"></i> Gender Performance
                                </h3>
                                <div className="space-y-4">
                                    {audienceData.gender.length === 0 ? <p className="text-neutral-500">No gender data available.</p> : audienceData.gender.map((item, idx) => (
                                        <div key={idx} className="p-4 bg-neutral-50 rounded-lg border hover:border-primary transition-colors">
                                            <div className="flex justify-between items-center mb-2">
                                                <span className="font-semibold text-neutral-900">{item.segment}</span>
                                                <span className="text-xs bg-white px-2 py-1 rounded border overflow-hidden">
                                                    {GoogleAdsManagementService.formatPercentage(item.metrics.ctr)} CTR
                                                </span>
                                            </div>
                                            <div className="grid grid-cols-2 gap-2 text-sm text-neutral-600">
                                                {item.metrics.cost === 0 && item.metrics.impressions === 0 ? (
                                                    <div className="col-span-2 italic text-neutral-400">No activity in selected period</div>
                                                ) : (
                                                    <>
                                                        <div>Cost: {GoogleAdsManagementService.formatCurrency(item.metrics.cost, account.currencyCode)}</div>
                                                        <div>Conv: {item.metrics.conversions}</div>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Age Performance */}
                            <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
                                <h3 className="text-lg font-bold text-neutral-900 mb-4 flex items-center">
                                    <i className="fas fa-birthday-cake text-primary mr-2"></i> Age Range Performance
                                </h3>
                                <div className="space-y-4">
                                    {audienceData.age.length === 0 ? <p className="text-neutral-500">No age data available.</p> : audienceData.age.map((item, idx) => (
                                        <div key={idx} className="p-4 bg-neutral-50 rounded-lg border hover:border-primary transition-colors">
                                            <div className="flex justify-between items-center mb-2">
                                                <span className="font-semibold text-neutral-900">{item.segment}</span>
                                                <span className="text-xs bg-white px-2 py-1 rounded border overflow-hidden">
                                                    {GoogleAdsManagementService.formatPercentage(item.metrics.ctr)} CTR
                                                </span>
                                            </div>
                                            <div className="grid grid-cols-2 gap-2 text-sm text-neutral-600">
                                                {item.metrics.cost === 0 && item.metrics.impressions === 0 ? (
                                                    <div className="col-span-2 italic text-neutral-400">No activity in selected period</div>
                                                ) : (
                                                    <>
                                                        <div>Cost: {GoogleAdsManagementService.formatCurrency(item.metrics.cost, account.currencyCode)}</div>
                                                        <div>Conv: {item.metrics.conversions}</div>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}

                    {activeTab === 'location' && (
                        <div className="bg-background-secondary rounded-lg shadow-lg border overflow-hidden">
                            <div className="p-6 border-b border-neutral-200">
                                <h2 className="text-lg font-bold text-neutral-900 flex items-center">
                                    <i className="fas fa-map-marker-alt text-primary mr-2"></i>
                                    Top Locations by ROI
                                </h2>
                            </div>
                            {locationData.length === 0 ? (
                                <div className="p-12 text-center text-neutral-500">No location data found matching criteria.</div>
                            ) : (
                                <table className="min-w-full divide-y divide-neutral-200">
                                    <thead className="bg-neutral-50">
                                        <tr>
                                            <th className="px-6 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider">Location</th>
                                            <th className="px-6 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider">Insight</th>
                                            <th className="px-6 py-3 text-right text-xs font-medium text-neutral-500 uppercase tracking-wider">ROI Score</th>
                                            <th className="px-6 py-3 text-right text-xs font-medium text-neutral-500 uppercase tracking-wider">Metrics</th>
                                        </tr>
                                    </thead>
                                    <tbody className="bg-background-secondary divide-y divide-neutral-200">
                                        {locationData.map((loc, idx) => (
                                            <tr
                                                key={idx}
                                                className="hover:bg-neutral-50 transition-colors cursor-pointer"
                                                onClick={() => handleLocationClick(loc)}
                                            >
                                                <td className="px-6 py-4 whitespace-nowrap">
                                                    <div className="text-sm font-medium text-neutral-900">{loc.geoTarget}</div>
                                                    <div className="text-xs text-neutral-500">{loc.locationType}</div>
                                                </td>
                                                <td className="px-6 py-4">
                                                    <p className="text-sm text-neutral-700">{loc.insight}</p>
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-right">
                                                    <div className={`text-sm font-bold inline-block px-2 py-1 rounded ${loc.roiLabel === 'High' ? 'bg-green-100 text-green-800' :
                                                        loc.roiLabel === 'Medium' ? 'bg-yellow-100 text-yellow-800' :
                                                            'bg-neutral-100 text-neutral-800'
                                                        }`}>
                                                        {loc.roiLabel} ({loc.roiScore.toFixed(0)})
                                                    </div>
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-right text-sm text-neutral-600">
                                                    <div>{GoogleAdsManagementService.formatCurrency(loc.metrics.cost, account.currencyCode)}</div>
                                                    <div className="text-xs">{loc.metrics.conversions} Conv.</div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            )}
                        </div>
                    )}

                    {activeTab === 'alerts' && (
                        <div className="bg-background-secondary rounded-lg shadow-lg border overflow-hidden p-6">
                            <div className="flex justify-between items-center mb-6">
                                <h2 className="text-lg font-bold text-neutral-900 flex items-center">
                                    <i className="fas fa-bell text-primary mr-2"></i>
                                    Account Alerts & Critical Issues
                                </h2>
                                <span className="bg-red-100 text-red-700 px-3 py-1 rounded-full text-xs font-bold">
                                    {alerts.length} Issues Found
                                </span>
                            </div>

                            {alerts.length === 0 ? (
                                <div className="p-12 text-center">
                                    <div className="w-16 h-16 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto mb-4">
                                        <i className="fas fa-check-circle text-2xl"></i>
                                    </div>
                                    <h3 className="text-lg font-bold text-neutral-900 mb-2">Account in Good Health</h3>
                                    <p className="text-neutral-600">No approved disapproval, spending anomalies, or tracking issues detected.</p>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    {alerts.map((alert, idx) => (
                                        <div key={idx} className={`p-4 rounded-lg border-l-4 ${alert.severity === 'HIGH' ? 'border-red-500 bg-red-50' :
                                            alert.severity === 'MEDIUM' ? 'border-yellow-500 bg-yellow-50' :
                                                'border-primary bg-primary/10'
                                            }`}>
                                            <div className="flex justify-between items-start">
                                                <div>
                                                    <h4 className={`text-sm font-bold ${alert.severity === 'HIGH' ? 'text-red-800' :
                                                        alert.severity === 'MEDIUM' ? 'text-yellow-800' :
                                                            'text-primary-dark'
                                                        }`}>
                                                        {alert.title}
                                                    </h4>
                                                    <p className="text-sm text-neutral-900 mt-1">{alert.message}</p>
                                                </div>
                                                <span className="text-xs font-bold uppercase tracking-wider px-2 py-1 rounded bg-white bg-opacity-50">
                                                    {alert.severity}
                                                </span>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                </>
            )}
        </div>
    );
}

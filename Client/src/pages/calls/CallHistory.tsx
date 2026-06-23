import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useProfile } from '../../hooks/useProfile';
import { useAuth } from '../../components/layout/auth-context';
import { usePermissions } from '../../components/layout/permissions-context';
import { useDebounce } from '../../hooks/useDebounce';
import { buildPhoneVariants } from '../../utils/phoneUtils';
import { getCallsPerPageFromSearchParams, withCallsPerPageInSearchParams } from '../../utils/pagination';
import { getTeamScopeUserIds, hasTeamVisibility } from '../../utils/teamVisibility';
import Swal from 'sweetalert2';
import StatCard from '../../components/StatCards';
import { formatCallTime } from '../../utils/timeFormat';
import { API_BASE_URL } from '../../api';
import { CALL_EXPORT_FIELDS, ExportUtils } from '../../utils/exportUtils';
import { FieldSelectionModal } from '../../components/modals/FieldSelectionModal';
import ZohoStyleFilterPanel from '../../components/filters/FilterSlidebar';
import type { ZohoFilterData, FieldFilter } from '../../components/filters/FilterSlidebar';
import {
    countActiveZohoFilters,
    getSafeSessionItem,
    getSafeZohoFilters,
    removeSingleZohoFilterValue
} from '../../utils/zohoFilters';

interface CallLog {
    id: string;
    organization_id: string;
    lead_id: string | null;
    agent_id: string | null;
    smartflo_call_id: string;
    call_type: 'inbound' | 'outbound';
    caller_number: string;
    called_number: string | null;
    call_status: string;
    call_duration: number | null;
    call_start_time: string | null;
    call_end_time: string | null;
    call_outcome: string | null;
    notes: string | null;
    tata_agent_name: string | null;
    recording_url?: string | null;
    created_at: string | null;
    calling_platform: string;
    users?: {
        name: string;
    } | null;
    [key: string]: unknown;
}

export default function CallHistoryPage() {
    const { data: user, loading: profileLoading } = useProfile();
    const { isAuthenticated, loading: authLoading } = useAuth();
    const { hasPermission, permissions: userPermissions } = usePermissions();
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();

    // Use view-specific entity type for filter storage
    const entityTypeForFilters = 'calls-history';

    // Core states
    const [callLogs, setCallLogs] = useState<CallLog[]>([]);
    const [loading, setLoading] = useState(true);
    const [tableLoading, setTableLoading] = useState(false);
    const initialLoadDone = useRef(false);
    const [error, setError] = useState<string | null>(null);

    // Active sub-tab (All Calls vs CallerDesk vs IVRWale)
    const [activePlatformTab, setActivePlatformTab] = useState<'all' | 'callerdesk' | 'ivrwale'>('all');
    
    // Active status filter tab (All vs Completed vs Missed)
    const [activeStatusTab, setActiveStatusTab] = useState<'all' | 'completed' | 'missed'>('all');

    const [statusStats, setStatusStats] = useState({
        all: 0,
        completed: 0,
        missed: 0
    });

    // Pagination & Search
    const [callLimit, setCallLimit] = useState(() => getCallsPerPageFromSearchParams(searchParams));
    const [currentPage, setCurrentPage] = useState(1);
    const [totalCallsCount, setTotalCallsCount] = useState(0);
    const [searchInput, setSearchInput] = useState('');
    const debouncedSearchTerm = useDebounce(searchInput, 500);

    // Zoho-style filter state
    const [showZohoFilters, setShowZohoFilters] = useState(false);
    const [isFilterCollapsed] = useState(false);
    const [isFilterHovered, setIsFilterHovered] = useState(false);

    const [zohoFilters, setZohoFilters] = useState<ZohoFilterData | null>(() => {
        return getSafeZohoFilters(`${entityTypeForFilters}-zoho-filters`);
    });

    // Audio Playback
    const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
    const audioRef = useRef<HTMLAudioElement | null>(null);

    // Export Modal state
    const [showExportModal, setShowExportModal] = useState(false);
    const [exportFormat, setExportFormat] = useState<'csv' | 'excel' | 'json'>('csv');

    // Persist zoho filters to sessionStorage
    useEffect(() => {
        if (zohoFilters) {
            sessionStorage.setItem(`${entityTypeForFilters}-zoho-filters`, JSON.stringify(zohoFilters));
        } else {
            sessionStorage.removeItem(`${entityTypeForFilters}-zoho-filters`);
        }
    }, [zohoFilters]);

    // Format duration helper
    const formatDuration = (seconds: number | null): string => {
        if (!seconds || seconds === 0) return '0s';
        const minutes = Math.floor(seconds / 60);
        const remainingSeconds = seconds % 60;
        return minutes > 0 ? `${minutes}m ${remainingSeconds}s` : `${remainingSeconds}s`;
    };

    // Fetch call log status stats counts
    const loadStatusStats = useCallback(async () => {
        try {
            const organizationId = user?.organization_id || user?.id;
            if (!organizationId) return;

            const fetchStats = async (statuses: string[]) => {
                let query = supabase
                    .from('call_logs')
                    .select('id', { count: 'exact', head: true })
                    .eq('organization_id', organizationId)
                    .in('call_status', statuses);

                if (activePlatformTab !== 'all') {
                    query = query.eq('calling_platform', activePlatformTab);
                }

                // Apply role-independent scoping for stats
                if (user?.role !== 'administrator' && user?.role !== 'organization') {
                    if (hasTeamVisibility(user)) {
                        query = query.in('agent_id', getTeamScopeUserIds(user));
                    } else {
                        const variants = user?.phone ? buildPhoneVariants(user.phone) : [];
                        if (variants.length > 0) {
                            const orParts: string[] = [];
                            variants.forEach((v) => {
                                orParts.push(`caller_number.ilike.%${v}%`);
                                orParts.push(`called_number.ilike.%${v}%`);
                            });
                            orParts.push(`agent_id.eq.${user?.id}`);
                            query = query.or(orParts.join(','));
                        } else {
                            query = query.eq('agent_id', user?.id || '');
                        }
                    }
                }

                const { count, error } = await query;
                if (error) throw error;
                return count || 0;
            };

            const [allCount, completedCount, missedCount] = await Promise.all([
                fetchStats(['completed', 'answered', 'missed']),
                fetchStats(['completed', 'answered']),
                fetchStats(['missed'])
            ]);

            setStatusStats({
                all: allCount,
                completed: completedCount,
                missed: missedCount
            });
        } catch (err) {
            console.error('Error loading call stats:', err);
        }
    }, [user, activePlatformTab]);

    // Main call log loading function
    const loadCallLogs = useCallback(async () => {
        try {
            if (!initialLoadDone.current) {
                setLoading(true);
            } else {
                setTableLoading(true);
            }
            setError(null);

            const organizationId = user?.organization_id || user?.id;
            if (!organizationId) {
                setCallLogs([]);
                setTotalCallsCount(0);
                return;
            }

            let query = supabase
                .from('call_logs')
                .select('*, users:agent_id(name), leads!left(full_name)', { count: 'exact' })
                .eq('organization_id', organizationId);

            // Apply Platform filter (sub-tab)
            if (activePlatformTab !== 'all') {
                query = query.eq('calling_platform', activePlatformTab);
            }

            // Apply Status Tab filter
            if (activeStatusTab === 'completed') {
                query = query.in('call_status', ['completed', 'answered']);
            } else if (activeStatusTab === 'missed') {
                query = query.eq('call_status', 'missed');
            }

            // Role-independent hierarchy-based scoping
            if (user?.role !== 'administrator' && user?.role !== 'organization') {
                if (hasTeamVisibility(user)) {
                    query = query.in('agent_id', getTeamScopeUserIds(user));
                } else {
                    const variants = user?.phone ? buildPhoneVariants(user.phone) : [];
                    if (variants.length > 0) {
                        const orParts: string[] = [];
                        variants.forEach((v) => {
                            orParts.push(`caller_number.ilike.%${v}%`);
                            orParts.push(`called_number.ilike.%${v}%`);
                        });
                        orParts.push(`agent_id.eq.${user?.id}`);
                        query = query.or(orParts.join(','));
                    } else {
                        query = query.eq('agent_id', user?.id || '');
                    }
                }
            }

            // Apply basic search term (phone number search on the top right)
            if (debouncedSearchTerm.trim()) {
                query = query.or(`caller_number.ilike.%${debouncedSearchTerm.trim()}%,called_number.ilike.%${debouncedSearchTerm.trim()}%,tata_agent_name.ilike.%${debouncedSearchTerm.trim()}%`);
            }

            // Apply Zoho filters
            if (zohoFilters && zohoFilters.fieldFilters) {
                zohoFilters.fieldFilters.forEach((filter: FieldFilter) => {
                    if (!filter.active) return;

                    if (filter.id === 'agent_id' && Array.isArray(filter.value) && filter.value.length > 0) {
                        query = query.in('agent_id', filter.value);
                    } else if (filter.id === 'call_type' && Array.isArray(filter.value) && filter.value.length > 0) {
                        query = query.in('call_type', filter.value);
                    } else if (filter.id === 'caller_number' && typeof filter.value === 'string' && filter.value) {
                        query = query.ilike('caller_number', `%${filter.value}%`);
                    } else if (filter.id === 'called_number' && typeof filter.value === 'string' && filter.value) {
                        query = query.ilike('called_number', `%${filter.value}%`);
                    } else if (filter.id === 'has_recording' && typeof filter.value === 'string' && filter.value) {
                        const isYes = filter.value === 'Yes';
                        const isInclude = filter.operator !== 'exclude';
                        if ((isYes && isInclude) || (!isYes && !isInclude)) {
                            query = query
                                .not('recording_url', 'is', null)
                                .neq('recording_url', '');
                        } else {
                            query = query.or('recording_url.is.null,recording_url.eq.""');
                        }
                    } else if (filter.id === 'calling_platform' && Array.isArray(filter.value) && filter.value.length > 0) {
                        const mapped = filter.value.map(v => {
                            const clean = v.toLowerCase().replace(/\s+/g, '');
                            if (clean === 'tatatele') return 'tatatele';
                            return clean;
                        });
                        query = query.in('calling_platform', mapped);
                    } else if (filter.id === 'date_range' && filter.value && typeof filter.value === 'object' && 'from' in filter.value && 'to' in filter.value) {
                        if (typeof filter.value.from === 'string' && filter.value.from) {
                            query = query.gte('created_at', filter.value.from);
                        }
                        if (typeof filter.value.to === 'string' && filter.value.to) {
                            query = query.lte('created_at', filter.value.to + 'T23:59:59');
                        }
                    }
                });
            }

            // Apply pagination
            const from = (currentPage - 1) * callLimit;
            const to = from + callLimit - 1;

            query = query
                .order('created_at', { ascending: false })
                .range(from, to);

            const { data, error, count } = await query;

            if (error) throw error;

            const rawLogs = data || [];
            
            // Clean records
            const cleanLogs = rawLogs.map((call: any) => ({
                ...call,
                caller_number: call.caller_number || '',
                called_number: call.called_number || '',
                smartflo_call_id: call.smartflo_call_id || '',
                call_type: (call.call_type === 'outbound' ? 'outbound' : 'inbound') as 'inbound' | 'outbound'
            }));

            setCallLogs(cleanLogs);
            setTotalCallsCount(count || 0);
        } catch (err) {
            console.error('Error loading call logs:', err);
            setError('Failed to load call history logs');
        } finally {
            setLoading(false);
            setTableLoading(false);
            initialLoadDone.current = true;
        }
    }, [user, currentPage, callLimit, activePlatformTab, activeStatusTab, debouncedSearchTerm, zohoFilters]);

    // Handle recording play/pause
    const handlePlayAudio = (e: React.MouseEvent, callId: string, url: string) => {
        e.stopPropagation();

        if (playingAudioId === callId) {
            if (audioRef.current) {
                audioRef.current.pause();
                audioRef.current = null;
            }
            setPlayingAudioId(null);
        } else {
            if (audioRef.current) {
                audioRef.current.pause();
            }

            let playUrl = url;
            if (url && url.startsWith('http:')) {
                const savedSession = localStorage.getItem('user_session');
                let token = '';
                if (savedSession) {
                    try {
                        const parsed = JSON.parse(savedSession);
                        token = parsed.token || '';
                    } catch (err) {
                        console.error('Error parsing session for audio auth:', err);
                    }
                }
                playUrl = `${API_BASE_URL}/api/call-logs/${callId}/recording?token=${encodeURIComponent(token)}`;
            }

            const audio = new Audio(playUrl);
            audio.onended = () => {
                setPlayingAudioId(null);
                audioRef.current = null;
            };
            audio.onerror = () => {
                console.error('Error playing audio:', playUrl);
                setPlayingAudioId(null);
                audioRef.current = null;
            };

            audioRef.current = audio;
            audio.play();
            setPlayingAudioId(callId);
        }
    };

    // Zoho filter handlers
    const handleApplyZohoFilters = useCallback((filters: ZohoFilterData) => {
        setZohoFilters(filters);
        setCurrentPage(1);
        setShowZohoFilters(false);
    }, []);

    const handleClearZohoFilters = useCallback(() => {
        setZohoFilters(null);
        setSearchInput('');
        setCurrentPage(1);
    }, []);

    const handleClearAllFilters = () => {
        handleClearZohoFilters();
    };

    // Export helpers
    const handleExportResults = (format: 'csv' | 'excel' | 'json') => {
        setExportFormat(format);
        setShowExportModal(true);
    };

    const performExport = async (selectedFields: string[]) => {
        try {
            if (callLogs.length === 0) {
                await Swal.fire({
                    title: 'No Data',
                    text: 'There are no call records to export.',
                    icon: 'info',
                    confirmButtonText: 'OK'
                });
                return;
            }

            const filename = `call_history_${activePlatformTab}_${new Date().toISOString().split('T')[0]}`;
            await ExportUtils.exportData(callLogs, CALL_EXPORT_FIELDS, selectedFields, exportFormat, filename);

            await Swal.fire({
                title: 'Export Successful',
                text: 'Your document has been exported successfully.',
                icon: 'success',
                timer: 1500,
                showConfirmButton: false
            });
        } catch (error) {
            console.error('Export failed:', error);
            await Swal.fire({
                title: 'Export Failed',
                text: 'Failed to export results. Please try again.',
                icon: 'error',
                confirmButtonText: 'OK'
            });
        }
    };

    // Count active Zoho filters
    const activeZohoFiltersCount = zohoFilters ? countActiveZohoFilters(zohoFilters) : 0;

    // Get detailed active filter information for display
    type FilterKind = 'search' | 'zoho';
    interface FilterDetail {
        key: string;
        kind: FilterKind;
        name: string;
        subFilters?: string[];
        rawSubFilters?: string[];
        operator?: 'include' | 'exclude';
        zohoFilterId?: string;
        zohoFilterType?: FieldFilter['type'];
    }

    const activeFilterDetails = useMemo(() => {
        const filterDetails: FilterDetail[] = [];

        if (debouncedSearchTerm && debouncedSearchTerm.trim()) {
            filterDetails.push({
                key: 'search',
                kind: 'search',
                name: 'Search',
                subFilters: [debouncedSearchTerm.trim()],
                rawSubFilters: [debouncedSearchTerm.trim()],
            });
        }

        if (zohoFilters && zohoFilters.fieldFilters) {
            zohoFilters.fieldFilters.forEach((f: FieldFilter) => {
                let isActive = false;
                let subFilters: string[] = [];
                let rawSubFilters: string[] = [];

                if (f.type === 'multiselect') {
                    isActive = Array.isArray(f.value) && f.value.length > 0;
                    if (isActive) {
                        if (f.displayValues && f.displayValues.length > 0) {
                            rawSubFilters = f.displayValues;
                        } else {
                            rawSubFilters = (f.value as string[]).map(v => String(v));
                        }
                        subFilters = rawSubFilters;
                    }
                } else if (f.type === 'daterange' && f.value && typeof f.value === 'object' && 'from' in f.value && 'to' in f.value) {
                    isActive = Boolean(f.value.from || f.value.to);
                    if (isActive) {
                        const dateParts: string[] = [];
                        if (f.value.from) {
                            dateParts.push(`From: ${f.value.from}`);
                            rawSubFilters.push('from');
                        }
                        if (f.value.to) {
                            dateParts.push(`To: ${f.value.to}`);
                            rawSubFilters.push('to');
                        }
                        subFilters = dateParts;
                    }
                } else if (f.type === 'number') {
                    isActive = typeof f.value === 'number' && f.value > 0;
                    if (isActive && f.value !== null) {
                        subFilters = [f.value.toString()];
                        rawSubFilters = [f.value.toString()];
                    }
                } else if (f.type === 'date') {
                    isActive = Boolean(f.value);
                    if (isActive && typeof f.value === 'string') {
                        subFilters = [f.value];
                        rawSubFilters = [f.value];
                    }
                } else {
                    isActive = Boolean(f.value);
                    if (isActive && typeof f.value === 'string') {
                        subFilters = [f.value];
                        rawSubFilters = [f.value];
                    }
                }

                if (isActive) {
                    filterDetails.push({
                        key: `zoho:${f.id}:${f.operator}:${f.type}`,
                        kind: 'zoho',
                        name: f.label,
                        subFilters: subFilters.length > 0 ? subFilters : undefined,
                        rawSubFilters: rawSubFilters.length > 0 ? rawSubFilters : undefined,
                        operator: f.operator,
                        zohoFilterId: f.id,
                        zohoFilterType: f.type,
                    });
                }
            });
        }

        return filterDetails;
    }, [debouncedSearchTerm, zohoFilters]);

    const activeFilterNames = useMemo(() => {
        return activeFilterDetails.map(f => f.name);
    }, [activeFilterDetails]);

    const handleRemoveSingleFilter = (filter: FilterDetail, rawValue?: string) => {
        if (filter.kind === 'search') {
            setSearchInput('');
            return;
        }

        if (filter.kind !== 'zoho' || !filter.zohoFilterId || !filter.zohoFilterType) return;

        setZohoFilters(prev => {
            const next = removeSingleZohoFilterValue(prev, {
                zohoFilterId: filter.zohoFilterId!,
                zohoFilterType: filter.zohoFilterType!,
                operator: filter.operator,
                rawValue
            });

            if (next) {
                sessionStorage.setItem(`${entityTypeForFilters}-zoho-filters`, JSON.stringify(next));
            } else {
                sessionStorage.removeItem(`${entityTypeForFilters}-zoho-filters`);
            }

            return next;
        });
        setCurrentPage(1);
    };

    // React to auth / profile load
    useEffect(() => {
        if (authLoading || profileLoading) return;
        if (!isAuthenticated) {
            navigate('/login');
            return;
        }

        if (user?.organization_id || user?.id) {
            loadCallLogs();
            loadStatusStats();
        }
    }, [user, isAuthenticated, authLoading, profileLoading, navigate, loadCallLogs, loadStatusStats]);

    // Recalculate pagination indexes
    const totalPages = Math.ceil(totalCallsCount / callLimit);
    const startIndex = totalCallsCount === 0 ? 0 : (currentPage - 1) * callLimit + 1;
    const endIndex = Math.min(currentPage * callLimit, totalCallsCount);

    if (profileLoading || authLoading || loading) {
        return (
            <div className="mx-auto w-full max-w-7xl p-8">
                <div className="animate-pulse">
                    <div className="h-8 bg-neutral-200 rounded w-1/4 mb-4"></div>
                    <div className="h-4 bg-neutral-200 rounded w-1/2 mb-8"></div>
                    <div className="space-y-4">
                        {[...Array(5)].map((_, i) => (
                            <div key={i} className="h-16 bg-neutral-200 rounded-lg"></div>
                        ))}
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="flex w-full h-full min-h-0 overflow-hidden">
            {/* Zoho Filter Panel on Left */}
            <div
                className={`flex-shrink-0 overflow-hidden border-r border-neutral-200 shadow-2xl rounded-r-lg transition-all duration-500 ease-in-out relative z-[60] ${
                    showZohoFilters 
                        ? ((isFilterCollapsed && !isFilterHovered) ? 'w-20 mr-5 opacity-100' : 'w-80 mr-5 opacity-100') 
                        : 'w-0 mr-0 opacity-0'
                }`}
                onMouseEnter={() => {}}
                onMouseLeave={() => {}}
            >
                <ZohoStyleFilterPanel
                    entityType="calls-all"
                    userRole={user?.role || 'agent'}
                    userId={user?.id || ''}
                    organizationId={user?.organization_id || user?.id}
                    onApplyFilters={handleApplyZohoFilters}
                    onClearFilters={handleClearZohoFilters}
                    activeFilterCount={activeZohoFiltersCount}
                    isCollapsed={isFilterCollapsed}
                    onClose={() => setShowZohoFilters(false)}
                    userPermissions={userPermissions}
                />
            </div>

            {/* Main scrollable content view */}
            <div className="flex-1 overflow-y-auto bg-neutral-50 px-8 py-8 transition-all duration-300">
                <div className="mx-auto w-full max-w-7xl space-y-6">
                    {error && (
                        <div className="bg-error-light border border-error/20 rounded-lg p-4 mb-6">
                            <div className="flex items-center text-error">
                                <i className="fas fa-exclamation-triangle mr-2"></i>
                                <span className="font-medium">Error: {error}</span>
                            </div>
                        </div>
                    )}

                    {/* Premium Header Layout consistent with Dashboard.tsx */}
                    <div className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div className="flex items-center">
                            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                                <i className="fas fa-history text-white text-xl"></i>
                            </div>
                            <div>
                                <h1 className="text-4xl font-bold text-neutral-800 mb-2">Call History</h1>
                                <p className="text-neutral-600 text-lg">View and search calling logs across platforms</p>
                            </div>
                        </div>

                        <div className="flex items-center space-x-3">
                            <div className="relative">
                                <input
                                    type="text"
                                    placeholder="Search by phone..."
                                    value={searchInput}
                                    onChange={(e) => setSearchInput(e.target.value)}
                                    className="pl-10 pr-4 py-2.5 bg-white border border-neutral-300 rounded-lg text-sm text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent w-full md:w-64 transition-all duration-200"
                                />
                                <i className="fas fa-search absolute left-3 top-1/2 transform -translate-y-1/2 text-neutral-400"></i>
                            </div>

                            {/* Zoho style Filters button next to search input on the top right */}
                            <div className="relative">
                                <button
                                    onClick={() => setShowZohoFilters(!showZohoFilters)}
                                    className={`inline-flex items-center px-4 py-2.5 text-sm font-semibold rounded-lg transition-all duration-200 ${
                                        showZohoFilters
                                            ? 'bg-primary text-white border-2 border-primary shadow-md'
                                            : 'bg-white text-primary border-2 border-primary hover:bg-primary-50 shadow-sm hover:shadow'
                                    }`}
                                >
                                    <i className={`fas fa-filter mr-2 ${showZohoFilters ? 'text-white' : 'text-primary'}`}></i>
                                    <span>{showZohoFilters ? 'Hide Filters' : 'Show Filters'}</span>
                                    {activeZohoFiltersCount > 0 && (
                                        <span className={`ml-2 text-xs px-2 py-1 rounded-full font-bold ${showZohoFilters ? 'bg-white/20 text-white' : 'bg-primary/10 text-primary'}`}>
                                            {activeZohoFiltersCount}
                                        </span>
                                    )}
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Platform Sub-tabs Navigation */}
                    <div className="mb-6">
                        <div className="border-b border-neutral-200">
                            <nav className="-mb-px flex space-x-8" aria-label="Platform tabs">
                                <button
                                    onClick={() => {
                                        setActivePlatformTab('all');
                                        setCurrentPage(1);
                                    }}
                                    className={`${activePlatformTab === 'all'
                                        ? 'border-primary text-primary font-bold'
                                        : 'border-transparent text-neutral-500 hover:text-neutral-700 hover:border-neutral-300'
                                        } whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm flex items-center transition-all duration-200`}
                                >
                                    <i className="fas fa-list mr-2"></i>
                                    All Call
                                </button>
                                <button
                                    onClick={() => {
                                        setActivePlatformTab('callerdesk');
                                        setCurrentPage(1);
                                    }}
                                    className={`${activePlatformTab === 'callerdesk'
                                        ? 'border-primary text-primary font-bold'
                                        : 'border-transparent text-neutral-500 hover:text-neutral-700 hover:border-neutral-300'
                                        } whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm flex items-center transition-all duration-200`}
                                >
                                    <i className="fas fa-headset mr-2"></i>
                                    CallerDesk Calls
                                </button>
                                <button
                                    onClick={() => {
                                        setActivePlatformTab('ivrwale');
                                        setCurrentPage(1);
                                    }}
                                    className={`${activePlatformTab === 'ivrwale'
                                        ? 'border-primary text-primary font-bold'
                                        : 'border-transparent text-neutral-500 hover:text-neutral-700 hover:border-neutral-300'
                                        } whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm flex items-center transition-all duration-200`}
                                >
                                    <i className="fas fa-phone mr-2"></i>
                                    IVRWale Calls
                                </button>
                            </nav>
                        </div>
                    </div>

                    {/* Active Filters Display Section (Matches Zoho filters panel styling) */}
                    {(activeZohoFiltersCount > 0 || searchInput.trim()) && (
                        <div className="bg-primary-50 border-l-4 border-primary shadow-md rounded-lg p-4 mb-6 animate-in fade-in-0 slide-in-from-top-2 duration-300">
                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                                <div className="flex-1">
                                    <div className="flex items-center mb-2">
                                        <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center mr-3">
                                            <i className="fas fa-filter text-white text-sm"></i>
                                        </div>
                                        <div className="flex-1">
                                            <span className="text-primary font-semibold text-sm block">
                                                Filters Active{activeFilterNames.length > 0 && `: ${activeFilterNames.join(', ')}`}
                                            </span>
                                            <span className="text-primary font-medium text-sm">
                                                Showing {totalCallsCount} Call records
                                            </span>
                                        </div>
                                    </div>

                                    {activeFilterDetails.length > 0 && (
                                        <div className="ml-11 mt-2 space-y-2">
                                            {activeFilterDetails.map((filter, index) => (
                                                <div key={index} className="bg-white/60 rounded-md p-2 border border-primary/20">
                                                    <div className="flex items-start gap-2">
                                                        <span className="text-primary font-semibold text-xs flex-shrink-0">
                                                            {filter.name}
                                                            {filter.operator && (
                                                                <span className={`ml-1 px-1.5 py-0.5 rounded text-[10px] ${
                                                                    filter.operator === 'include'
                                                                        ? 'bg-success/20 text-success-dark'
                                                                        : 'bg-error/20 text-error-dark'
                                                                }`}>
                                                                    {filter.operator === 'include' ? 'Include' : 'Exclude'}
                                                                </span>
                                                            )}
                                                        </span>
                                                        {filter.subFilters && filter.subFilters.length > 0 && (
                                                            <div className="flex flex-wrap gap-1.5 flex-1">
                                                                {filter.subFilters.map((subFilter, subIndex) => (
                                                                    <span
                                                                        key={subIndex}
                                                                        className="inline-flex items-center px-2 py-0.5 rounded-md bg-primary/10 text-primary text-xs font-medium border border-primary/20"
                                                                    >
                                                                        {subFilter}
                                                                        <button
                                                                            type="button"
                                                                            onClick={(e) => {
                                                                                e.preventDefault();
                                                                                e.stopPropagation();
                                                                                handleRemoveSingleFilter(filter, filter.rawSubFilters?.[subIndex] ?? subFilter);
                                                                            }}
                                                                            className="ml-1.5 text-primary/80 hover:text-primary transition-colors duration-200 cursor-pointer"
                                                                            aria-label={`Remove ${filter.name} filter`}
                                                                        >
                                                                            <i className="fas fa-times text-[10px]"></i>
                                                                        </button>
                                                                    </span>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                                <div className="flex items-center space-x-2 sm:ml-4">
                                    <button
                                        onClick={handleClearAllFilters}
                                        className="text-sm text-error hover:text-error-dark font-semibold transition-colors duration-200 cursor-pointer bg-error-light px-3 py-1.5 rounded-md hover:bg-error/10"
                                    >
                                        <i className="fas fa-times mr-1"></i>
                                        Clear Filters
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Status counts sub-tab controls and stats card */}
                    <div className="mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-neutral-200">
                        <nav className="-mb-px flex space-x-6" aria-label="Status filters">
                            <button
                                onClick={() => {
                                    setActiveStatusTab('all');
                                    setCurrentPage(1);
                                }}
                                className={`${activeStatusTab === 'all'
                                    ? 'border-primary text-primary font-bold'
                                    : 'border-transparent text-neutral-500 hover:text-neutral-700 hover:border-neutral-300'
                                    } whitespace-nowrap py-3 px-1 border-b-2 font-medium text-sm flex items-center transition-all duration-200`}
                            >
                                All
                                <span className={`ml-2 py-0.5 px-2 rounded-full text-xs font-medium ${activeStatusTab === 'all' ? 'bg-primary/10 text-primary' : 'bg-neutral-100 text-neutral-600'}`}>
                                    {statusStats.all}
                                </span>
                            </button>
                            <button
                                onClick={() => {
                                    setActiveStatusTab('completed');
                                    setCurrentPage(1);
                                }}
                                className={`${activeStatusTab === 'completed'
                                    ? 'border-primary text-primary font-bold'
                                    : 'border-transparent text-neutral-500 hover:text-neutral-700 hover:border-neutral-300'
                                    } whitespace-nowrap py-3 px-1 border-b-2 font-medium text-sm flex items-center transition-all duration-200`}
                            >
                                Completed
                                <span className={`ml-2 py-0.5 px-2 rounded-full text-xs font-medium ${activeStatusTab === 'completed' ? 'bg-primary/10 text-primary' : 'bg-neutral-100 text-neutral-600'}`}>
                                    {statusStats.completed}
                                </span>
                            </button>
                            <button
                                onClick={() => {
                                    setActiveStatusTab('missed');
                                    setCurrentPage(1);
                                }}
                                className={`${activeStatusTab === 'missed'
                                    ? 'border-primary text-primary font-bold'
                                    : 'border-transparent text-neutral-500 hover:text-neutral-700 hover:border-neutral-300'
                                    } whitespace-nowrap py-3 px-1 border-b-2 font-medium text-sm flex items-center transition-all duration-200`}
                            >
                                Missed
                                <span className={`ml-2 py-0.5 px-2 rounded-full text-xs font-medium ${activeStatusTab === 'missed' ? 'bg-primary/10 text-primary' : 'bg-neutral-100 text-neutral-600'}`}>
                                    {statusStats.missed}
                                </span>
                            </button>
                        </nav>

                        <div className="flex items-center pb-2">
                            {(user?.role === 'administrator' || user?.role === 'organization' || hasPermission('export_calls')) && (
                                <button
                                    onClick={() => handleExportResults('csv')}
                                    className="text-sm text-info hover:text-info-dark font-medium transition-colors duration-200 cursor-pointer"
                                >
                                    <i className="fas fa-download mr-1"></i>
                                    Export Results
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Total calls statistic card consistent with Dashboard.tsx */}
                    <div className="mb-8">
                        <StatCard
                            title={`${activeStatusTab === 'all' ? 'Total' : activeStatusTab === 'completed' ? 'Completed' : 'Missed'} Calls (All Time)`}
                            value={activeStatusTab === 'all' ? statusStats.all : activeStatusTab === 'completed' ? statusStats.completed : statusStats.missed}
                            icon="fas fa-phone-alt"
                            color="primary"
                        />
                    </div>

                    {/* Main Table section */}
                    <div className="relative">
                        {tableLoading && (
                            <div className="absolute inset-0 bg-white/60 z-10 flex items-center justify-center rounded-lg">
                                <div className="flex items-center gap-2 text-primary font-medium">
                                    <i className="fas fa-spinner fa-spin"></i>
                                    Loading call logs...
                                </div>
                            </div>
                        )}

                        <div className="bg-background-secondary rounded-lg shadow-lg border">
                            <div className="px-6 py-4 border-b border-neutral-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
                                <div>
                                    <h2 className="text-lg font-semibold text-neutral-900">
                                        Call logs list
                                    </h2>
                                    <p className="text-sm text-neutral-500 mt-1">
                                        Showing {startIndex}-{endIndex} of total {totalCallsCount} calls
                                    </p>
                                </div>

                                <div className="flex items-center space-x-3 bg-primary/5 px-4 py-2 rounded-lg">
                                    <label className="text-sm font-semibold text-neutral-700 flex items-center gap-2">
                                        <i className="fas fa-list-ul text-primary"></i>
                                        Show:
                                    </label>
                                    <select
                                        value={callLimit}
                                        onChange={(e) => {
                                            const nextValue = Number(e.target.value);
                                            setCallLimit(nextValue);
                                            const nextSearchParams = withCallsPerPageInSearchParams(searchParams, nextValue);
                                            if (nextSearchParams.toString() !== searchParams.toString()) {
                                                setSearchParams(nextSearchParams, { replace: true });
                                            }
                                            setCurrentPage(1);
                                        }}
                                        className="px-4 py-1.5 bg-white border border-primary/30 rounded-lg text-sm font-medium text-neutral-800 shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all duration-200 hover:bg-primary/5 hover:border-primary/50 cursor-pointer"
                                    >
                                        <option value={10}>10 calls</option>
                                        <option value={20}>20 calls</option>
                                        <option value={50}>50 calls</option>
                                        <option value={100}>100 calls</option>
                                    </select>
                                </div>
                            </div>

                            {callLogs.length === 0 ? (
                                <div className="p-12 text-center">
                                    <div className="w-16 h-16 bg-neutral-200 rounded-full flex items-center justify-center mx-auto mb-4">
                                        <i className="fas fa-volume-mute text-2xl text-neutral-400"></i>
                                    </div>
                                    <h3 className="text-lg font-medium text-neutral-900 mb-2">No Calls Found</h3>
                                    <p className="text-neutral-600">No calling records matched your active filters.</p>
                                </div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="min-w-full divide-y divide-neutral-200">
                                        <thead className="bg-neutral-50">
                                            <tr>
                                                <th className="px-6 py-4 text-left text-[10px] font-bold text-neutral-500 uppercase tracking-widest border-b border-neutral-200">
                                                    Call Details
                                                </th>
                                                <th className="px-6 py-4 text-left text-[10px] font-bold text-neutral-500 uppercase tracking-widest border-b border-neutral-200">
                                                    Date
                                                </th>
                                                <th className="px-6 py-4 text-left text-[10px] font-bold text-neutral-500 uppercase tracking-widest border-b border-neutral-200">
                                                    Time
                                                </th>
                                                <th className="px-6 py-4 text-left text-[10px] font-bold text-neutral-500 uppercase tracking-widest border-b border-neutral-200">
                                                    Platform
                                                </th>
                                                <th className="px-6 py-4 text-left text-[10px] font-bold text-neutral-500 uppercase tracking-widest border-b border-neutral-200">
                                                    Direction
                                                </th>
                                                <th className="px-6 py-4 text-left text-[10px] font-bold text-neutral-500 uppercase tracking-widest border-b border-neutral-200">
                                                    Status
                                                </th>
                                                <th className="px-6 py-4 text-left text-[10px] font-bold text-neutral-500 uppercase tracking-widest border-b border-neutral-200">
                                                    Duration
                                                </th>
                                                <th className="px-6 py-4 text-left text-[10px] font-bold text-neutral-500 uppercase tracking-widest border-b border-neutral-200">
                                                    Agent
                                                </th>
                                                <th className="px-6 py-4 text-left text-[10px] font-bold text-neutral-500 uppercase tracking-widest border-b border-neutral-200">
                                                    Recording
                                                </th>
                                                <th className="px-6 py-4 text-left text-[10px] font-bold text-neutral-500 uppercase tracking-widest border-b border-neutral-200">
                                                    Actions
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody className="bg-white divide-y divide-neutral-200">
                                            {callLogs.map((call) => {
                                                const callTime = formatCallTime(call.call_start_time || call.created_at || '');
                                                return (
                                                    <tr
                                                        key={call.id}
                                                        className="hover:bg-neutral-50 cursor-pointer"
                                                        onClick={() => {
                                                            const path = `/calls/${call.id}`;
                                                            navigate(path);
                                                        }}
                                                    >
                                                        <td className="px-6 py-4 whitespace-nowrap">
                                                            <div className="flex items-center">
                                                                <i className="fas fa-phone text-primary-500 mr-4 text-base"></i>
                                                                <div>
                                                                    <div className="text-sm font-bold text-neutral-900 leading-tight">
                                                                        {call.caller_number} <span className="font-normal text-xs text-neutral-500">{call.call_type === 'outbound' ? '(Agent)' : '(Lead)'}</span>
                                                                    </div>
                                                                    <div className="text-xs text-neutral-400 mt-0.5 font-medium">
                                                                        — {call.called_number} <span className="font-normal text-xs">{call.call_type === 'outbound' ? '(Lead)' : '(Agent)'}</span>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </td>
                                                        <td className="px-6 py-4 whitespace-nowrap">
                                                            <div className="text-sm font-medium text-neutral-700">{callTime.date}</div>
                                                        </td>
                                                        <td className="px-6 py-4 whitespace-nowrap">
                                                            <div className="text-sm font-bold text-neutral-800">{callTime.time}</div>
                                                            <div className="text-[11px] text-neutral-400 font-medium">{callTime.relative}</div>
                                                        </td>
                                                        <td className="px-6 py-4 whitespace-nowrap">
                                                            <span className={`px-2 py-1 rounded text-xs font-bold ${
                                                                call.calling_platform === 'callerdesk'
                                                                    ? 'bg-primary-100 text-primary-700'
                                                                    : 'bg-info-light text-info-dark'
                                                            }`}>
                                                                {call.calling_platform === 'callerdesk' ? 'CallerDesk' : 'IVRWale'}
                                                            </span>
                                                        </td>
                                                        <td className="px-6 py-4 whitespace-nowrap">
                                                            <span className="text-sm font-semibold text-info-600">
                                                                {call.call_type === 'inbound' ? 'Inbound' : 'Outbound'}
                                                            </span>
                                                        </td>
                                                        <td className="px-6 py-4 whitespace-nowrap">
                                                            <div className="flex items-center">
                                                                <div className={`w-2 h-2 rounded-full mr-2 ${
                                                                    call.call_status === 'completed' || call.call_status === 'answered'
                                                                        ? 'bg-success'
                                                                        : call.call_status === 'missed'
                                                                            ? 'bg-error'
                                                                            : 'bg-warning'
                                                                }`} />
                                                                <span className={`text-sm font-medium ${
                                                                    call.call_status === 'completed' || call.call_status === 'answered'
                                                                        ? 'text-success-700'
                                                                        : call.call_status === 'missed'
                                                                            ? 'text-error-700'
                                                                            : 'text-warning-700'
                                                                }`}>
                                                                    {(call.call_status || '').toLowerCase()}
                                                                </span>
                                                            </div>
                                                        </td>
                                                        <td className="px-6 py-4 whitespace-nowrap">
                                                            <span className="text-sm font-bold text-[#15803d]">
                                                                {formatDuration(call.call_duration || 0)}
                                                            </span>
                                                        </td>
                                                        <td className="px-6 py-4 whitespace-nowrap text-sm font-bold text-neutral-900">
                                                            {call.tata_agent_name || call.users?.name || 'Unassigned'}
                                                        </td>
                                                        <td className="px-6 py-4 whitespace-nowrap">
                                                            {call.recording_url ? (
                                                                <button
                                                                    disabled={!call.call_duration || call.call_duration === 0}
                                                                    onClick={(e) => handlePlayAudio(e, call.id, call.recording_url!)}
                                                                    className={`transition-all duration-200 focus:outline-none ${
                                                                        (!call.call_duration || call.call_duration === 0)
                                                                            ? 'text-neutral-300 cursor-not-allowed'
                                                                            : playingAudioId === call.id
                                                                                ? 'text-primary scale-110'
                                                                                : 'text-[#22c55e] hover:scale-110'
                                                                    }`}
                                                                    title={(!call.call_duration || call.call_duration === 0) ? "No recording for 0s call" : playingAudioId === call.id ? "Pause" : "Play"}
                                                                >
                                                                    <i className={`fas ${playingAudioId === call.id ? 'fa-pause-circle' : 'fa-play-circle'} text-xl`}></i>
                                                                </button>
                                                            ) : (
                                                                <span className="text-neutral-300" title="No recording available">
                                                                    <i className="fas fa-volume-mute text-lg"></i>
                                                                </span>
                                                            )}
                                                        </td>
                                                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                                                            <button
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    navigate(`/calls/${call.id}`);
                                                                }}
                                                                className="text-primary hover:text-primary-dark font-semibold transition-colors duration-200 flex items-center gap-1"
                                                            >
                                                                <i className="fas fa-eye"></i>
                                                                View
                                                            </button>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            )}

                            {/* Pagination Controls */}
                            {totalPages > 1 && (
                                <div className="px-6 py-4 border-t border-neutral-200 flex items-center justify-between bg-white rounded-b-lg">
                                    <div className="flex-1 flex justify-between sm:hidden">
                                        <button
                                            onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                                            disabled={currentPage === 1}
                                            className="relative inline-flex items-center px-4 py-2 border border-neutral-300 text-sm font-medium rounded-md text-neutral-700 bg-white hover:bg-neutral-50 disabled:opacity-50 disabled:cursor-not-allowed"
                                        >
                                            Previous
                                        </button>
                                        <button
                                            onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                                            disabled={currentPage === totalPages}
                                            className="ml-3 relative inline-flex items-center px-4 py-2 border border-neutral-300 text-sm font-medium rounded-md text-neutral-700 bg-white hover:bg-neutral-50 disabled:opacity-50 disabled:cursor-not-allowed"
                                        >
                                            Next
                                        </button>
                                    </div>
                                    <div className="hidden sm:flex-1 sm:flex sm:items-center sm:justify-between">
                                        <div>
                                            <p className="text-sm text-neutral-700">
                                                Showing <span className="font-semibold">{startIndex}</span> to{' '}
                                                <span className="font-semibold">{endIndex}</span> of{' '}
                                                <span className="font-semibold">{totalCallsCount}</span> results
                                            </p>
                                        </div>
                                        <div>
                                            <nav className="relative z-0 inline-flex rounded-md shadow-sm -space-x-px" aria-label="Pagination">
                                                <button
                                                    onClick={() => setCurrentPage(1)}
                                                    disabled={currentPage === 1}
                                                    className="relative inline-flex items-center px-2 py-2 rounded-l-md border border-neutral-300 bg-white text-sm font-medium text-neutral-500 hover:bg-neutral-50 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                                                    title="First Page"
                                                >
                                                    <i className="fas fa-angle-double-left"></i>
                                                </button>
                                                <button
                                                    onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                                                    disabled={currentPage === 1}
                                                    className="relative inline-flex items-center px-3 py-2 border border-neutral-300 bg-white text-sm font-medium text-neutral-500 hover:bg-neutral-50 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                                                    title="Previous Page"
                                                >
                                                    <i className="fas fa-angle-left"></i>
                                                </button>
                                                <span className="relative inline-flex items-center px-4 py-2 border border-neutral-300 bg-primary/5 text-sm font-bold text-primary">
                                                    {currentPage} / {totalPages}
                                                </span>
                                                <button
                                                    onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                                                    disabled={currentPage === totalPages}
                                                    className="relative inline-flex items-center px-3 py-2 border border-neutral-300 bg-white text-sm font-medium text-neutral-500 hover:bg-neutral-50 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                                                    title="Next Page"
                                                >
                                                    <i className="fas fa-angle-right"></i>
                                                </button>
                                                <button
                                                    onClick={() => setCurrentPage(totalPages)}
                                                    disabled={currentPage === totalPages}
                                                    className="relative inline-flex items-center px-2 py-2 rounded-r-md border border-neutral-300 bg-white text-sm font-medium text-neutral-500 hover:bg-neutral-50 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                                                    title="Last Page"
                                                >
                                                    <i className="fas fa-angle-double-right"></i>
                                                </button>
                                            </nav>
                                        </div>
                                        </div>
                                    </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* Export Fields Selection Modal */}
            <FieldSelectionModal
                isOpen={showExportModal}
                onClose={() => setShowExportModal(false)}
                onExport={performExport}
                availableFields={CALL_EXPORT_FIELDS}
            />
            </div>
        
    );
}

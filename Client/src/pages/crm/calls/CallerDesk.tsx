import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '../../../lib/supabase';
import { useProfile } from '../../../hooks/useProfile';
import { useAuth } from '../../../components/layout/auth-context';
import { usePermissions } from '../../../components/layout/permissions-context';
import { useDebounce } from '../../../hooks/useDebounce';
import { buildPhoneVariants } from '../../../utils/phoneUtils';
import { getCallsPerPageFromSearchParams, withCallsPerPageInSearchParams } from '../../../utils/pagination';
import Swal from 'sweetalert2';
import ZohoStyleFilterPanel from '../../../components/filters/FilterSlidebar';
import StatCard from '../../../components/StatCards';
import type { ZohoFilterData, FieldFilter } from '../../../components/filters/FilterSlidebar';

import { formatCallTime } from '../../../utils/timeFormat';
import {
    countActiveZohoFilters,
    getSafeSessionItem,
    getSafeZohoFilters,
    removeSingleZohoFilterValue
} from '../../../utils/zohoFilters';
import { pageAgentsFromCallLogRows } from '../../../utils/pageAgentOptions';
import { FieldSelectionModal } from '../../../components/modals/FieldSelectionModal';
import { CALL_EXPORT_FIELDS, ExportUtils } from '../../../utils/exportUtils';
import { API_BASE_URL, getAuthHeaders } from '../../../api';
import { getTeamScopeUserIds, hasTeamVisibility } from '../../../utils/teamVisibility';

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
    users?: {
        name: string;
    } | null;
    [key: string]: unknown;
}

interface CallFilters {
    dateRange: {
        start: string;
        end: string;
    };
    callType: 'all' | 'inbound' | 'outbound';
    callStatus: 'all' | 'completed' | 'missed' | 'other';
    agentId: string;
    leadId: string;
    searchTerm: string;
}

export default function CallerDeskPage() {
    const { data: user, loading: profileLoading } = useProfile();
    const { isAuthenticated, loading: authLoading } = useAuth();
    const { hasPermission, permissions: userPermissions } = usePermissions();
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const [callLogs, setCallLogs] = useState<CallLog[]>([]);
    const [loading, setLoading] = useState(true);
    const [tableLoading, setTableLoading] = useState(false);
    const initialLoadDone = useRef(false);
    const [error, setError] = useState<string | null>(null);

    // Use view-specific entity type for filter storage
    const entityTypeForFilters = 'calls-caller-desk';

    // Filter and pagination state
    const [filters, setFilters] = useState<CallFilters>(() => {
        const defaultFilters: CallFilters = {
            dateRange: {
                start: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
                end: new Date().toISOString().split('T')[0]
            },
            callType: 'all',
            callStatus: 'all',
            agentId: '',
            leadId: '',
            searchTerm: ''
        };

        const saved = getSafeSessionItem(`${entityTypeForFilters}-filters`);
        if (saved) {
            try {
                const parsed = JSON.parse(saved);
                return {
                    ...defaultFilters,
                    ...parsed,
                    dateRange: {
                        ...defaultFilters.dateRange,
                        ...(parsed.dateRange || {})
                    }
                };
            } catch (e) {
                console.error('Failed to parse filters', e);
            }
        }
        return defaultFilters;
    });

    // Separate state for search input to allow instant UI update
    const [searchInput, setSearchInput] = useState('');

    // Debounce the search term so it only updates after user stops typing
    const debouncedSearchTerm = useDebounce(searchInput, 500);

    // Update the actual filter when debounced value changes
    useEffect(() => {
        setFilters(prev => {
            if (prev.searchTerm === debouncedSearchTerm) return prev;
            return { ...prev, searchTerm: debouncedSearchTerm };
        });
        setCurrentPage(1);
    }, [debouncedSearchTerm]);

    const [callLimit, setCallLimit] = useState(() => getCallsPerPageFromSearchParams(searchParams));
    const [currentPage, setCurrentPage] = useState(1);
    const [totalCallsCount, setTotalCallsCount] = useState(0);
    const [activeStatusTab, setActiveStatusTab] = useState<'all' | 'completed' | 'missed'>('all');
    const [statusStats, setStatusStats] = useState({
        all: 0,
        completed: 0,
        missed: 0
    });

    // Zoho-style filter state
    const [showZohoFilters, setShowZohoFilters] = useState(false);

    const [zohoFilters, setZohoFilters] = useState<ZohoFilterData | null>(() => {
        return getSafeZohoFilters(`${entityTypeForFilters}-zoho-filters`);
    });

    // Persist filters to sessionStorage
    useEffect(() => {
        sessionStorage.setItem(`${entityTypeForFilters}-filters`, JSON.stringify(filters));
    }, [filters]);

    useEffect(() => {
        if (zohoFilters) {
            sessionStorage.setItem(`${entityTypeForFilters}-zoho-filters`, JSON.stringify(zohoFilters));
        } else {
            sessionStorage.removeItem(`${entityTypeForFilters}-zoho-filters`);
        }
    }, [zohoFilters]);

    const [isFilterCollapsed] = useState(false);
    const [isFilterHovered, setIsFilterHovered] = useState(false);
    const [showExportModal, setShowExportModal] = useState(false);
    const [exportFormat, setExportFormat] = useState<'csv' | 'excel' | 'json'>('csv');

    // Audio Playback State
    const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
    const audioRef = useRef<HTMLAudioElement | null>(null);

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

            const audio = new Audio(url);
            audio.onended = () => {
                setPlayingAudioId(null);
                audioRef.current = null;
            };
            audio.onerror = () => {
                console.error('Error playing audio:', url);
                setPlayingAudioId(null);
                audioRef.current = null;
            };

            audioRef.current = audio;
            audio.play();
            setPlayingAudioId(callId);
        }
    };

    const loadAgents = useCallback(async () => {
        try {
            const organizationId = user?.organization_id || user?.id;
            if (!organizationId) return;

            let logsQuery = supabase
                .from('call_logs')
                .select('agent_id')
                .eq('organization_id', organizationId)
                .eq('calling_platform', 'callerdesk')
                .not('agent_id', 'is', null);

            if (user?.role !== 'administrator' && user?.role !== 'organization') {
                if (hasTeamVisibility(user)) {
                    logsQuery = logsQuery.in('agent_id', getTeamScopeUserIds(user));
                } else {
                    logsQuery = logsQuery.eq('agent_id', user?.id || '');
                }
            }

            const { data: callLogsData, error: callLogsError } = await logsQuery;

            if (callLogsError) {
                console.error('Error loading agent IDs from calls:', callLogsError);
                return;
            }

            const uniqueAgentIds = Array.from(
                new Set((callLogsData || []).map(call => call.agent_id).filter(Boolean))
            ) as string[];

            if (uniqueAgentIds.length === 0) {
                return;
            }

            const { error: agentsError } = await supabase
                .from('users')
                .select('id, name, phone')
                .in('id', uniqueAgentIds)
                .eq('role', 'agent')
                .order('name');

            if (agentsError) {
                console.error('Error loading agents:', agentsError);
            }
        } catch (err) {
            console.error('Error loading agents:', err);
        }
    }, [user]);

    const loadCallerDeskCalls = useCallback(async () => {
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
                .select('*', { count: 'exact' })
                .eq('organization_id', organizationId)
                .eq('calling_platform', 'callerdesk');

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

            // Apply date range filter
            if (filters.dateRange.start) {
                query = query.gte('created_at', filters.dateRange.start);
            }
            if (filters.dateRange.end) {
                query = query.lte('created_at', filters.dateRange.end + 'T23:59:59');
            }

            // Apply call type filter
            if (filters.callType !== 'all') {
                query = query.eq('call_type', filters.callType);
            }

            // Apply agent filter
            if (filters.agentId) {
                query = query.eq('agent_id', filters.agentId);
            }

            // Apply lead filter
            if (filters.leadId) {
                query = query.eq('lead_id', filters.leadId);
            }

            // Apply search term
            if (filters.searchTerm) {
                query = query.or(`caller_number.ilike.%${filters.searchTerm}%,called_number.ilike.%${filters.searchTerm}%,tata_agent_name.ilike.%${filters.searchTerm}%`);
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
            type CallData = { agent_id?: string; webhook_metadata?: { Status?: string; status?: string }; caller_number?: string; called_number?: string; smartflo_call_id?: string; call_type?: string; [key: string]: unknown };
            const validLogs = rawLogs.filter((call: CallData) => {
                if (!call.agent_id) return false;
                const wm = call.webhook_metadata;
                if (wm) {
                    if (!wm.Status && !wm.status) return false;
                }
                if (call.caller_number === '0' || call.called_number === '0') return false;
                return true;
            });

            setCallLogs(validLogs.map((call: CallData) => ({
                ...call,
                caller_number: call.caller_number || '',
                smartflo_call_id: call.smartflo_call_id || '',
                call_type: (call.call_type === 'outbound' ? 'outbound' : 'inbound') as 'inbound' | 'outbound'
            } as unknown as CallLog)));
            setTotalCallsCount(count || 0);
        } catch (err) {
            console.error('Error loading Caller Desk calls:', err);
            setError('Failed to load Caller Desk calls');
        } finally {
            setLoading(false);
            setTableLoading(false);
            initialLoadDone.current = true;
        }
    }, [user, filters, callLimit, currentPage, zohoFilters, activeStatusTab]);

    const loadStatusStats = useCallback(async () => {
        try {
            const organizationId = user?.organization_id || user?.id;
            if (!organizationId) return;

            const fetchStats = async (status: string) => {
                const response = await fetch(`${API_BASE_URL}/api/call-logs/stats?organizationId=${organizationId}&callingPlatform=callerdesk&callStatus=${status}`, {
                    headers: getAuthHeaders()
                });
                if (!response.ok) throw new Error(`Failed to fetch ${status} stats`);
                const data = await response.json();
                return data.count || 0;
            };

            const [allCount, completedCount, missedCount] = await Promise.all([
                fetchStats('completed,answered,missed'),
                fetchStats('completed,answered'),
                fetchStats('missed')
            ]);

            setStatusStats({
                all: allCount,
                completed: completedCount,
                missed: missedCount
            });
        } catch (err) {
            console.error('Error loading status stats:', err);
        }
    }, [user]);

    useEffect(() => {
        if (authLoading || profileLoading) return;

        if (!isAuthenticated) {
            navigate('/login');
            return;
        }

        if (user?.organization_token || user?.organization_token_inherited) {
            loadCallerDeskCalls();
            loadStatusStats();
        } else {
            setError('Organization token not found');
            setLoading(false);
        }
    }, [user, isAuthenticated, authLoading, profileLoading, navigate, loadCallerDeskCalls, loadStatusStats]);

    // Load agents when component mounts
    useEffect(() => {
        if (user?.organization_id || user?.id) {
            loadAgents();
        }
    }, [user?.organization_id, user?.id, loadAgents]);

    // Reload data whenever filters change
    useEffect(() => {
        if ((user?.organization_token || user?.organization_token_inherited) && isAuthenticated) {
            loadCallerDeskCalls();
            loadStatusStats();
        }
    }, [filters, callLimit, currentPage, user?.organization_token, user?.organization_token_inherited, isAuthenticated, zohoFilters, loadCallerDeskCalls, loadStatusStats, activeStatusTab]);

    const formatDuration = (seconds: number | null): string => {
        if (!seconds || seconds === 0) return '0s';
        const minutes = Math.floor(seconds / 60);
        const remainingSeconds = seconds % 60;
        return minutes > 0 ? `${minutes}m ${remainingSeconds}s` : `${remainingSeconds}s`;
    };

    const resetFilters = () => {
        setFilters({
            dateRange: {
                start: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
                end: new Date().toISOString().split('T')[0]
            },
            callType: 'all',
            callStatus: 'all',
            agentId: '',
            leadId: '',
            searchTerm: ''
        });
        setCurrentPage(1);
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
        setFilters(prev => ({ ...prev, searchTerm: '' }));
        try {
            localStorage.removeItem(`filters-${entityTypeForFilters}`);
        } catch (error) {
            console.error('Failed to clear Zoho filters from localStorage:', error);
        }
        setCurrentPage(1);
    }, [entityTypeForFilters]);

    const handleClearAllFilters = () => {
        resetFilters();
        handleClearZohoFilters();
    };

    const handleExportFilteredResults = async (format: 'csv' | 'excel' | 'json') => {
        setExportFormat(format);
        setShowExportModal(true);
    };

    const handlePerformExport = async (selectedFields: string[]) => {
        try {
            if (callLogs.length === 0) {
                await Swal.fire({
                    title: 'No Results',
                    text: 'There are no calls matching the current filters to export.',
                    icon: 'info',
                    confirmButtonText: 'OK'
                });
                return;
            }

            const filename = `caller_desk_calls_${new Date().toISOString().split('T')[0]}`;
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
                text: 'Failed to export filtered results. Please try again.',
                icon: 'error',
                confirmButtonText: 'OK'
            });
        }
    };

    // Count active Zoho filters
    const activeZohoFiltersCount = zohoFilters ? countActiveZohoFilters(zohoFilters) : 0;

    const pageAgentOptions = useMemo(
        () => pageAgentsFromCallLogRows(callLogs),
        [callLogs]
    );

    // Get detailed active filter information for display
    type FilterKind = 'search' | 'call_type' | 'agent' | 'lead' | 'zoho'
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

        if (filters.searchTerm && filters.searchTerm.trim()) {
            filterDetails.push({
                key: 'search',
                kind: 'search',
                name: 'Search',
                subFilters: [filters.searchTerm.trim()],
                rawSubFilters: [filters.searchTerm.trim()],
            });
        }

        if (filters.callType !== 'all') {
            filterDetails.push({
                key: 'call_type',
                kind: 'call_type',
                name: 'Call Type',
                subFilters: [filters.callType],
                rawSubFilters: [filters.callType],
            });
        }

        if (filters.agentId) {
            filterDetails.push({
                key: 'agent',
                kind: 'agent',
                name: 'Agent',
                subFilters: [filters.agentId],
                rawSubFilters: [filters.agentId],
            });
        }

        if (filters.leadId) {
            filterDetails.push({
                key: 'lead',
                kind: 'lead',
                name: 'Lead',
                subFilters: [filters.leadId],
                rawSubFilters: [filters.leadId],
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
                        // Use displayValues if available (for mapped IDs like managers/agents)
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
    }, [filters.searchTerm, filters.callType, filters.agentId, filters.leadId, zohoFilters]);

    const activeFilterNames = useMemo(() => {
        return activeFilterDetails.map(f => f.name);
    }, [activeFilterDetails]);

    const handleRemoveSingleFilter = (filter: FilterDetail, rawValue?: string) => {
        if (filter.kind === 'search') {
            setSearchInput('');
            setFilters(prev => ({ ...prev, searchTerm: '' }));
            setCurrentPage(1);
            return;
        }
        if (filter.kind === 'call_type') {
            setFilters(prev => ({ ...prev, callType: 'all' }));
            setCurrentPage(1);
            return;
        }
        if (filter.kind === 'agent') {
            setFilters(prev => ({ ...prev, agentId: '' }));
            setCurrentPage(1);
            return;
        }
        if (filter.kind === 'lead') {
            setFilters(prev => ({ ...prev, leadId: '' }));
            setCurrentPage(1);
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

            // Sync to Zoho filter storage so sidebar also stays updated
            if (next) {
                localStorage.setItem(`filters-${entityTypeForFilters}`, JSON.stringify({ fieldFilters: next.fieldFilters }));
            } else {
                localStorage.removeItem(`filters-${entityTypeForFilters}`);
            }

            return next;
        });
        setCurrentPage(1);
    };

    // Pagination functions
    const goToFirstPage = () => setCurrentPage(1);
    const goToPreviousPage = () => setCurrentPage(prev => Math.max(1, prev - 1));
    const goToNextPage = () => setCurrentPage(prev => Math.min(totalPages, prev + 1));
    const goToLastPage = () => setCurrentPage(totalPages);

    // Calculate pagination info
    const totalPages = Math.ceil(totalCallsCount / callLimit);
    const startIndex = (currentPage - 1) * callLimit;
    const endIndex = Math.min(currentPage * callLimit, totalCallsCount);

    if (profileLoading || authLoading || loading) {
        return (
            <div className="mx-auto w-full max-w-7xl">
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

            <div
                className={`flex-shrink-0 overflow-hidden border-r border-neutral-200 shadow-2xl rounded-r-lg transition-all duration-500 ease-in-out relative z-[60] ${showZohoFilters ? ((isFilterCollapsed && !isFilterHovered) ? 'w-20 mr-5 opacity-100' : 'w-80 mr-5 opacity-100') : 'w-0 mr-0 opacity-0'}`}
                onMouseEnter={() => setIsFilterHovered(true)}
                onMouseLeave={() => setIsFilterHovered(false)}
            >
                <ZohoStyleFilterPanel
                    entityType={entityTypeForFilters as 'calls-caller-desk'}
                    userRole={user?.role || 'agent'}
                    userId={user?.id || ''}
                    organizationId={user?.organization_id || user?.id}
                    onApplyFilters={handleApplyZohoFilters}
                    onClearFilters={handleClearZohoFilters}
                    activeFilterCount={activeZohoFiltersCount}
                    isCollapsed={isFilterCollapsed && !isFilterHovered}
                    onClose={() => setShowZohoFilters(false)}
                    hiddenFilterIds={['calling_platform']}
                    userPermissions={userPermissions}
                    pageAgentOptions={pageAgentOptions}
                />
            </div>
            <div className="flex-1 overflow-y-auto bg-neutral-50 px-8 py-8 transition-all duration-300">
                <div className="mx-auto w-full max-w-7xl space-y-6">
                    {error && (
                        <div className="bg-error/10 border border-error/20 rounded-lg p-4 mb-6">
                            <div className="flex items-center">
                                <i className="fas fa-exclamation-triangle text-error mr-2"></i>
                                <span className="text-error font-medium">Error: {error}</span>
                            </div>
                        </div>
                    )}

                    {/* Header */}
                    <div className="mb-8">
                        <div className="flex flex-col gap-2">
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                                <div className="flex items-center">
                                    <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                                        <i className="fas fa-headset text-white text-xl"></i>
                                    </div>
                                    <h1 className="text-4xl font-bold text-neutral-800">Caller Desk</h1>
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

                                    <div className="relative group">
                                        <button
                                            data-filter-toggle="true"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setShowZohoFilters(!showZohoFilters);
                                            }}
                                            className={`inline-flex items-center px-4 py-2.5 text-sm font-semibold rounded-lg transition-all duration-200 ${showZohoFilters
                                                ? 'bg-primary text-white border-2 border-primary shadow-md'
                                                : 'bg-white text-primary border-2 border-primary hover:bg-primary-50 shadow-sm hover:shadow'
                                                } relative`}
                                        >
                                            <i className={`fas fa-filter mr-2 ${showZohoFilters ? 'text-white' : 'text-primary'}`} data-filter-toggle="true"></i>
                                            <span data-filter-toggle="true">
                                                {showZohoFilters ? 'Hide Filters' : 'Show Filters'}
                                            </span>
                                            {activeZohoFiltersCount > 0 && (
                                                <span
                                                    data-filter-toggle="true"
                                                    className={`ml-2 text-xs px-2 py-1 rounded-full font-bold ${showZohoFilters ? 'bg-white/20 text-white' : 'bg-primary/10 text-primary'}`}>
                                                    {activeZohoFiltersCount}
                                                </span>
                                            )}
                                        </button>
                                    </div>
                                </div>
                            </div>

                            <p className="text-neutral-600 text-lg">
                                View and manage all Caller Desk calls
                            </p>
                        </div>
                    </div>


                    {(activeZohoFiltersCount > 0 || filters.searchTerm || filters.callType !== 'all' || filters.agentId || filters.leadId) && (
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
                                                Showing {totalCallsCount} Caller Desk calls (30 Days)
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
                                                                <span className={`ml-1 px-1.5 py-0.5 rounded text-[10px] ${filter.operator === 'include'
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
                                    {(user?.role === 'administrator' || user?.role === 'organization' || hasPermission('export_calls')) && (
                                        <button
                                            onClick={() => handleExportFilteredResults('csv')}
                                            className="text-sm text-info hover:text-info-dark font-medium transition-colors duration-200 cursor-pointer"
                                        >
                                            <i className="fas fa-download mr-1"></i>
                                            Export Results
                                        </button>
                                    )}
                                    <button
                                        data-filter-toggle="true"
                                        onMouseDown={(e) => e.stopPropagation()}
                                        onMouseUp={(e) => e.stopPropagation()}
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setShowZohoFilters(true);
                                        }}
                                        className="text-sm text-primary hover:text-primary-dark font-semibold transition-colors duration-200 cursor-pointer bg-primary/10 px-3 py-1.5 rounded-md hover:bg-primary/20"
                                    >
                                        <i className="fas fa-edit mr-1" data-filter-toggle="true"></i>
                                        <span data-filter-toggle="true">Edit Filters</span>
                                    </button>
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


                    <div className="mb-4">
                        <div className="border-b border-neutral-200">
                            <nav className="-mb-px flex space-x-8" aria-label="Tabs">
                                <button
                                    onClick={() => setActiveStatusTab('all')}
                                    className={`${activeStatusTab === 'all'
                                        ? 'border-primary text-primary'
                                        : 'border-transparent text-neutral-500 hover:text-neutral-700 hover:border-neutral-300'
                                        } whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm flex items-center transition-all duration-200`}
                                >
                                    <i className="fas fa-list mr-2"></i>
                                    All Caller Desk
                                    <span className={`ml-2 py-0.5 px-2.5 rounded-full text-xs font-medium ${activeStatusTab === 'all' ? 'bg-primary/10 text-primary' : 'bg-neutral-100 text-neutral-600'}`}>
                                        {statusStats.all}
                                    </span>
                                </button>
                                <button
                                    onClick={() => setActiveStatusTab('completed')}
                                    className={`${activeStatusTab === 'completed'
                                        ? 'border-primary text-primary'
                                        : 'border-transparent text-neutral-500 hover:text-neutral-700 hover:border-neutral-300'
                                        } whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm flex items-center transition-all duration-200`}
                                >
                                    <i className="fas fa-check-circle mr-2"></i>
                                    Completed
                                    <span className={`ml-2 py-0.5 px-2.5 rounded-full text-xs font-medium ${activeStatusTab === 'completed' ? 'bg-primary/10 text-primary' : 'bg-neutral-100 text-neutral-600'}`}>
                                        {statusStats.completed}
                                    </span>
                                </button>
                                <button
                                    onClick={() => setActiveStatusTab('missed')}
                                    className={`${activeStatusTab === 'missed'
                                        ? 'border-primary text-primary'
                                        : 'border-transparent text-neutral-500 hover:text-neutral-700 hover:border-neutral-300'
                                        } whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm flex items-center transition-all duration-200`}
                                >
                                    <i className="fas fa-phone-slash mr-2"></i>
                                    Missed
                                    <span className={`ml-2 py-0.5 px-2.5 rounded-full text-xs font-medium ${activeStatusTab === 'missed' ? 'bg-primary/10 text-primary' : 'bg-neutral-100 text-neutral-600'}`}>
                                        {statusStats.missed}
                                    </span>
                                </button>
                            </nav>
                        </div>
                    </div>


                    <div className="grid grid-cols-1 md:grid-cols-1 lg:grid-cols-1 gap-6 mb-8">
                        <StatCard
                            title={`${activeStatusTab === 'all' ? 'Total' : activeStatusTab === 'completed' ? 'Completed' : 'Missed'} Caller Desk Calls (All Time)`}
                            value={activeStatusTab === 'all' ? statusStats.all : activeStatusTab === 'completed' ? statusStats.completed : statusStats.missed}
                            icon="fas fa-headset"
                            color="primary"
                            minimal={true}
                        />
                    </div>

                    <div className="grid grid-cols-1 gap-8">

                        <div className="relative">
                            {tableLoading && (
                                <div className="absolute inset-0 bg-white/60 z-10 flex items-center justify-center rounded-lg">
                                    <div className="flex items-center gap-2 text-primary font-medium">
                                        <i className="fas fa-spinner fa-spin"></i>
                                        Loading calls...
                                    </div>
                                </div>
                            )}
                            <div className="bg-background-secondary rounded-lg shadow-lg border">
                                <div className="px-6 py-4 border-b border-neutral-200">
                                    <div className="flex justify-between items-center">
                                        <div>
                                            <h2 className="text-lg font-semibold text-neutral-900">Caller Desk Calls (30 Days)</h2>
                                            <p className="text-sm text-neutral-500 mt-1">
                                                View {startIndex}-{endIndex} of total {totalCallsCount} calls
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
                                </div>

                                {callLogs.length === 0 ? (
                                    <div className="p-8 text-center">
                                        <div className="w-16 h-16 bg-neutral-200 rounded-full flex items-center justify-center mx-auto mb-4">
                                            <i className="fas fa-headset text-2xl text-neutral-400"></i>
                                        </div>
                                        <h3 className="text-lg font-medium text-neutral-900 mb-2">No Caller Desk Calls</h3>
                                        <p className="text-neutral-600">No Caller Desk calls found for the selected filters.</p>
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
                                                                if (user?.role === 'agent') {
                                                                    navigate(`/agent/calls/${call.id}`);
                                                                } else if (user?.role === 'manager') {
                                                                    navigate(`/manager/calls/${call.id}`);
                                                                } else if (user?.role === 'organization') {
                                                                    navigate(`/organization/calls/${call.id}`);
                                                                } else {
                                                                    navigate(`/calls/${call.id}`);
                                                                }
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
                                                                <span className="text-sm font-semibold text-info-600">
                                                                    {call.call_type === 'inbound' ? 'Inbound' : 'Outbound'}
                                                                </span>
                                                            </td>
                                                            <td className="px-6 py-4 whitespace-nowrap">
                                                                <div className="flex items-center">
                                                                    <div className={`w-2 h-2 rounded-full mr-2 ${call.call_status === 'completed' || call.call_status === 'answered'
                                                                        ? 'bg-success'
                                                                        : call.call_status === 'missed'
                                                                            ? 'bg-error'
                                                                            : 'bg-warning'
                                                                        }`} />
                                                                    <span className={`text-sm font-medium ${call.call_status === 'completed' || call.call_status === 'answered'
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
                                                                        className={`transition-all duration-200 focus:outline-none ${(!call.call_duration || call.call_duration === 0)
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
                                                                        if (user?.role === 'agent') {
                                                                            navigate(`/agent/calls/${call.id}`);
                                                                        } else if (user?.role === 'manager') {
                                                                            navigate(`/manager/calls/${call.id}`);
                                                                        } else if (user?.role === 'organization') {
                                                                            navigate(`/organization/calls/${call.id}`);
                                                                        } else {
                                                                            navigate(`/calls/${call.id}`);
                                                                        }
                                                                    }}
                                                                    className="text-primary-600 hover:text-primary-800 transition-colors duration-200 flex items-center font-bold text-xs"
                                                                >
                                                                    <i className="fas fa-eye mr-1.5 text-primary-500"></i>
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


                                {totalCallsCount > 0 && (
                                    <div className="px-6 py-4 border-t border-neutral-200 bg-white rounded-b-lg">
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-2">
                                                <button
                                                    onClick={goToFirstPage}
                                                    disabled={currentPage === 1}
                                                    className="px-3 py-1 text-sm border border-neutral-300 rounded bg-neutral-100 text-neutral-900 hover:bg-neutral-200 disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-200"
                                                >
                                                    <i className="fas fa-angle-double-left"></i> First
                                                </button>
                                                <button
                                                    onClick={goToPreviousPage}
                                                    disabled={currentPage === 1}
                                                    className="px-3 py-1 text-sm border border-neutral-300 rounded bg-neutral-100 text-neutral-900 hover:bg-neutral-200 disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-200"
                                                >
                                                    <i className="fas fa-angle-left"></i> Previous
                                                </button>
                                            </div>

                                            <span className="px-4 py-1 text-sm text-neutral-900">
                                                Page {currentPage} of {totalPages}
                                            </span>

                                            <div className="flex items-center gap-2">
                                                <button
                                                    onClick={goToNextPage}
                                                    disabled={currentPage === totalPages}
                                                    className="px-3 py-1 text-sm border border-neutral-300 rounded bg-white text-neutral-900 hover:bg-neutral-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-200"
                                                >
                                                    Next <i className="fas fa-angle-right"></i>
                                                </button>
                                                <button
                                                    onClick={goToLastPage}
                                                    disabled={currentPage === totalPages}
                                                    className="px-3 py-1 text-sm border border-neutral-300 rounded bg-white text-neutral-900 hover:bg-neutral-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-200"
                                                >
                                                    Last <i className="fas fa-angle-double-right"></i>
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                    <FieldSelectionModal
                        isOpen={showExportModal}
                        onClose={() => setShowExportModal(false)}
                        onExport={handlePerformExport}
                        availableFields={CALL_EXPORT_FIELDS}
                        title="Export Caller Desk Calls"
                    />
                </div>
            </div>
        </div>
    );
}

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { supabase } from '@core/supabase/client';
import { useProfile } from '@shared/hooks/useProfile';
import { useAuth } from '@core/auth/auth-context';
import { usePermissions } from '@core/auth/permissions-context';

import type { TataTeleCallLog, TataTeleAgent } from '@crm/calls/api/tata-tele-api';
import CallOutcomeUpdate from './CallOutcomeUpdate';
import CallReviewModal from './CallReviewModal';
import { formatCallTime } from '@crm/calls/utils/timeFormat';
import Swal from 'sweetalert2';
import ZohoStyleFilterPanel from '@shared/components/filters/FilterSlidebar';
import type { ZohoFilterData, FieldFilter } from '@shared/components/filters/FilterSlidebar';
import { buildPhoneVariants } from '@shared/utils/phoneUtils';
import Loader from '@shared/components/Loader';
import { getCallsPerPageFromSearchParams, withCallsPerPageInSearchParams } from '@shared/utils/pagination';
import { useFilterClearGuard } from '@shared/hooks/useUnsavedChangesPrompt';
import {
  countActiveZohoFilters,
  getSafeSessionItem,
  getSafeZohoFilters,
  removeSingleZohoFilterValue
} from '@shared/utils/zohoFilters';
import { pageAgentsFromCallLogRows } from '@shared/utils/pageAgentOptions';
import TaskWidget from '@crm/activities/components/TaskWidget';
import StatCard from '@shared/components/StatCards';
import { CallLogService } from '@crm/calls/api/callLogService';
import { fetchVisibleTeamUsers, hasTeamVisibility } from '@shared/utils/teamVisibility';

interface CallManagementProps {
  organizationToken?: string;
}

interface CallFilters {
  dateRange: {
    start: string;
    end: string;
  };
  callType: 'all' | 'inbound' | 'outbound';
  callStatus: 'all' | 'completed' | 'missed' | 'failed' | 'no_answer' | 'other';
  agentId: string;
  leadId: string;
  searchTerm: string;
}

interface CallStats {
  totalCalls: number;
  availableAgents: number;
  completedCalls: number;
  missedCalls: number;
  otherCalls: number;
  allTimeTotalCalls: number;
  callsByDay: { [key: string]: number };
  callsByAgent: { [key: string]: number };
  tataTeleCalls: number;
  callerDeskCalls: number;
}

// Minimal shape used for statistics aggregation
type CallLogStatsRow = {
  call_status: string | null;
  call_duration: number | null;
  created_at: string;
  users?: { name?: string } | null;
};

interface CallLogQueryResult {
  id: string;
  organization_id: string;
  lead_id: string | null;
  agent_id: string | null;
  smartflo_call_id: string;
  call_type: string;
  caller_number: string | null;
  called_number: string | null;
  call_status: string;
  call_duration: number | null;
  call_start_time: string | null;
  call_end_time: string | null;
  call_outcome: string | null;
  calling_platform: string | null;
  created_at: string;
  recording_url: string | null;
  notes: string | null;
  tata_agent_id: string | null;
  tata_agent_name: string | null;
  tata_agent_number: string | null;
  users: { id: string; name: string; phone: string } | null;
  leads: { id: string; full_name: string; phone: string; email: string } | null;
  [key: string]: unknown;
}

export default function CallManagement({ organizationToken }: CallManagementProps) {
  const { data: user, loading: profileLoading } = useProfile();
  const { isAuthenticated, loading: authLoading } = useAuth();
  const { hasPermission, permissions: userPermissions } = usePermissions();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams()
  const [callLogs, setCallLogs] = useState<TataTeleCallLog[]>([]);
  const [availableAgents, setAvailableAgents] = useState<TataTeleAgent[]>([]);
  const [allAgents, setAllAgents] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [tableLoading, setTableLoading] = useState(false);
  const initialLoadDone = useRef(false);

  // Drag and drop states for metrics cards
  const [cardOrder, setCardOrder] = useState<string[]>(['total-calls', 'other-calls', 'missed-calls', 'available-agents']);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  // Load card order from localStorage or default on user role load
  useEffect(() => {
    if (user?.role) {
      const savedOrder = localStorage.getItem(`call_history_metrics_order_${user.role}`);
      if (savedOrder) {
        try {
          const parsed = JSON.parse(savedOrder);
          const defaultOrder = ['total-calls', 'other-calls', 'missed-calls', 'available-agents'];
          if (Array.isArray(parsed) && parsed.length === defaultOrder.length) {
            const hasSameKeys = parsed.every(key => defaultOrder.includes(key));
            if (hasSameKeys) {
              setCardOrder(parsed);
              return;
            }
          }
        } catch (e) {
          console.error('Error loading call history metrics card order:', e);
        }
      }
      setCardOrder(['total-calls', 'other-calls', 'missed-calls', 'available-agents']);
    }
  }, [user?.role]);

  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', index.toString());
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === index) return;
    if (dragOverIndex !== index) {
      setDragOverIndex(index);
    }
  };

  const handleDrop = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (draggedIndex === null) return;

    const newOrder = [...cardOrder];
    const draggedKey = newOrder[draggedIndex];
    
    newOrder.splice(draggedIndex, 1);
    newOrder.splice(index, 0, draggedKey);

    setCardOrder(newOrder);
    if (user?.role) {
      localStorage.setItem(`call_history_metrics_order_${user.role}`, JSON.stringify(newOrder));
    }

    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const [error, setError] = useState<string | null>(null);
  const [selectedCall, setSelectedCall] = useState<TataTeleCallLog | null>(null);
  const [showOutcomeModal, setShowOutcomeModal] = useState(false);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const handlePlayAudio = (e: React.MouseEvent, callId: string, url: string) => {
    e.stopPropagation();

    if (!url) {
      Swal.fire({
        title: 'Error',
        text: 'No recording URL available.',
        icon: 'error',
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 3000
      });
      return;
    }

    // Normalize URL
    const normalizedUrl = url.startsWith('//') ? `https:${url}` : url;
    const finalUrl = normalizedUrl.trim();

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

      const audio = new Audio(finalUrl);

      audio.onended = () => {
        setPlayingAudioId(null);
        audioRef.current = null;
      };

      audio.onerror = () => {
        console.error('Playback failed for URL:', finalUrl);
        setPlayingAudioId(null);
        audioRef.current = null;

        Swal.fire({
          title: 'Playback Error',
          text: 'Could not play the recording. The browser could not load the source.',
          icon: 'error',
          showCancelButton: true,
          confirmButtonText: 'Open in new tab',
          cancelButtonText: 'Close',
          confirmButtonColor: 'var(--color-primary)',
        }).then((result) => {
          if (result.isConfirmed) {
            window.open(finalUrl, '_blank');
          }
        });
      };

      audio.play().catch(err => {
        console.error('Error playing audio:', err);
        // Only show error for major browser blocks
        if (err.name !== 'PauseIterationError' && err.name !== 'AbortError') {
          setPlayingAudioId(null);
          audioRef.current = null;
        }
      });

      audioRef.current = audio;
      setPlayingAudioId(callId);
    }
  };

  // Fetch all agents for mapping IDs to names in filters
  useEffect(() => {
    const fetchAllAgents = async () => {
      if (!user?.organization_id && !user?.id) return;

      const { data } = await supabase
        .from('users')
        .select('id, name')
        .eq('organization_id', user.organization_id || user.id)
        .eq('role', 'agent');

      if (data) {
        setAllAgents(data.map(a => ({ id: a.id, name: a.name || 'Unknown Agent' })));
      }
    };

    fetchAllAgents();
  }, [user]);

  // Enhanced state for filtering and stats
  const entityTypeForFilters = 'calls-all';

  const [filters, setFilters] = useState<CallFilters>(() => {
    const defaultFilters: CallFilters = {
      dateRange: {
        start: '',
        end: ''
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
        // Merge with defaults to ensure structure
        return {
          ...defaultFilters,
          ...parsed,
          // Ensure nested objects like dateRange are also merged if partial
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

  const [stats, setStats] = useState<CallStats>({
    totalCalls: 0,
    availableAgents: 0,
    completedCalls: 0,
    missedCalls: 0,
    otherCalls: 0,
    tataTeleCalls: 0,
    callerDeskCalls: 0,
    allTimeTotalCalls: 0,
    callsByDay: {},
    callsByAgent: {}
  });
  const [showFilters, _setShowFilters] = useState(false);
  const [callLimit, setCallLimit] = useState(() => getCallsPerPageFromSearchParams(searchParams))
  const [currentPage, setCurrentPage] = useState(1);
  const [totalCallsCount, setTotalCallsCount] = useState(0);
  const [showAvailableAgents, setShowAvailableAgents] = useState(false);
  const [activePlatformTab, setActivePlatformTab] = useState<'all' | 'tata_tele' | 'callerdesk'>(() => {
    const platformParam = searchParams.get('platform');
    if (platformParam === 'tata_tele' || platformParam === 'callerdesk') return platformParam;
    return 'callerdesk';
  });

  // Zoho-style filter state
  const [showZohoFilters, setShowZohoFilters] = useState(false);
  const [zohoFilters, setZohoFilters] = useState<ZohoFilterData | null>(() => {
    return getSafeZohoFilters(`${entityTypeForFilters}-zoho-filters`);
  });
  const [isFilterCollapsed] = useState(false);
  const [isFilterHovered, setIsFilterHovered] = useState(false);

  // Use view-specific entity type for filter storage

  // Local search input state (doesn't trigger fetch)
  const [searchInput, setSearchInput] = useState(() => filters.searchTerm || '');

  // State for active card highlighting
  const [activeCard, setActiveCard] = useState<string | null>(null);

  // Get organization token - inherit from organization if user doesn't have one
  const orgToken = organizationToken || user?.organization_token || user?.organization_token_inherited;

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

  // Sync activePlatformTab when URL platform param changes (e.g. sidebar navigation)
  useEffect(() => {
    const platformParam = searchParams.get('platform');
    if (platformParam === 'tata_tele' || platformParam === 'callerdesk') {
      setActivePlatformTab(platformParam);
    } else if (!platformParam) {
      setActivePlatformTab('callerdesk');
    }
  }, [searchParams]);

  const loadCallDataFromDatabase = useCallback(async () => {
    try {
      // Strict organizationId derivation
      let organizationId = user?.organization_id;

      // Administrators and Organizations can use their own ID as organizationId
      if (!organizationId && (user?.role === 'administrator' || user?.role === 'organization')) {
        organizationId = user?.id;
      }

      if (!organizationId) {
        console.warn('CallManagement: No organizationId found for user');
        setCallLogs([]);
        setAvailableAgents([]);
        setTotalCallsCount(0);
        return;
      }

      // Build query with filters
      let query = supabase
        .from('call_logs')
        .select(`
          *,
          leads!left(id, full_name, phone, email),
          users!call_logs_agent_id_fkey(id, name, phone)
        `, { count: 'exact' })
        .eq('organization_id', organizationId);

      // Apply role-based filtering
      if (user?.role !== 'organization' && user?.role !== 'administrator') {
        if (hasTeamVisibility(user) && user) {
          const teamAgents = await fetchVisibleTeamUsers(user, 'id, phone');
          const viewer = user;

          if (teamAgents.length > 0) {
            const agentIds = teamAgents.map((a) => a.id);
            const orParts: string[] = [];

            agentIds.forEach((agentId) => {
              orParts.push(`agent_id.eq.${agentId}`);
            });
            orParts.push(`agent_id.eq.${viewer.id}`);

            teamAgents.forEach((agent) => {
              const variants = buildPhoneVariants(agent.phone);
              variants.forEach((v) => {
                orParts.push(`caller_number.ilike.%${v}%`);
                orParts.push(`called_number.ilike.%${v}%`);
              });
            });

            const selfVariants = buildPhoneVariants(viewer.phone);
            selfVariants.forEach((v) => {
              orParts.push(`caller_number.ilike.%${v}%`);
              orParts.push(`called_number.ilike.%${v}%`);
            });

            if (orParts.length > 0) {
              query = query.or(orParts.join(','));
            }
          } else {
            query = query.eq('id', 'no-matching-calls-team-empty');
          }
        } else if (user?.role === 'agent') {
        // Agent: Show only calls where their phone number (in any common format)
        // matches caller_number or called_number, OR agent_id matches.
        const variants = buildPhoneVariants(user.phone);

        if (variants.length > 0) {
          const orParts: string[] = [];
          variants.forEach((v) => {
            orParts.push(`caller_number.ilike.%${v}%`);
            orParts.push(`called_number.ilike.%${v}%`);
          });
          orParts.push(`agent_id.eq.${user.id}`);
          query = query.or(orParts.join(','));
        } else {
          // If no phone, only show calls where agent_id matches
          query = query.eq('agent_id', user.id);
        }
        }
      }
      // Organization role: See all calls (no additional filter needed)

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

      // Apply call status filter
      if (filters.callStatus !== 'all') {
        if (filters.callStatus === 'completed') {
          // Include both 'completed' and 'answered' status for completed filter
          query = query.in('call_status', ['completed', 'answered']);
        } else if (filters.callStatus === 'other') {
          // Other = everything except completed/answered/missed
          query = query.not('call_status', 'in', '("completed","answered","missed")');
        } else {
          query = query.eq('call_status', filters.callStatus);
        }
      }

      // Apply agent filter
      if (filters.agentId) {
        query = query.eq('agent_id', filters.agentId);
      }

      // Apply lead filter
      if (filters.leadId) {
        query = query.eq('lead_id', filters.leadId);
      }

      if (filters.searchTerm) {
        query = query.or(`caller_number.ilike.%${filters.searchTerm}%,called_number.ilike.%${filters.searchTerm}%`);
      }

      // Apply Platform Tab filter
      if (activePlatformTab !== 'all') {
        query = query.eq('calling_platform', activePlatformTab);
      }

      // Apply Zoho filters
      if (zohoFilters && zohoFilters.fieldFilters) {
        zohoFilters.fieldFilters.forEach((filter: FieldFilter) => {
          if (!filter.active) return;

          // Call type filter (multiselect) - handle both include and exclude
          if (filter.id === 'call_type' && Array.isArray(filter.value) && filter.value.length > 0) {
            if (filter.operator === 'exclude') {
              // Get all call types except the excluded ones
              const allCallTypes = ['inbound', 'outbound']
              const excludedTypes = filter.value
              const includedTypes = allCallTypes.filter(t => !excludedTypes.includes(t))
              if (includedTypes.length > 0) {
                query = query.in('call_type', includedTypes)
              } else {
                // If all types are excluded, return no results
                query = query.eq('id', 'no-matching-calls-exclude-all')
              }
            } else {
              query = query.in('call_type', filter.value)
            }
          }

          // Caller number filter (text) - handle both include and exclude
          else if (filter.id === 'caller_number' && typeof filter.value === 'string' && filter.value) {
            if (filter.operator === 'exclude') {
              query = query.not('caller_number', 'ilike', `%${filter.value}%`);
            } else {
              query = query.ilike('caller_number', `%${filter.value}%`);
            }
          }

          // Called number filter (text) - handle both include and exclude
          else if (filter.id === 'called_number' && typeof filter.value === 'string' && filter.value) {
            if (filter.operator === 'exclude') {
              query = query.not('called_number', 'ilike', `%${filter.value}%`);
            } else {
              query = query.ilike('called_number', `%${filter.value}%`);
            }
          }

          // Has Recording filter
          else if (filter.id === 'has_recording' && typeof filter.value === 'string' && filter.value) {
            const isYes = filter.value === 'Yes';
            const isInclude = filter.operator !== 'exclude';

            // Has Recording = Yes (Include) OR No (Exclude) => recording_url is not null
            if ((isYes && isInclude) || (!isYes && !isInclude)) {
              query = query
                .not('recording_url', 'is', null)
                .neq('recording_url', '');
            }
            // Has Recording = No (Include) OR Yes (Exclude) => recording_url is null
            else {
              query = query.or('recording_url.is.null,recording_url.eq.""');
            }
          }

          // Agent filter
          else if (filter.id === 'agent_id' && Array.isArray(filter.value) && filter.value.length > 0) {
            if (filter.operator === 'exclude') {
              // For exclude, we use the not filter with in operator
              // Format: (val1,val2,val3)
              const valueString = `(${filter.value.join(',')})`;
              query = query.not('agent_id', 'in', valueString);
            } else {
              query = query.in('agent_id', filter.value);
            }
          }

          // Platform filter
          else if (filter.id === 'calling_platform' && Array.isArray(filter.value) && filter.value.length > 0) {
            const platforms = filter.value.map((v: string) => {
              if (v === 'Tata Tele') return 'tata_tele';
              if (v === 'CallerDesk') return 'callerdesk';
              return v;
            });

            if (filter.operator === 'exclude') {
              const valueString = `(${platforms.map((p: string) => `"${p}"`).join(',')})`;
              query = query.not('calling_platform', 'in', valueString);
            } else {
              query = query.in('calling_platform', platforms);
            }
          }

          // Date range filter - handle both include and exclude
          else if (filter.id === 'date_range' && filter.value && typeof filter.value === 'object' && 'from' in filter.value && 'to' in filter.value) {
            if (filter.operator === 'exclude') {
              // For exclude, we want calls outside the date range
              // Use OR condition: created_at < from OR created_at > to
              if (typeof filter.value.from === 'string' && filter.value.from && typeof filter.value.to === 'string' && filter.value.to) {
                // Exclude date range: before from date OR after to date
                query = query.or(`created_at.lt.${filter.value.from},created_at.gt.${filter.value.to}T23:59:59`)
              } else if (typeof filter.value.from === 'string' && filter.value.from) {
                // Only from date specified: exclude everything on or after this date
                query = query.lt('created_at', filter.value.from)
              } else if (typeof filter.value.to === 'string' && filter.value.to) {
                // Only to date specified: exclude everything on or before this date
                query = query.gt('created_at', filter.value.to + 'T23:59:59')
              }
            } else {
              // For include, use standard date range filtering
              if (typeof filter.value.from === 'string' && filter.value.from) {
                query = query.gte('created_at', filter.value.from)
              }
              if (typeof filter.value.to === 'string' && filter.value.to) {
                query = query.lte('created_at', filter.value.to + 'T23:59:59')
              }
            }
          }
        });
      }

      query = query.order('created_at', { ascending: false }).limit(callLimit).range(
        (currentPage - 1) * callLimit,
        currentPage * callLimit - 1
      );

      const { data, error, count } = await query;

      if (error) {
        console.error('❌ Database error:', error);
        throw error;
      }

      const rawLogs = (data || []) as unknown as CallLogQueryResult[];
      const validLogs = rawLogs.filter(call => {
        if (call.calling_platform === 'callerdesk') {
          if (!call.agent_id) return false;
          
          const wm = call.webhook_metadata as Record<string, unknown> | null;
          if (wm) {
            if (!wm.Status && !wm.status) return false;
          }
          if (call.caller_number === '0' || call.called_number === '0') return false;
        }
        return true;
      });

      const formattedLogs = validLogs.map(call => ({
        ...call,
        caller_number: call.caller_number || '',
        smartflo_call_id: call.smartflo_call_id || '',
        call_type: (call.call_type === 'outbound' ? 'outbound' : 'inbound') as 'inbound' | 'outbound',
        call_status: (call.call_status || 'initiated') as TataTeleCallLog['call_status'],
        call_duration: call.call_duration || 0,
        call_start_time: call.call_start_time || null,
        call_end_time: call.call_end_time || null,
        call_outcome: call.call_outcome as TataTeleCallLog['call_outcome'],
        calling_platform: call.calling_platform as TataTeleCallLog['calling_platform'],
        tata_agent_id: call.tata_agent_id || null,
        tata_agent_name: call.tata_agent_name || null,
        tata_agent_number: call.tata_agent_number || null,
        users: call.users || undefined,
        leads: call.leads || undefined,
        notes: call.notes || null,
      }));
      setCallLogs(formattedLogs);
      setTotalCallsCount(count || 0);

      // Load available agents
      const { data: agentsData, error: agentsError } = await supabase
        .from('users')
        .select('id, name, phone, is_available_for_calls, last_seen')
        .eq('organization_id', organizationId)
        .eq('role', 'agent')
        .eq('is_available_for_calls', true);

      if (agentsError) {
        console.error('❌ Agents error:', agentsError);
      } else {
        // Map database format to TataTeleAgent format
        const mappedAgents: TataTeleAgent[] = (agentsData || []).map(agent => ({
          agent_id: agent.id as string,
          agent_name: agent.name || 'Unknown Agent',
          agent_phone: agent.phone,
          is_available: !!agent.is_available_for_calls,
          last_seen: agent.last_seen,
          current_call_id: null
        }));
        setAvailableAgents(mappedAgents);
      }

    } catch (error) {
      console.error('❌ Database load error:', error);
      throw error;
    }
  }, [user, filters, callLimit, currentPage, zohoFilters, activePlatformTab]);

  const loadStatisticsData = useCallback(async () => {
    try {

      // Pre-compute manager agent filters so we can reuse across multiple count queries
      let managerAgentIds: string[] = [];
      const managerPhoneVariants: string[] = [];

      if (hasTeamVisibility(user)) {
        const teamAgents = await fetchVisibleTeamUsers(user, 'id, phone');
        if (teamAgents.length > 0) {
          managerAgentIds = teamAgents.map((a) => a.id);
          teamAgents.forEach((agent) => {
            const variants = buildPhoneVariants(agent.phone);
            managerPhoneVariants.push(...variants);
          });
        }
      }

      // Helper to build a stats query with all the role/field filters (no date filter)
      const buildStatsQuery = (selectFields: string, head: boolean = false) => {
        const organizationId = user?.organization_id || user?.id;
        if (!organizationId) {
          return supabase
            .from('call_logs')
            .select(selectFields, { count: 'exact', head })
            .eq('id', 'no-organization-id');
        }

        let query = supabase
          .from('call_logs')
          .select(selectFields, { count: 'exact', head })
          .eq('organization_id', organizationId);

        // Apply role-based filtering (same as loadCallDataFromDatabase)
        if (hasTeamVisibility(user) && user) {
          const viewer = user;
          const orParts: string[] = [];

          managerAgentIds.forEach(agentId => {
            orParts.push(`agent_id.eq.${agentId}`);
          });
          orParts.push(`agent_id.eq.${viewer.id}`);

          managerPhoneVariants.forEach(v => {
            orParts.push(`caller_number.ilike.%${v}%`);
            orParts.push(`called_number.ilike.%${v}%`);
          });

          const selfVariants = buildPhoneVariants(viewer.phone);
          selfVariants.forEach((v) => {
            orParts.push(`caller_number.ilike.%${v}%`);
            orParts.push(`called_number.ilike.%${v}%`);
          });

          if (orParts.length > 0) {
            query = query.or(orParts.join(','));
          } else {
            query = query.eq('id', 'no-matching-calls-team-empty');
          }
        } else if (user?.role === 'agent') {
          const variants = buildPhoneVariants(user.phone);

          if (variants.length > 0) {
            const orParts: string[] = [];
            variants.forEach((v) => {
              orParts.push(`caller_number.ilike.%${v}%`);
              orParts.push(`called_number.ilike.%${v}%`);
            });
            orParts.push(`agent_id.eq.${user.id}`);
            query = query.or(orParts.join(','));
          } else {
            // If no phone, only show calls where agent_id matches
            query = query.eq('agent_id', user.id);
          }
        }
        // Organization role: See all calls (no additional filter needed)

        // Apply other filters (call type, agent, lead, search) but NOT date filter
        if (filters.callType !== 'all') {
          query = query.eq('call_type', filters.callType);
        }

        // Don't apply call status filter to stats - we want to calculate completed/missed from filtered data
        // Note: We're NOT applying date filters here - showing all-time data
        if (filters.agentId) {
          query = query.eq('agent_id', filters.agentId);
        }
        if (filters.leadId) {
          query = query.eq('lead_id', filters.leadId);
        }
        if (filters.searchTerm) {
          query = query.or(`caller_number.ilike.%${filters.searchTerm}%,called_number.ilike.%${filters.searchTerm}%`);
        }

        // Apply Zoho filters (but NOT date range filter - we want all-time stats)
        if (zohoFilters && zohoFilters.fieldFilters) {
          zohoFilters.fieldFilters.forEach((filter: FieldFilter) => {
            if (!filter.active) return;

            // Call type filter (multiselect) - handle both include and exclude
            if (filter.id === 'call_type' && Array.isArray(filter.value) && filter.value.length > 0) {
              if (filter.operator === 'exclude') {
                // Get all call types except the excluded ones
                const allCallTypes = ['inbound', 'outbound']
                const excludedTypes = filter.value
                const includedTypes = allCallTypes.filter(t => !excludedTypes.includes(t))
                if (includedTypes.length > 0) {
                  query = query.in('call_type', includedTypes)
                } else {
                  // If all types are excluded, return no results
                  query = query.eq('id', 'no-matching-calls-exclude-all')
                }
              } else {
                query = query.in('call_type', filter.value)
              }
            }

            // Caller number filter (text) - handle both include and exclude
            else if (filter.id === 'caller_number' && typeof filter.value === 'string' && filter.value) {
              if (filter.operator === 'exclude') {
                query = query.not('caller_number', 'ilike', `%${filter.value}%`);
              } else {
                query = query.ilike('caller_number', `%${filter.value}%`);
              }
            }

            // Called number filter (text) - handle both include and exclude
            else if (filter.id === 'called_number' && typeof filter.value === 'string' && filter.value) {
              if (filter.operator === 'exclude') {
                query = query.not('called_number', 'ilike', `%${filter.value}%`);
              } else {
                query = query.ilike('called_number', `%${filter.value}%`);
              }
            }

            // Has Recording filter
            else if (filter.id === 'has_recording' && typeof filter.value === 'string' && filter.value) {
              const isYes = filter.value === 'Yes';
              const isInclude = filter.operator !== 'exclude';

              // Has Recording = Yes (Include) OR No (Exclude) => recording_url is not null
              if ((isYes && isInclude) || (!isYes && !isInclude)) {
                query = query
                  .not('recording_url', 'is', null)
                  .neq('recording_url', '');
              }
              // Has Recording = No (Include) OR Yes (Exclude) => recording_url is null
              else {
                query = query.or('recording_url.is.null,recording_url.eq.""');
              }
            }

            // Agent filter
            else if (filter.id === 'agent_id' && Array.isArray(filter.value) && filter.value.length > 0) {
              if (filter.operator === 'exclude') {
                const valueString = `(${filter.value.join(',')})`;
                query = query.not('agent_id', 'in', valueString);
              } else {
                query = query.in('agent_id', filter.value);
              }
            }

            // Platform filter
            else if (filter.id === 'calling_platform' && Array.isArray(filter.value) && filter.value.length > 0) {
              const platforms = filter.value.map((v: string) => {
                if (v === 'Tata Tele') return 'tata_tele';
                if (v === 'CallerDesk') return 'callerdesk';
                return v;
              });

              if (filter.operator === 'exclude') {
                const valueString = `(${platforms.map((p: string) => `"${p}"`).join(',')})`;
                query = query.not('calling_platform', 'in', valueString);
              } else {
                query = query.in('calling_platform', platforms);
              }
            }

            // NOTE: We're NOT applying date_range filter here - we want all-time statistics
          });
        }

        return query;
      };

      // Get accurate counts using head-only queries (avoids 1000 row limit)
      // Overall counts for tabs (unfiltered by activePlatformTab)
      const allTimeTotalCountResult = await buildStatsQuery('id', true);
      const allTimeTataCountResult = await buildStatsQuery('id', true).eq('calling_platform', 'tata_tele');
      const allTimeCallerDeskCountResult = await buildStatsQuery('id', true).eq('calling_platform', 'callerdesk');

      // Helper to get a platform-filtered query builder
      const getPlatformFilteredQuery = () => {
        let q = buildStatsQuery('id', true);
        if (activePlatformTab !== 'all') {
          q = q.eq('calling_platform', activePlatformTab);
        }
        return q;
      };

      // Filtered counts for cards (filtered by activePlatformTab)
      const totalCountResult = await getPlatformFilteredQuery();
      const completedCountResult = await getPlatformFilteredQuery().in('call_status', ['completed', 'answered']);
      const missedCountResult = await getPlatformFilteredQuery().eq('call_status', 'missed');
      const otherCountResult = await getPlatformFilteredQuery().not('call_status', 'in', '("completed","answered","missed")');

      const totalCalls = totalCountResult.count || 0;
      const allTimeTotalCalls = allTimeTotalCountResult.count || 0;
      const completedCalls = completedCountResult.count || 0;
      const missedCalls = missedCountResult.count || 0;
      const otherCalls = otherCountResult.count || 0;
      const tataTeleCalls = allTimeTataCountResult.count || 0;
      const callerDeskCalls = allTimeCallerDeskCountResult.count || 0;

      // Fetch sample data (with fields) for charts/tables - limit high to reduce truncation
      let sampleDataQuery = buildStatsQuery(`
        call_status,
        call_duration,
        created_at,
        users!call_logs_agent_id_fkey(name)
      `);
      if (activePlatformTab !== 'all') {
        sampleDataQuery = sampleDataQuery.eq('calling_platform', activePlatformTab);
      }
      const { data: allCalls, error } = await sampleDataQuery.limit(5000);

      if (error) {
        console.error('❌ Statistics query error:', error);
        return;
      }

      const calls = (allCalls || []) as unknown as CallLogStatsRow[];

      // Calculate calls by day
      const callsByDay: { [key: string]: number } = {};
      calls.forEach(call => {
        const date = new Date(call.created_at).toISOString().split('T')[0];
        callsByDay[date] = (callsByDay[date] || 0) + 1;
      });

      // Calculate calls by agent
      const callsByAgent: { [key: string]: number } = {};
      calls.forEach(call => {
        const users = call.users as { name?: string } | null;
        const agentName = users?.name || 'Unknown';
        callsByAgent[agentName] = (callsByAgent[agentName] || 0) + 1;
      });

      // Get available agents count separately
      const organizationId = user?.organization_id || user?.id;
      if (!organizationId) {
        return;
      }

      const { data: agentsData, error: agentsError } = await supabase
        .from('users')
        .select('id')
        .eq('organization_id', organizationId)
        .eq('role', 'agent')
        .eq('is_available_for_calls', true);

      const availableAgentsCount = agentsError ? 0 : (agentsData?.length || 0);

      const newStats = {
        totalCalls,
        allTimeTotalCalls,
        availableAgents: availableAgentsCount,
        completedCalls,
        missedCalls,
        otherCalls,
        tataTeleCalls,
        callerDeskCalls,
        callsByDay,
        callsByAgent
      };

      setStats(newStats);

    } catch (error) {
      console.error('❌ Error loading statistics:', error);
    }
  }, [user, filters, zohoFilters, activePlatformTab]);

  const loadCallData = useCallback(async () => {
    try {

      // Only show full-page loader on initial load, not on filter changes
      if (!initialLoadDone.current) {
        setLoading(true);
      } else {
        setTableLoading(true);
      }
      setError(null);

      // Load paginated call data and statistics separately
      await Promise.all([
        loadCallDataFromDatabase(),
        loadStatisticsData()
      ]);

    } catch (err: unknown) {
      const errorResponse = err as { message?: string };
      console.error('❌ Error loading call data:', errorResponse);

      if (errorResponse.message?.includes('SecurityError')) {
        setError('Security Error: Browser settings or permissions may be blocking database access. Try disabling Brave Shields or checking your role permissions.');

        // Attempt a fallback: Fetch simplified data from the backend if the primary joined query failed
        try {
          const { data: fallbackData } = await CallLogService.listCallLogs({ limit: 20 });

          if (fallbackData && fallbackData.length > 0) {
            setCallLogs(fallbackData as TataTeleCallLog[]);
            setTotalCallsCount(fallbackData.length);
            // We don't clear the error but we show what we can
          }
        } catch (fallbackErr) {
          console.error('❌ Fallback failed:', fallbackErr);
        }
      } else {
        setError('Failed to load call data');
      }
    } finally {
      setLoading(false);
      setTableLoading(false);
      initialLoadDone.current = true;
    }
  }, [loadCallDataFromDatabase, loadStatisticsData]);

  useEffect(() => {

    if (authLoading || profileLoading) {
      return;
    }

    if (!isAuthenticated) {
      navigate('/login');
      return;
    }

    if (orgToken) {
      loadCallData();
    } else {
      setError('Organization token not found. Please contact your administrator.');
      setLoading(false);
    }
  }, [orgToken, profileLoading, authLoading, isAuthenticated, navigate, loadCallData, user]);

  // Reload data whenever filters change
  useEffect(() => {
    if (orgToken && isAuthenticated) {
      loadCallData();
    }
  }, [filters, callLimit, currentPage, orgToken, isAuthenticated, zohoFilters, loadCallData]);

  const handleFilterChange = (key: keyof CallFilters, value: CallFilters[keyof CallFilters]) => {
    setFilters(prev => ({
      ...prev,
      [key]: value
    }));
    setCurrentPage(1);
  };

  const resetFilters = () => {
    setFilters({
      dateRange: {
        start: '',
        end: ''
      },
      callType: 'all',
      callStatus: 'all',
      agentId: '',
      leadId: '',
      searchTerm: ''
    });
    setCurrentPage(1);
  };

  // Apply phone number filter when navigating from lead profile call history
  useEffect(() => {
    const state = location.state as { searchPhone?: string } | null;
    if (state?.searchPhone) {
      const phone = state.searchPhone;
      setSearchInput(phone);
      setFilters(prev => ({
        ...prev,
        searchTerm: phone
      }));
      setCurrentPage(1);
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.state, location.pathname, navigate]);

  // Zoho filter handlers
  const handleApplyZohoFilters = useCallback((filters: ZohoFilterData) => {
    setZohoFilters(filters);
    setCurrentPage(1);
    setShowZohoFilters(false); // Hide filter sidebar after applying
  }, []);

  const handleCloseZohoFilters = useCallback(() => {
    setShowZohoFilters(false);
  }, []);

  const handleClearZohoFilters = useCallback(() => {
    setZohoFilters(null);
    setSearchInput('');
    setFilters(prev => ({ ...prev, searchTerm: '' }));
    // Clear Zoho filters from localStorage
    try {
      localStorage.removeItem(`filters-${entityTypeForFilters}`);
    } catch (error) {
      console.error('Failed to clear Zoho filters from localStorage:', error);
    }
    // Zoho filters are cleared from sessionStorage via the useEffect when state becomes null
    setCurrentPage(1);
  }, [entityTypeForFilters]);

  const handleClearAllFilters = () => {
    resetFilters();
    handleClearZohoFilters();
  };

  const handleExportFilteredResults = async (format: 'csv' | 'excel' | 'json') => {
    try {
      const data = callLogs.map(call => ({
        'Call ID': call.smartflo_call_id || '',
        'Call Type': call.call_type || '',
        'Caller Number': call.caller_number || '',
        'Called Number': call.called_number || '',
        'Call Status': call.call_status || '',
        'Duration': formatDuration(call.call_duration || 0),
        'Start Time': call.call_start_time ? new Date(call.call_start_time).toLocaleString() : '',
        'End Time': call.call_end_time ? new Date(call.call_end_time).toLocaleString() : '',
        'Agent': call.tata_agent_name || call.users?.name || '',
        'Created': new Date(call.created_at).toLocaleDateString()
      }));

      if (format === 'csv') {
        const csvContent = [
          Object.keys(data[0] || {}).join(','),
          ...data.map(row => Object.values(row).map(val => `"${val}"`).join(','))
        ].join('\n');
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `calls-${new Date().toISOString().split('T')[0]}.csv`;
        link.click();
      } else if (format === 'json') {
        const jsonContent = JSON.stringify(data, null, 2);
        const blob = new Blob([jsonContent], { type: 'application/json' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `calls-${new Date().toISOString().split('T')[0]}.json`;
        link.click();
      }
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
  const hasActiveFilters =
    Boolean(filters.searchTerm && filters.searchTerm.trim()) ||
    filters.callType !== 'all' ||
    filters.callStatus !== 'all' ||
    Boolean(filters.agentId) ||
    Boolean(filters.leadId) ||
    activeZohoFiltersCount > 0;

  // Get detailed active filter information for display
  type FilterKind = 'search' | 'call_type' | 'call_status' | 'agent' | 'lead' | 'zoho'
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

    // Add search term if active
    if (filters.searchTerm && filters.searchTerm.trim()) {
      filterDetails.push({
        key: 'search',
        kind: 'search',
        name: 'Search',
        subFilters: [filters.searchTerm.trim()],
        rawSubFilters: [filters.searchTerm.trim()],
      });
    }

    // Add call type filter if not 'all'
    if (filters.callType !== 'all') {
      filterDetails.push({
        key: 'call_type',
        kind: 'call_type',
        name: 'Call Type',
        subFilters: [filters.callType],
        rawSubFilters: [filters.callType],
      });
    }

    // Add call status filter if not 'all'
    if (filters.callStatus !== 'all') {
      filterDetails.push({
        key: 'call_status',
        kind: 'call_status',
        name: 'Call Status',
        subFilters: [filters.callStatus],
        rawSubFilters: [filters.callStatus],
      });
    }

    // Add agent filter if active
    if (filters.agentId) {
      const agentName = availableAgents.find(a => a.agent_id === filters.agentId)?.agent_name || filters.agentId;
      filterDetails.push({
        key: 'agent',
        kind: 'agent',
        name: 'Agent',
        subFilters: [agentName],
        rawSubFilters: [filters.agentId],
      });
    }

    // Add lead filter if active
    if (filters.leadId) {
      filterDetails.push({
        key: 'lead',
        kind: 'lead',
        name: 'Lead',
        subFilters: [filters.leadId],
        rawSubFilters: [filters.leadId],
      });
    }

    // Add Zoho filter details with sub-filters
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
              subFilters = rawSubFilters;
            } else {
              rawSubFilters = (f.value as string[]).map(v => String(v))
              // Map agent IDs to names for agent filters
              if (f.id === 'agent_id' || f.id === 'assigned_to') {
                subFilters = rawSubFilters.map(id => {
                  const agent = allAgents.find(a => a.id === id);
                  return agent ? agent.name : id;
                });
              } else {
                subFilters = rawSubFilters;
              }
            }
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
  }, [filters.searchTerm, filters.callType, filters.callStatus, filters.agentId, filters.leadId, availableAgents, zohoFilters, allAgents]);

  useFilterClearGuard({
    active: hasActiveFilters,
    onClear: handleClearAllFilters,
    beforeUnload: false
  });

  // Get active filter names for backward compatibility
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
    if (filter.kind === 'call_status') {
      setFilters(prev => ({ ...prev, callStatus: 'all' }));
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

  const formatDuration = (seconds: number) => {
    if (seconds === 0) return '0s';
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
  };

  const handleCallDetails = (call: TataTeleCallLog) => {
    setSelectedCall(call);
    if (user?.role === 'agent') {
      navigate(`/agent/calls/${call.id}`);
    } else if (user?.role === 'manager') {
      navigate(`/manager/calls/${call.id}`);
    } else if (user?.role === 'organization') {
      navigate(`/organization/calls/${call.id}`);
    } else {
      navigate(`/calls/${call.id}`);
    }
  };

  const handleAddReview = (call: TataTeleCallLog) => {
    setSelectedCall(call);
    setShowReviewModal(true);
  };

  if (loading) {
    return <Loader embedded />
  }

  return (
    <div className="flex w-full h-full min-h-0 overflow-hidden">

      <div
        className={`flex-shrink-0 overflow-hidden border-r border-neutral-200 shadow-lg rounded-r-lg transition-all duration-500 ease-in-out relative z-[60] ${showZohoFilters ? ((isFilterCollapsed && !isFilterHovered) ? 'w-20 mr-5 opacity-100' : 'w-80 mr-5 opacity-100') : 'w-0 mr-0 opacity-0'}`}
        onMouseEnter={() => setIsFilterHovered(true)}
        onMouseLeave={() => setIsFilterHovered(false)}
      >
        <ZohoStyleFilterPanel
          entityType={entityTypeForFilters as 'calls' | 'calls-all' | 'calls-missed' | 'calls-completed'}
          userRole={user?.role || 'agent'}
          userId={user?.id || ''}
          organizationId={user?.organization_id || undefined}
          onApplyFilters={handleApplyZohoFilters}
          onClearFilters={handleClearZohoFilters}
          activeFilterCount={activeZohoFiltersCount}
          isCollapsed={isFilterCollapsed && !isFilterHovered}
          onClose={handleCloseZohoFilters}
          userPermissions={userPermissions}
          pageAgentOptions={pageAgentOptions}
        />
      </div>


      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-7xl">

          <div className="mb-8">
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1 min-w-0">
                <div className="flex items-center mb-2">
                  <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                    <i className="fas fa-phone text-white text-xl"></i>
                  </div>
                  <h1 className="text-4xl font-bold text-neutral-800">Call Management</h1>
                </div>
                <p className="text-neutral-600 text-lg">
                  Manage inbound and outbound calls with your telephony integration
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2">
                  <div className="relative">
                    <i className="fas fa-search absolute left-3 top-1/2 transform -translate-y-1/2 text-neutral-400"></i>
                    <input
                      type="text"
                      placeholder="Search by phone..."
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      className="pl-10 pr-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary w-96 font-medium"
                      onKeyPress={(e) => {
                        if (e.key === 'Enter') {
                          handleFilterChange('searchTerm', searchInput);
                        }
                      }}
                    />
                  </div>
                </div>

                <div className="relative group">
                  <button
                    data-filter-toggle="true"
                    onClick={(e) => {
                      e.stopPropagation(); // Prevent event bubbling to avoid conflict with click-outside handler
                      setShowZohoFilters(!showZohoFilters);
                    }}
                    className={`inline-flex items-center px-4 py-2.5 text-sm font-semibold rounded-lg transition-all duration-200 ${showZohoFilters
                      ? 'bg-white text-primary border-2 border-primary shadow-md'
                      : 'bg-primary text-white border-2 border-primary hover:bg-primary-700 hover:shadow-lg'
                      } relative`}
                  >
                    <i className={`fas fa-filter mr-2 ${showZohoFilters ? 'text-primary' : 'text-white'}`} data-filter-toggle="true"></i>
                    <span data-filter-toggle="true">
                      {showZohoFilters ? 'Hide Filters' : 'Show Filters'}
                    </span>
                    {activeZohoFiltersCount > 0 && (
                      <span
                        data-filter-toggle="true"
                        className={`ml-2 text-xs px-2 py-1 rounded-full font-bold ${showZohoFilters ? 'bg-primary/10 text-primary' : 'bg-white/20 text-white'}`}>
                        {activeZohoFiltersCount}
                      </span>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>


          {showFilters && (
            <div className="mb-6">
              <div className="bg-background-secondary rounded-lg shadow-lg border p-6">
                <h3 className="text-lg font-semibold text-neutral-900 mb-4">
                  <i className="fas fa-filter mr-2"></i>
                  Advanced Filters
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">

                  <div>
                    <label className="block text-sm font-medium text-neutral-700 mb-2">Date Range</label>
                    <div className="flex gap-2">
                      <input
                        type="date"
                        value={filters.dateRange.start}
                        onChange={(e) => handleFilterChange('dateRange', { ...filters.dateRange, start: e.target.value })}
                        className="flex-1 px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
                      />
                      <input
                        type="date"
                        value={filters.dateRange.end}
                        onChange={(e) => handleFilterChange('dateRange', { ...filters.dateRange, end: e.target.value })}
                        className="flex-1 px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
                      />
                    </div>
                  </div>


                  <div>
                    <label className="block text-sm font-medium text-neutral-700 mb-2">Call Type</label>
                    <select
                      value={filters.callType}
                      onChange={(e) => handleFilterChange('callType', e.target.value)}
                      className="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
                    >
                      <option value="all">All Types</option>
                      <option value="inbound">Inbound</option>
                      <option value="outbound">Outbound</option>
                    </select>
                  </div>


                  <div>
                    <label className="block text-sm font-medium text-neutral-700 mb-2">Call Status</label>
                    <select
                      value={filters.callStatus}
                      onChange={(e) => handleFilterChange('callStatus', e.target.value)}
                      className="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
                    >
                      <option value="all">All Status</option>
                      <option value="completed">Completed</option>
                      <option value="missed">Missed</option>
                      <option value="failed">Failed</option>
                      <option value="no_answer">No Answer</option>
                    </select>
                  </div>


                  <div>
                    <label className="block text-sm font-medium text-neutral-700 mb-2">Agent</label>
                    <select
                      value={filters.agentId}
                      onChange={(e) => handleFilterChange('agentId', e.target.value)}
                      className="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
                    >
                      <option value="">All Agents</option>
                      {availableAgents.map(agent => (
                        <option key={agent.agent_id} value={agent.agent_id}>
                          {agent.agent_name}
                        </option>
                      ))}
                    </select>
                  </div>


                  <div className="flex items-end">
                    <button
                      onClick={resetFilters}
                      className="w-full px-4 py-2 bg-neutral-500 text-white rounded-md hover:bg-neutral-600 transition-colors"
                    >
                      <i className="fas fa-undo mr-2"></i>
                      Reset Filters
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}


          <div className="mb-4">
            <div className="border-b border-neutral-200">
              <nav className="-mb-px flex space-x-8" aria-label="Tabs">
                <button
                  onClick={() => setActivePlatformTab('callerdesk')}
                  className={`${activePlatformTab === 'callerdesk'
                    ? 'border-primary text-primary'
                    : 'border-transparent text-neutral-500 hover:text-neutral-700 hover:border-neutral-300'
                    } whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm flex items-center transition-all duration-200`}
                >
                  <i className="fas fa-headset mr-2"></i>
                  Caller Desk
                  <span className={`ml-2 py-0.5 px-1.5 rounded text-xs font-semibold ${activePlatformTab === 'callerdesk' ? 'text-primary' : 'text-neutral-400'}`}>
                    {stats.callerDeskCalls}
                  </span>
                </button>
              </nav>
            </div>
          </div>
          <div
            className="flex overflow-x-auto pb-4 gap-6 mb-8 scrollbar-hide snap-x snap-mandatory"
          >
            {cardOrder
              .filter(key => key !== 'available-agents' || user?.role !== 'agent')
              .map((key, index) => {
                let cardContent = null;
                switch (key) {
                  case 'total-calls':
                    cardContent = (
                      <StatCard
                        title="Total Calls"
                        value={stats.totalCalls.toString()}
                        icon="fas fa-phone"
                        color="primary"
                        isActive={activeCard === 'total-calls'}
                        onClick={() => {
                          setActiveCard('total-calls');
                          setShowAvailableAgents(false);
                          handleFilterChange('callStatus', 'all');
                          if (zohoFilters?.fieldFilters.some(f => f.id === 'calling_platform')) {
                            const newZohoFilters = { ...zohoFilters };
                            newZohoFilters.fieldFilters = newZohoFilters.fieldFilters.filter(f => f.id !== 'calling_platform');
                            handleApplyZohoFilters(newZohoFilters);
                          }
                        }}
                        draggable={true}
                        onDragStart={(e) => handleDragStart(e, index)}
                        onDragOver={(e) => handleDragOver(e, index)}
                        onDragEnd={handleDragEnd}
                        onDrop={(e) => handleDrop(e, index)}
                        isDragging={draggedIndex === index}
                        isDragOver={dragOverIndex === index}
                      />
                    );
                    break;
                  case 'other-calls':
                    cardContent = (
                      <StatCard
                        title="Other Calls"
                        value={stats.otherCalls.toString()}
                        icon="fas fa-play-circle"
                        color="warning"
                        isActive={activeCard === 'other-calls'}
                        onClick={() => {
                          setActiveCard('other-calls');
                          setShowAvailableAgents(false);
                          handleFilterChange('callStatus', 'other');
                        }}
                        draggable={true}
                        onDragStart={(e) => handleDragStart(e, index)}
                        onDragOver={(e) => handleDragOver(e, index)}
                        onDragEnd={handleDragEnd}
                        onDrop={(e) => handleDrop(e, index)}
                        isDragging={draggedIndex === index}
                        isDragOver={dragOverIndex === index}
                      />
                    );
                    break;
                  case 'missed-calls':
                    cardContent = (
                      <StatCard
                        title="Missed Calls"
                        value={stats.missedCalls.toString()}
                        icon="fas fa-times-circle"
                        color="error"
                        isActive={activeCard === 'missed-calls'}
                        onClick={() => {
                          setActiveCard('missed-calls');
                          setShowAvailableAgents(false);
                          handleFilterChange('callStatus', 'missed');
                        }}
                        draggable={true}
                        onDragStart={(e) => handleDragStart(e, index)}
                        onDragOver={(e) => handleDragOver(e, index)}
                        onDragEnd={handleDragEnd}
                        onDrop={(e) => handleDrop(e, index)}
                        isDragging={draggedIndex === index}
                        isDragOver={dragOverIndex === index}
                      />
                    );
                    break;
                  case 'available-agents':
                    cardContent = (
                      <StatCard
                        title="Available Agents"
                        value={stats.availableAgents.toString()}
                        icon="fas fa-users"
                        color="info"
                        isActive={activeCard === 'available-agents'}
                        onClick={() => {
                          setActiveCard('available-agents');
                          const nextShow = !showAvailableAgents;
                          setShowAvailableAgents(nextShow);
                          if (nextShow) {
                            handleClearZohoFilters();
                            setFilters(prev => ({
                              ...prev,
                              callType: 'all',
                              callStatus: 'all',
                              agentId: '',
                              leadId: '',
                              searchTerm: ''
                            }));
                            setCurrentPage(1);
                          }
                        }}
                        draggable={true}
                        onDragStart={(e) => handleDragStart(e, index)}
                        onDragOver={(e) => handleDragOver(e, index)}
                        onDragEnd={handleDragEnd}
                        onDrop={(e) => handleDrop(e, index)}
                        isDragging={draggedIndex === index}
                        isDragOver={dragOverIndex === index}
                      />
                    );
                    break;
                }
                if (!cardContent) return null;
                return (
                  <div
                    key={key}
                    className="flex-shrink-0 w-[calc(100%-48px)] sm:w-[calc(50%-12px)] lg:w-[calc(25%-18px)] snap-start"
                  >
                    {cardContent}
                  </div>
                );
              })}
          </div>


          {error && (
            <div className="bg-error/10 border border-error/20 text-error px-4 py-3 rounded-lg mb-6">
              <i className="fas fa-exclamation-triangle mr-2"></i>
              {error}
            </div>
          )}


          {(activeZohoFiltersCount > 0 || filters.searchTerm || filters.callType !== 'all' || filters.callStatus !== 'all' || filters.agentId || filters.leadId) && (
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
                        Showing {totalCallsCount} calls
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
                                        e.preventDefault()
                                        e.stopPropagation()
                                        handleRemoveSingleFilter(filter, filter.rawSubFilters?.[subIndex] ?? subFilter)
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


          {showAvailableAgents && (
            <div className="mb-8">
              <div className="bg-background-secondary rounded-lg shadow-lg border">
                <div className="px-6 py-4 border-b border-neutral-200 flex justify-between items-center">
                  <h2 className="text-lg font-semibold text-neutral-900">
                    <i className="fas fa-users mr-2"></i>
                    Available Agents ({availableAgents.length})
                  </h2>
                  <button
                    onClick={() => setShowAvailableAgents(false)}
                    className="text-neutral-500 hover:text-neutral-700"
                  >
                    <i className="fas fa-times"></i>
                  </button>
                </div>
                <div className="p-6">
                  {availableAgents.length === 0 ? (
                    <div className="text-center text-neutral-500 py-8">
                      <i className="fas fa-users text-4xl mb-4 block"></i>
                      No available agents
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {availableAgents.map((agent) => (
                        <div key={agent.agent_id} className="flex items-center justify-between p-4 bg-neutral-50 rounded-lg hover:bg-neutral-100 transition-colors">
                          <div className="flex items-center">
                            <div className="flex-shrink-0">
                              <i className="fas fa-user text-success mr-3"></i>
                            </div>
                            <div>
                              <p className="text-sm font-medium text-neutral-900">{agent.agent_name}</p>
                              <p className="text-xs text-neutral-500">{agent.agent_phone}</p>
                            </div>
                          </div>
                          <div className="flex items-center">
                            <div className="w-2 h-2 bg-success rounded-full mr-2"></div>
                            <span className="text-xs text-success">Available</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {!showAvailableAgents && (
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
                        <h2 className="text-lg font-semibold text-neutral-900">Recent Calls (30 Days)</h2>
                        <p className="text-sm text-neutral-500 mt-1">
                          View {startIndex}-{endIndex} of total {totalCallsCount} calls
                        </p>
                      </div>
                      <div className="flex items-center space-x-3 px-4 py-2 rounded-lg">
                        <label className="text-sm font-semibold text-neutral-600 flex items-center gap-2">
                          <i className="fas fa-list-ul text-neutral-400"></i>
                          Show:
                        </label>
                        <select
                          value={callLimit}
                          onChange={(e) => {
                            const nextValue = Number(e.target.value)
                            setCallLimit(nextValue)
                            const nextSearchParams = withCallsPerPageInSearchParams(searchParams, nextValue)
                            if (nextSearchParams.toString() !== searchParams.toString()) {
                              setSearchParams(nextSearchParams, { replace: true })
                            }
                            setCurrentPage(1); // Reset to first page when limit changes
                          }}
                          className="px-4 py-1.5 bg-white border border-neutral-300 rounded-lg text-sm font-bold text-neutral-800 shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all duration-200 hover:border-neutral-400 cursor-pointer"
                        >
                          <option value={10}>10 calls</option>
                          <option value={20}>20 calls</option>
                          <option value={50}>50 calls</option>
                          <option value={100}>100 calls</option>
                        </select>
                      </div>
                    </div>
                  </div>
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
                      <tbody className="bg-background-secondary divide-y divide-neutral-200">
                        {callLogs.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="px-6 py-12 text-center text-neutral-500">
                              <i className="fas fa-phone-slash text-4xl mb-4 block"></i>
                              No calls found
                            </td>
                          </tr>
                        ) : (
                          callLogs.map((call) => {
                            const callTime = formatCallTime(call.call_start_time || call.created_at);
                            return (
                              <tr
                                key={call.id}
                                className="hover:bg-neutral-50 cursor-pointer"
                                onClick={() => handleCallDetails(call)}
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
                                    <div className={`w-2 h-2 rounded-full mr-2 ${call.call_status === 'completed'
                                      ? 'bg-success'
                                      : call.call_status === 'missed'
                                        ? 'bg-error'
                                        : 'bg-warning'
                                      }`} />
                                    <span className={`text-sm font-medium ${call.call_status === 'completed'
                                      ? 'text-success-700'
                                      : call.call_status === 'missed'
                                        ? 'text-error-700'
                                        : 'text-warning-700'
                                      }`}>
                                      {(call.call_status || '').toLowerCase()}
                                    </span>
                                  </div>
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-900">
                                  {formatDuration(call.call_duration)}
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-900">
                                  {call.tata_agent_name || call.users?.name || 'Unknown'}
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
                                      title={(!call.call_duration || call.call_duration === 0) ? "No recording (0s duration)" : (playingAudioId === call.id ? "Pause Recording" : "Play Recording")}
                                    >
                                      <i className={`fas ${playingAudioId === call.id ? 'fa-pause-circle' : 'fa-play-circle'} text-2xl`}></i>
                                    </button>
                                  ) : (
                                    <i className="fas fa-volume-mute text-neutral-200 text-xl" title="No recording available"></i>
                                  )}
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleAddReview(call);
                                    }}
                                    className="text-primary-600 hover:text-primary-800 transition-colors duration-200 flex items-center font-bold text-xs"
                                  >
                                    <i className="fas fa-star mr-1.5 text-primary-500"></i>
                                    Add Review
                                  </button>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>


                  {totalPages > 1 && (
                    <div className="px-6 py-4 border-t border-neutral-200 bg-background-secondary">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-2">
                          <button
                            onClick={goToFirstPage}
                            disabled={currentPage === 1}
                            className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <i className="fas fa-angle-double-left mr-1"></i>
                            First
                          </button>
                          <button
                            onClick={goToPreviousPage}
                            disabled={currentPage === 1}
                            className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <i className="fas fa-angle-left mr-1"></i>
                            Previous
                          </button>
                        </div>

                        <div className="flex items-center space-x-2">
                          <span className="text-sm text-neutral-600">
                            Page {currentPage} of {totalPages}
                          </span>
                        </div>

                        <div className="flex items-center space-x-2">
                          <button
                            onClick={goToNextPage}
                            disabled={currentPage === totalPages}
                            className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            Next
                            <i className="fas fa-angle-right ml-1"></i>
                          </button>
                          <button
                            onClick={goToLastPage}
                            disabled={currentPage === totalPages}
                            className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            Last
                            <i className="fas fa-angle-double-right ml-1"></i>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}


          {showOutcomeModal && selectedCall && (
            <CallOutcomeUpdate
              call={selectedCall}
              onClose={() => setShowOutcomeModal(false)}
              onUpdate={async () => {
                await loadCallData();
                setShowOutcomeModal(false);
              }}
            />
          )}


          {showReviewModal && selectedCall && (
            <CallReviewModal
              call={selectedCall}
              onClose={() => {
                setShowReviewModal(false);
                setSelectedCall(null);
              }}
              onUpdate={() => {
                loadCallData();
              }}
            />
          )}
          <TaskWidget user={user ?? null} />
        </div>
      </div>

    </div>
  );
}
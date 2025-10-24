import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../supabase/lib/supabase';
import { useProfile } from '../hooks/useProfile';
import { useAuth } from './layout/auth-context';
import { tataTeleAPI } from '../lib/tata-tele-api';
import type { TataTeleCallLog, TataTeleAgent } from '../lib/tata-tele-api';
import CallOutcomeUpdate from './CallOutcomeUpdate';

interface CallManagementProps {
  organizationToken?: string;
}

interface CallFilters {
  dateRange: {
    start: string;
    end: string;
  };
  callType: 'all' | 'inbound' | 'outbound';
  callStatus: 'all' | 'completed' | 'missed' | 'failed' | 'no_answer';
  agentId: string;
  leadId: string;
  searchTerm: string;
}

interface CallStats {
  totalCalls: number;
  completedCalls: number;
  missedCalls: number;
  availableAgents: number;
  avgDuration: number;
  callsByDay: { [key: string]: number };
  callsByAgent: { [key: string]: number };
}

export default function CallManagement({ organizationToken }: CallManagementProps) {
  const { data: user, loading: profileLoading } = useProfile();
  const { isAuthenticated, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [callLogs, setCallLogs] = useState<TataTeleCallLog[]>([]);
  const [availableAgents, setAvailableAgents] = useState<TataTeleAgent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedCall, setSelectedCall] = useState<TataTeleCallLog | null>(null);
  const [showCallModal, setShowCallModal] = useState(false);
  const [initiatingCall, setInitiatingCall] = useState(false);
  const [showOutcomeModal, setShowOutcomeModal] = useState(false);
  
  // Enhanced state for filtering and stats
  const [filters, setFilters] = useState<CallFilters>({
    dateRange: {
      start: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // 30 days ago
      end: new Date().toISOString().split('T')[0] // today
    },
    callType: 'all',
    callStatus: 'all',
    agentId: '',
    leadId: '',
    searchTerm: ''
  });
  const [stats, setStats] = useState<CallStats>({
    totalCalls: 0,
    completedCalls: 0,
    missedCalls: 0,
    availableAgents: 0,
    avgDuration: 0,
    callsByDay: {},
    callsByAgent: {}
  });
  const [showFilters, setShowFilters] = useState(false);
  const [dataSource, setDataSource] = useState<'database' | 'api'>('database');

  // Get organization token - inherit from organization if user doesn't have one
  const orgToken = organizationToken || user?.organization_token || user?.organization_token_inherited;

  useEffect(() => {
    console.log('🔍 CallManagement Debug:', {
      orgToken,
      user,
      hasOrgToken: !!orgToken,
      userRole: user?.role,
      profileLoading,
      authLoading,
      isAuthenticated,
      localStorage: localStorage.getItem('user_session')
    });

    if (authLoading || profileLoading) {
      console.log('⏳ Auth or profile still loading...');
      return;
    }

    if (!isAuthenticated) {
      console.log('❌ User not authenticated, redirecting to login');
      navigate('/login');
      return;
    }

    if (orgToken) {
      loadCallData();
    } else {
      console.log('❌ No organization token found');
      setError('Organization token not found. Please contact your administrator.');
      setLoading(false);
    }
  }, [orgToken, profileLoading, authLoading, isAuthenticated, navigate]);

  const loadCallData = async () => {
    try {
      console.log('🚀 Starting to load call data with token:', orgToken);
      console.log('📊 Data source:', dataSource);
      console.log('🔍 Filters applied:', filters);
      
      setLoading(true);
      setError(null);

      if (dataSource === 'database') {
        // Load from database with filters
        await loadCallDataFromDatabase();
      } else {
        // Load from API
        const [logsData, agentsData] = await Promise.all([
          tataTeleAPI.getCallLogs(orgToken!),
          tataTeleAPI.getAvailableAgents(orgToken!)
        ]);
        setCallLogs(logsData);
        setAvailableAgents(agentsData);
      }

      // Calculate stats
      calculateStats();
      
    } catch (err) {
      console.error('❌ Error loading call data:', err);
      setError('Failed to load call data');
    } finally {
      setLoading(false);
    }
  };

  const loadCallDataFromDatabase = async () => {
    try {
      console.log('🗄️ Loading call data from database...');
      
      // Build query with filters
      let query = supabase
        .from('call_logs')
        .select(`
          *,
          leads!left(id, full_name, phone, email),
          users!call_logs_agent_id_fkey(id, name, phone)
        `)
        .eq('organization_id', user?.organization_id || user?.id);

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
        query = query.eq('call_status', filters.callStatus);
      }

      // Apply agent filter
      if (filters.agentId) {
        query = query.eq('agent_id', filters.agentId);
      }

      // Apply lead filter
      if (filters.leadId) {
        query = query.eq('lead_id', filters.leadId);
      }

      // Apply search filter
      if (filters.searchTerm) {
        query = query.or(`caller_number.ilike.%${filters.searchTerm}%,called_number.ilike.%${filters.searchTerm}%`);
      }

      query = query.order('created_at', { ascending: false }).limit(100);

      const { data, error } = await query;

      if (error) {
        console.error('❌ Database error:', error);
        throw error;
      }

      console.log('✅ Database call data loaded:', data?.length || 0, 'calls');
      setCallLogs(data || []);

      // Load available agents
      const { data: agentsData, error: agentsError } = await supabase
        .from('users')
        .select('id, name, phone, is_available_for_calls, last_seen')
        .eq('organization_id', user?.organization_id || user?.id)
        .eq('role', 'agent')
        .eq('is_available_for_calls', true);

      if (agentsError) {
        console.error('❌ Agents error:', agentsError);
      } else {
        console.log('✅ Available agents loaded:', agentsData?.length || 0);
        // Map database format to TataTeleAgent format
        const mappedAgents: TataTeleAgent[] = (agentsData || []).map(agent => ({
          agent_id: agent.id,
          agent_name: agent.name,
          agent_phone: agent.phone,
          is_available: agent.is_available_for_calls,
          last_seen: agent.last_seen,
          current_call_id: null
        }));
        setAvailableAgents(mappedAgents);
      }

    } catch (error) {
      console.error('❌ Database load error:', error);
      throw error;
    }
  };

  const calculateStats = () => {
    const totalCalls = callLogs.length;
    const completedCalls = callLogs.filter(call => call.call_status === 'completed').length;
    const missedCalls = callLogs.filter(call => call.call_status === 'missed').length;
    const availableAgentsCount = availableAgents?.length || 0;
    
    // Calculate average duration
    const completedCallsWithDuration = callLogs.filter(call => 
      call.call_status === 'completed' && call.call_duration > 0
    );
    const avgDuration = completedCallsWithDuration.length > 0 
      ? completedCallsWithDuration.reduce((sum, call) => sum + call.call_duration, 0) / completedCallsWithDuration.length
      : 0;

    // Calculate calls by day
    const callsByDay: { [key: string]: number } = {};
    callLogs.forEach(call => {
      const date = new Date(call.created_at).toISOString().split('T')[0];
      callsByDay[date] = (callsByDay[date] || 0) + 1;
    });

    // Calculate calls by agent
    const callsByAgent: { [key: string]: number } = {};
    callLogs.forEach(call => {
      const agentName = call.users?.name || 'Unknown';
      callsByAgent[agentName] = (callsByAgent[agentName] || 0) + 1;
    });

    setStats({
      totalCalls,
      completedCalls,
      missedCalls,
      availableAgents: availableAgentsCount,
      avgDuration: Math.round(avgDuration),
      callsByDay,
      callsByAgent
    });
  };

  const handleFilterChange = (key: keyof CallFilters, value: any) => {
    setFilters(prev => ({
      ...prev,
      [key]: value
    }));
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
  };

  const formatCallTime = (timestamp: string) => {
    const date = new Date(timestamp);
    return {
      date: date.toLocaleDateString(),
      time: date.toLocaleTimeString(),
      relative: getRelativeTime(date)
    };
  };

  const getRelativeTime = (date: Date) => {
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  };

  const formatDuration = (seconds: number) => {
    if (seconds === 0) return '0s';
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
  };

  const handleMakeCallClick = async () => {
    try {
      console.log('🚀 [CallManagement] handleMakeCallClick called');
      setInitiatingCall(true);
      setError(null);

      console.log('🔍 [CallManagement] Available agents:', availableAgents);
      console.log('🔍 [CallManagement] Organization token:', orgToken);

      if (availableAgents.length === 0) {
        console.error('❌ [CallManagement] No available agents');
        setError('No available agents to make the call');
        return;
      }

      // Get phone number from the form (you'll need to add state for this)
      const phoneNumber = '9852208695'; // For now, using the pre-filled number

      // Use the first available agent
      const agent = availableAgents[0];
      console.log('👤 [CallManagement] Selected agent:', agent);

      console.log('📞 [CallManagement] Calling tataTeleAPI.initiateCall with:', {
        organizationToken: orgToken,
        phoneNumber,
        agentId: agent.agent_id
      });

      const result = await tataTeleAPI.initiateCall({
        organizationToken: orgToken!,
        phoneNumber,
        agentId: agent.agent_id
      });

      if (result.success) {
        console.log('Call initiated successfully:', result);
        setShowCallModal(false);
        // Refresh call logs
        await loadCallData();
      } else {
        setError(result.message || 'Failed to initiate call');
      }
    } catch (err) {
      console.error('❌ Error initiating call:', err);
      setError('Failed to initiate call');
    } finally {
      setInitiatingCall(false);
    }
  };

  const handleCallDetails = (call: TataTeleCallLog) => {
    setSelectedCall(call);
    navigate(`/calls/${call.id}`);
  };

  const handleUpdateOutcome = (call: TataTeleCallLog) => {
    setSelectedCall(call);
    setShowOutcomeModal(true);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-neutral-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-error mx-auto mb-4"></div>
          <p className="text-neutral-600">Loading call data...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-neutral-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header */}
        <div className="mb-8">
          <div className="flex justify-between items-center mb-4">
            <div>
              <h1 className="text-3xl font-bold text-neutral-900">Call Management</h1>
              <p className="text-neutral-600 mt-2">Manage inbound and outbound calls with Tata Tele integration</p>
            </div>
            <div className="flex gap-4">
              <button
                onClick={() => setShowFilters(!showFilters)}
                className="px-4 py-2 bg-info text-white rounded-lg hover:bg-info/90 transition-colors"
              >
                <i className="fas fa-filter mr-2"></i>
                Filters
              </button>
              <button
                onClick={() => setDataSource(dataSource === 'database' ? 'api' : 'database')}
                className="px-4 py-2 bg-warning text-white rounded-lg hover:bg-warning/90 transition-colors"
              >
                <i className="fas fa-database mr-2"></i>
                {dataSource === 'database' ? 'API Data' : 'DB Data'}
              </button>
              <button
                onClick={handleMakeCallClick}
                disabled={initiatingCall || availableAgents.length === 0}
                className="px-6 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {initiatingCall ? (
                  <>
                    <i className="fas fa-spinner fa-spin mr-2"></i>
                    Initiating...
                  </>
                ) : (
                  <>
                    <i className="fas fa-phone mr-2"></i>
                    Make Call
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Data Source Info */}
          <div className="bg-info/10 border border-info/20 rounded-lg p-4 mb-6">
            <h3 className="font-semibold text-info mb-2">
              <i className="fas fa-info-circle mr-2"></i>
              Data Source Investigation
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
              <div>
                <strong>Current Source:</strong> {dataSource === 'database' ? 'Database (call_logs table)' : 'Tata Tele API'}
              </div>
              <div>
                <strong>Organization Token:</strong> {orgToken ? `${orgToken.substring(0, 10)}...` : 'Not found'}
              </div>
              <div>
                <strong>User Role:</strong> {user?.role || 'Unknown'}
              </div>
            </div>
            <div className="mt-2 text-sm text-neutral-600">
              <strong>Trigger Conditions:</strong> Loads when user is authenticated, has organization token, and component mounts
            </div>
          </div>
        </div>

        {/* Advanced Filters */}
        {showFilters && (
          <div className="bg-white rounded-lg shadow-sm border border-neutral-200 p-6 mb-6">
            <h3 className="text-lg font-semibold text-neutral-900 mb-4">
              <i className="fas fa-filter mr-2"></i>
              Advanced Filters
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {/* Date Range */}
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

              {/* Call Type */}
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

              {/* Call Status */}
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

              {/* Agent Filter */}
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

              {/* Search */}
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">Search</label>
                <input
                  type="text"
                  placeholder="Search by phone number..."
                  value={filters.searchTerm}
                  onChange={(e) => handleFilterChange('searchTerm', e.target.value)}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              {/* Reset Button */}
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
        )}

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6 mb-8">
          <div className="bg-white rounded-lg shadow-sm border border-neutral-200 p-6">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <i className="fas fa-phone text-primary text-2xl"></i>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-neutral-500">Total Calls</p>
                <p className="text-2xl font-semibold text-neutral-900">{stats.totalCalls}</p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow-sm border border-neutral-200 p-6">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <i className="fas fa-users text-success text-2xl"></i>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-neutral-500">Available Agents</p>
                <p className="text-2xl font-semibold text-neutral-900">{stats.availableAgents}</p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow-sm border border-neutral-200 p-6">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <i className="fas fa-check-circle text-primary text-2xl"></i>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-neutral-500">Completed</p>
                <p className="text-2xl font-semibold text-neutral-900">{stats.completedCalls}</p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow-sm border border-neutral-200 p-6">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <i className="fas fa-times-circle text-error text-2xl"></i>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-neutral-500">Missed</p>
                <p className="text-2xl font-semibold text-neutral-900">{stats.missedCalls}</p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow-sm border border-neutral-200 p-6">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <i className="fas fa-clock text-warning text-2xl"></i>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-neutral-500">Avg Duration</p>
                <p className="text-2xl font-semibold text-neutral-900">{formatDuration(stats.avgDuration)}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Error Message */}
        {error && (
          <div className="bg-error/10 border border-error/20 text-error px-4 py-3 rounded-lg mb-6">
            <i className="fas fa-exclamation-triangle mr-2"></i>
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Recent Calls Table */}
          <div className="lg:col-span-2">
            <div className="bg-white rounded-lg shadow-sm border border-neutral-200">
              <div className="px-6 py-4 border-b border-neutral-200">
                <h2 className="text-lg font-semibold text-neutral-900">Recent Calls</h2>
                <p className="text-sm text-neutral-500 mt-1">
                  Showing {callLogs.length} calls from {dataSource === 'database' ? 'database' : 'API'}
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-neutral-200">
                  <thead className="bg-neutral-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider">
                        Call Details
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider">
                        Time
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider">
                        Status
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider">
                        Duration
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider">
                        Agent
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider">
                        Recording
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-neutral-200">
                    {callLogs.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-6 py-12 text-center text-neutral-500">
                          <i className="fas fa-phone-slash text-4xl mb-4 block"></i>
                          No calls found
                        </td>
                      </tr>
                    ) : (
                      callLogs.map((call) => {
                        const callTime = formatCallTime(call.created_at);
                        return (
                          <tr key={call.id} className="hover:bg-neutral-50">
                            <td className="px-6 py-4 whitespace-nowrap">
                              <div className="flex items-center">
                                <i className="fas fa-phone text-primary mr-3"></i>
                                <div>
                                  <div className="text-sm font-medium text-neutral-900">
                                    {call.call_type === 'inbound' ? call.caller_number : call.called_number}
                                  </div>
                                  <div className="text-sm text-neutral-500">
                                    {call.leads?.full_name || 'Unknown Lead'}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              <div className="text-sm text-neutral-900">{callTime.time}</div>
                              <div className="text-sm text-neutral-500">{callTime.date}</div>
                              <div className="text-xs text-neutral-400">{callTime.relative}</div>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                                call.call_status === 'completed' 
                                  ? 'bg-success/10 text-success' 
                                  : call.call_status === 'missed'
                                  ? 'bg-error/10 text-error'
                                  : 'bg-warning/10 text-warning'
                              }`}>
                                <i className={`fas ${
                                  call.call_status === 'completed' 
                                    ? 'fa-check-circle' 
                                    : call.call_status === 'missed'
                                    ? 'fa-times-circle'
                                    : 'fa-clock'
                                } mr-1`}></i>
                                {call.call_status}
                              </span>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-900">
                              {formatDuration(call.call_duration)}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-900">
                              {call.users?.name || 'Unknown'}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              {call.recording_url ? (
                                <i className="fas fa-volume-up text-success"></i>
                              ) : (
                                <i className="fas fa-volume-mute text-neutral-400"></i>
                              )}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                              <div className="flex space-x-2">
                                <button
                                  onClick={() => handleCallDetails(call)}
                                  className="text-primary hover:text-primary/80"
                                >
                                  <i className="fas fa-eye mr-1"></i>
                                  Details
                                </button>
                                <button
                                  onClick={() => handleUpdateOutcome(call)}
                                  className="text-warning hover:text-warning/80"
                                >
                                  <i className="fas fa-edit mr-1"></i>
                                  Update
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Available Agents */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-lg shadow-sm border border-neutral-200">
              <div className="px-6 py-4 border-b border-neutral-200">
                <h2 className="text-lg font-semibold text-neutral-900">Available Agents</h2>
              </div>
              <div className="p-6">
                {availableAgents.length === 0 ? (
                  <div className="text-center text-neutral-500 py-8">
                    <i className="fas fa-users text-4xl mb-4 block"></i>
                    No available agents
                  </div>
                ) : (
                  <div className="space-y-4">
                    {availableAgents.map((agent) => (
                      <div key={agent.agent_id} className="flex items-center justify-between p-3 bg-neutral-50 rounded-lg">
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
        </div>

        {/* Call Outcome Update Modal */}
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
      </div>
    </div>
  );
}

import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useProfile } from '../../hooks/useProfile';
import { useAuth } from '../../components/layout/auth-context';
import { metaSocket } from '../../lib/socket';
import { formatCallTime } from '../../utils/timeFormat';
import Swal from 'sweetalert2';

interface LiveCall {
    id: string;
    organization_id: string;
    lead_id: string | null;
    agent_id: string | null;
    smartflo_call_id: string;
    caller_number: string;
    called_number: string | null;
    call_type: 'inbound' | 'outbound';
    call_status: string;
    call_start_time: string | null;
    tata_agent_name: string | null;
    calling_platform: string | null;
    agentName?: string;
    deskPhone?: string;
    callGroup?: string;
    channel?: string;
    receiverNumber?: string;
    callerNumber?: string;
    caller_agent?: string;
    type?: string;
    agent_email?: string;
    memberName?: string;
    resolvedAgentName?: string;
    [key: string]: unknown;
}

interface RawCallLog {
    id: string;
    organization_id: string;
    lead_id: string | null;
    agent_id: string | null;
    smartflo_call_id: string;
    caller_number: string;
    called_number: string | null;
    call_type: string;
    call_status: string;
    call_start_time: string | null;
    tata_agent_name: string | null;
    calling_platform: string | null;
    webhook_metadata: Record<string, unknown> | null;
    agent?: { name: string };
    resolvedAgentName?: string;
    [key: string]: unknown;
}

function formatElapsed(startTime: string | null): string {
    if (!startTime) return '0s';
    const start = new Date(startTime).getTime();
    if (isNaN(start)) return '0s';
    const diffMs = Date.now() - start;
    if (diffMs < 0) return '0s';
    const totalSecs = Math.floor(diffMs / 1000);
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
}

export default function CallerLivePage() {
    const { data: user, loading: profileLoading } = useProfile();
    const { isAuthenticated, loading: authLoading } = useAuth();
    const navigate = useNavigate();

    const [liveCalls, setLiveCalls] = useState<LiveCall[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [, setTick] = useState(0);
    const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);

    // Tick every second to update elapsed timers
    useEffect(() => {
        tickRef.current = setInterval(() => setTick(t => t + 1), 1000);
        return () => {
            if (tickRef.current) clearInterval(tickRef.current);
        };
    }, []);

    const loadLiveCalls = useCallback(async () => {
        try {
            setError(null);
            const organizationId = user?.organization_id || user?.id;
            if (!organizationId) {
                setLiveCalls([]);
                return;
            }

            // Only fetch active statuses: ringing, dialing, initiated
            // Answered/Connected are removed as per user request
            // Strictly filter for live calls as per user request
            let query = supabase
                .from('call_logs')
                .select('*, agent:users!agent_id(name)')
                .eq('organization_id', organizationId)
                .eq('webhook_metadata->>type', 'live_call')
                .in('call_status', ['ringing', 'dialing', 'initiated', 'answered', 'picked', 'connected'])
                .gte('created_at', new Date(Date.now() - 10 * 60 * 1000).toISOString())
                .order('call_start_time', { ascending: false });

            // Role-based visibility
            if (user?.role === 'agent') {
                query = query.eq('agent_id', user.id);
            } else if (user?.role === 'manager') {
                const { data: teamAgents } = await supabase
                    .from('users')
                    .select('id')
                    .eq('parent_id', user.id)
                    .eq('role', 'agent');
                const agentIds = (teamAgents || []).map((a) => a.id);
                if (agentIds.length > 0) {
                    query = query.in('agent_id', agentIds);
                } else {
                    setLiveCalls([]);
                    return;
                }
            }

            const { data, error: qErr } = await query;
            if (qErr) throw qErr;

            // Post-process to resolve names from emails if they were missed in the join
            const callsWithEmails = (data as unknown as RawCallLog[] || []).filter((c) => !c.agent?.name && (c.webhook_metadata as Record<string, unknown>)?.agent_email);

            if (callsWithEmails.length > 0) {
                const { data: userData } = await supabase
                    .from('users')
                    .select('name, email')
                    .eq('organization_id', organizationId);

                if (userData) {
                    (data as unknown as RawCallLog[] || []).forEach((c) => {
                        const email = (c.webhook_metadata as Record<string, string>)?.agent_email;
                        if (email) {
                            const user = userData.find(u => u.email?.toLowerCase() === email.toLowerCase());
                            if (user) {
                                c.resolvedAgentName = user.name;
                            }
                        }
                    });
                }
            }

            setLiveCalls(
                (data as unknown as RawCallLog[] || []).map((c) => {
                    const metadata = (c.webhook_metadata as Record<string, unknown>) || {};
                    return {
                        ...c,
                        id: c.smartflo_call_id || c.id,
                        caller_number: c.caller_number || '',
                        call_type: c.call_type === 'outbound' ? 'outbound' : 'inbound',
                        deskPhone: String(metadata.DeskPhone || metadata.to_number || metadata.deskphone || '—'),
                        callGroup: String(metadata.CallGroup || metadata.call_group || (c.call_type === 'inbound' ? 'IVR' : 'Outbound')),
                        channel: c.calling_platform || 'CallerDesk',
                        receiverNumber: c.called_number || '—',
                        callerNumber: c.caller_number || '—',
                        agentName: c.agent?.name || c.resolvedAgentName || c.tata_agent_name || String(metadata.agent_name || metadata.agent_email || '—'),
                        caller_agent: c.agent?.name || c.resolvedAgentName || c.tata_agent_name || String(metadata.agent_name || metadata.agent_email || '—'),
                        type: String(metadata.type || 'active')
                    };
                })
            );
        } catch (err) {
            console.error('Error loading live calls:', err);
            setError('Failed to load live calls. Please try again.');
        } finally {
            setLoading(false);
        }
    }, [user]);

    // Socket.IO Integration
    useEffect(() => {
        if (!user?.id || authLoading || profileLoading) return;

        const socket = metaSocket.connect(user.id);
        if (!socket) return;

        const handleStatusUpdate = (data: Record<string, unknown>) => {
            const payload = data as Record<string, string>;
            const organizationId = user.organization_id || user.id;
            if (payload.organizationId !== organizationId) return;

            if (user.role === 'agent' && payload.agentId !== user.id) return;

            setLiveCalls(prev => {
                const index = prev.findIndex(c => c.smartflo_call_id === payload.callId || c.id === payload.callId);

                // If call is now completed or no longer live, remove it immediately
                const terminalStatuses = ['completed', 'missed', 'failed', 'ended', 'hangup', 'hungup', 'canceled', 'cancelled', 'rejected', 'busy'];
                if (terminalStatuses.includes(String(payload.callStatus || '').toLowerCase()) || (payload.type && payload.type !== 'live_call')) {
                    if (index >= 0) return prev.filter((_, i) => i !== index);
                    return prev;
                }

                if (index >= 0) {
                    const next = [...prev];
                    next[index] = {
                        ...next[index],
                        ...payload,
                        call_status: String(payload.callStatus || ''),
                        id: prev[index].id
                    };
                    return next;
                } else {
                    // Show all live/active statuses (including ringing/initiated)
                    if (['ringing', 'dialing', 'initiated', 'answered', 'picked', 'connected'].includes(String(payload.callStatus || '').toLowerCase()) || payload.type === 'live_call') {
                        return [{
                            id: String(payload.callId),
                            smartflo_call_id: String(payload.callId),
                            call_status: String(payload.callStatus),
                            call_start_time: String(payload.timestamp),
                            caller_agent: String(payload.agentName || '—'),
                            ...payload
                        } as unknown as LiveCall, ...prev];
                    }
                }
                return prev;
            });
        };

        const handleCallCompleted = (data: Record<string, unknown>) => {
            const payload = data as Record<string, string>;
            const organizationId = user.organization_id || user.id;
            if (payload.organizationId !== organizationId) return;

            setLiveCalls(prev => prev.filter(c => c.smartflo_call_id !== payload.callId && c.id !== payload.callId));
        };

        socket.on('call-status-update', handleStatusUpdate);
        socket.on('call-completed', handleCallCompleted);

        return () => {
            socket.off('call-status-update', handleStatusUpdate);
            socket.off('call-completed', handleCallCompleted);
        };
    }, [user, authLoading, profileLoading]);

    useEffect(() => {
        if (authLoading || profileLoading) return;
        if (!isAuthenticated) {
            navigate('/login');
            return;
        }
        loadLiveCalls();
        const interval = setInterval(loadLiveCalls, 30000);
        return () => clearInterval(interval);
    }, [user, isAuthenticated, authLoading, profileLoading, navigate, loadLiveCalls]);

    const handleAction = (type: 'monitor' | 'transfer', _call: LiveCall) => {
        Swal.fire({
            title: `${type.charAt(0).toUpperCase() + type.slice(1)} Feature`,
            text: `Real-time call ${type} is coming soon for CallerDesk integration.`,
            icon: 'info',
            confirmButtonColor: '#3b82f6'
        });
    };

    const filtered = liveCalls.filter((c) => {
        // Strict filtering for truly live calls
        const status = (c.call_status || '').toLowerCase();
        const activeStatuses = ['ringing', 'dialing', 'initiated', 'answered', 'picked', 'connected', 'transferring', 'on hold', 'in ivr'];
        const isActuallyLive = activeStatuses.some(s => status.includes(s));

        if (!isActuallyLive || (c.type !== 'live_call')) return false;

        if (!searchTerm.trim()) return true;
        const term = searchTerm.toLowerCase();
        return (
            c.caller_number?.toLowerCase().includes(term) ||
            c.called_number?.toLowerCase().includes(term) ||
            c.tata_agent_name?.toLowerCase().includes(term) ||
            c.agentName?.toLowerCase().includes(term) ||
            c.caller_agent?.toLowerCase().includes(term)
        );
    });

    if (profileLoading || authLoading || loading) {
        return (
            <div className="mx-auto w-full max-w-7xl px-8 py-8">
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
        <div className="flex-1 overflow-y-auto bg-neutral-50 px-8 py-8">
            <div className="mx-auto w-full max-w-7xl space-y-6">

                {/* Error Banner */}
                {error && (
                    <div className="bg-error/10 border border-error/20 rounded-lg p-4">
                        <div className="flex items-center">
                            <i className="fas fa-exclamation-triangle text-error mr-2"></i>
                            <span className="text-error font-medium">{error}</span>
                        </div>
                    </div>
                )}

                {/* Header */}
                <div className="mb-8">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div className="flex items-center">
                            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                                <i className="fas fa-phone-volume text-white text-xl"></i>
                            </div>
                            <div>
                                <h1 className="text-4xl font-bold text-neutral-800">Live Calls</h1>
                                <p className="text-neutral-500 text-sm mt-1">Real-time active call monitoring</p>
                            </div>
                        </div>

                        <div className="flex items-center space-x-3">
                            <div className="flex items-center gap-2 bg-white border border-neutral-200 rounded-lg px-4 py-2.5 shadow-sm">
                                <span className="relative flex h-3 w-3">
                                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                                    <span className="relative inline-flex rounded-full h-3 w-3 bg-green-500"></span>
                                </span>
                                <span className="text-sm font-semibold text-green-700">LIVE</span>
                            </div>

                            <div className="relative">
                                <input
                                    type="text"
                                    placeholder="Search calls..."
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    className="pl-10 pr-4 py-2.5 bg-white border border-neutral-300 rounded-lg text-sm text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent w-full md:w-64 transition-all duration-200"
                                />
                                <i className="fas fa-search absolute left-3 top-1/2 transform -translate-y-1/2 text-neutral-400"></i>
                            </div>

                            <button
                                onClick={loadLiveCalls}
                                className="inline-flex items-center px-4 py-2.5 text-sm font-semibold rounded-lg bg-white text-primary border-2 border-primary hover:bg-primary/5 shadow-sm hover:shadow transition-all duration-200"
                            >
                                <i className="fas fa-sync-alt mr-2"></i>
                                Refresh
                            </button>
                        </div>
                    </div>
                </div>

                {/* Stats row */}
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                    <div className="bg-white rounded-xl border border-neutral-200 p-5 shadow-sm flex items-center gap-4">
                        <div className="w-10 h-10 rounded-lg bg-green-50 flex items-center justify-center flex-shrink-0">
                            <i className="fas fa-phone-volume text-green-600"></i>
                        </div>
                        <div>
                            <p className="text-xs text-neutral-500 font-medium uppercase tracking-wide">Live Active</p>
                            <p className="text-2xl font-bold text-neutral-800">{filtered.length}</p>
                        </div>
                    </div>
                    <div className="bg-white rounded-xl border border-neutral-200 p-5 shadow-sm flex items-center gap-4">
                        <div className="w-10 h-10 rounded-lg bg-indigo-50 flex items-center justify-center flex-shrink-0">
                            <i className="fas fa-user-check text-indigo-600"></i>
                        </div>
                        <div>
                            <p className="text-xs text-neutral-500 font-medium uppercase tracking-wide">Active Agents</p>
                            <p className="text-2xl font-bold text-neutral-800">
                                {new Set(filtered.map(c => c.agent_id || c.caller_agent).filter(Boolean)).size}
                            </p>
                        </div>
                    </div>
                    <div className="bg-white rounded-xl border border-neutral-200 p-5 shadow-sm flex items-center gap-4">
                        <div className="w-10 h-10 rounded-lg bg-warning/10 flex items-center justify-center flex-shrink-0">
                            <i className="fas fa-ring text-warning-600"></i>
                        </div>
                        <div>
                            <p className="text-xs text-neutral-500 font-medium uppercase tracking-wide">Ringing</p>
                            <p className="text-2xl font-bold text-neutral-800">
                                {filtered.filter((c) => ['ringing', 'dialing', 'initiated'].includes(c.call_status.toLowerCase())).length}
                            </p>
                        </div>
                    </div>
                    <div className="bg-white rounded-xl border border-neutral-200 p-5 shadow-sm flex items-center gap-4">
                        <div className="w-10 h-10 rounded-lg bg-purple-50 flex items-center justify-center flex-shrink-0">
                            <i className="fas fa-random text-purple-600"></i>
                        </div>
                        <div>
                            <p className="text-xs text-neutral-500 font-medium uppercase tracking-wide">In/Out</p>
                            <p className="text-2xl font-bold text-neutral-800">
                                {filtered.filter(c => c.call_type === 'inbound').length}/{filtered.filter(c => c.call_type === 'outbound').length}
                            </p>
                        </div>
                    </div>
                </div>

                {/* Table */}
                <div className="bg-white rounded-xl border border-neutral-200 shadow-sm overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b border-neutral-200 bg-neutral-50">
                                    <th className="px-6 py-4 text-left text-[10px] font-bold text-neutral-500 uppercase tracking-widest">
                                        Action
                                    </th>
                                    <th className="px-6 py-4 text-left text-[10px] font-bold text-neutral-500 uppercase tracking-widest">
                                        Desk Phone
                                    </th>
                                    <th className="px-6 py-4 text-left text-[10px] font-bold text-neutral-500 uppercase tracking-widest">
                                        Caller
                                    </th>
                                    <th className="px-6 py-4 text-left text-[10px] font-bold text-neutral-500 uppercase tracking-widest">
                                        Receiver
                                    </th>
                                    <th className="px-6 py-4 text-left text-[10px] font-bold text-neutral-500 uppercase tracking-widest">
                                        Member
                                    </th>
                                    <th className="px-6 py-4 text-left text-[10px] font-bold text-neutral-500 uppercase tracking-widest">
                                        Call Group
                                    </th>
                                    <th className="px-6 py-4 text-left text-[10px] font-bold text-neutral-500 uppercase tracking-widest">
                                        Date Time
                                    </th>
                                    <th className="px-6 py-4 text-left text-[10px] font-bold text-neutral-500 uppercase tracking-widest">
                                        Status
                                    </th>
                                    <th className="px-6 py-4 text-left text-[10px] font-bold text-neutral-500 uppercase tracking-widest">
                                        Duration
                                    </th>
                                    <th className="px-6 py-4 text-left text-[10px] font-bold text-neutral-500 uppercase tracking-widest">
                                        Channel
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-neutral-100">
                                {filtered.length === 0 ? (
                                    <tr>
                                        <td colSpan={10} className="px-6 py-16 text-center">
                                            <div className="flex flex-col items-center gap-3">
                                                <div className="w-16 h-16 rounded-full bg-neutral-100 flex items-center justify-center">
                                                    <i className="fas fa-phone-slash text-neutral-400 text-2xl"></i>
                                                </div>
                                                <p className="text-neutral-600 font-medium">No live calls at the moment</p>
                                                <p className="text-neutral-400 text-xs">
                                                    Only active ringing or initiated calls are displayed
                                                </p>
                                            </div>
                                        </td>
                                    </tr>
                                ) : (
                                    filtered.map((call) => {
                                        const callTime = formatCallTime(call.call_start_time || '');
                                        const statusLower = call.call_status.toLowerCase();
                                        const isRinging = ['ringing', 'dialing', 'initiated'].includes(statusLower);
                                        const isAnswered = ['answered', 'picked', 'connected'].includes(statusLower);

                                        return (
                                            <tr
                                                key={call.smartflo_call_id || call.id}
                                                className="hover:bg-neutral-50 transition-colors duration-150"
                                            >
                                                {/* Action */}
                                                <td className="px-6 py-4">
                                                    <div className="flex items-center gap-3">
                                                        <button
                                                            onClick={() => handleAction('monitor', call)}
                                                            className="text-neutral-400 hover:text-primary transition-colors"
                                                            title="Monitor Call"
                                                        >
                                                            <i className="fas fa-headphones-alt text-lg"></i>
                                                        </button>
                                                        <button
                                                            onClick={() => handleAction('transfer', call)}
                                                            className="text-neutral-400 hover:text-primary transition-colors"
                                                            title="Transfer Call"
                                                        >
                                                            <i className="fas fa-exchange-alt text-lg"></i>
                                                        </button>
                                                    </div>
                                                </td>

                                                {/* Desk Phone */}
                                                <td className="px-6 py-4 text-sm font-medium text-neutral-700">
                                                    {call.deskPhone || (call.webhook_metadata as Record<string, unknown>)?.DeskPhone as string || '—'}
                                                </td>

                                                {/* Caller */}
                                                <td className="px-6 py-4 text-sm font-bold text-neutral-900">
                                                    {call.callerNumber || call.caller_number || '—'}
                                                </td>

                                                {/* Receiver */}
                                                <td className="px-6 py-4 text-sm font-medium text-neutral-600">
                                                    {call.receiverNumber || call.called_number || '—'}
                                                </td>

                                                {/* Member */}
                                                <td className="px-6 py-4 text-sm font-bold text-primary">
                                                    {String(call.agentName || call.caller_agent || call.agent_email || call.memberName || '—')}
                                                </td>

                                                {/* Call Group */}
                                                <td className="px-6 py-4 text-sm font-medium text-neutral-600">
                                                    {call.callGroup || '—'}
                                                </td>

                                                {/* Date Time */}
                                                <td className="px-6 py-4">
                                                    <div className="text-xs font-bold text-neutral-800">{callTime.date}</div>
                                                    <div className="text-[10px] text-neutral-400 font-medium uppercase mt-0.5">{callTime.time}</div>
                                                </td>

                                                {/* Status */}
                                                <td className="px-6 py-4">
                                                    <div className="flex items-center gap-2">
                                                        <div className={`w-2 h-2 rounded-full ${isRinging ? 'bg-orange-400 animate-bounce' : isAnswered ? 'bg-green-500 animate-pulse' : 'bg-neutral-300'}`} />
                                                        <span className={`text-[11px] font-bold uppercase tracking-wider ${isRinging ? 'text-orange-700' : isAnswered ? 'text-green-700' : 'text-neutral-500'}`}>
                                                            {call.call_status}
                                                        </span>
                                                    </div>
                                                </td>

                                                {/* Duration */}
                                                <td className="px-6 py-4">
                                                    <span className="text-xs font-bold text-[#15803d] font-mono">
                                                        {formatElapsed(call.call_start_time)}
                                                    </span>
                                                </td>

                                                {/* Channel */}
                                                <td className="px-6 py-4">
                                                    <span className="text-[11px] font-bold text-neutral-500 uppercase bg-neutral-100 px-2 py-1 rounded">
                                                        {call.channel || 'CallerDesk'}
                                                    </span>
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
        </div>
    );
}

import { useState, useEffect, useCallback, useMemo } from 'react'
import { useSocketContext } from '../../hooks/useSocketContext'
import { useProfile } from '../../hooks/useProfile'
import { UserService } from '../../services/userService'
import { toast } from 'sonner'
import StatCard from '../../components/StatCards'
import {
  PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend,
  BarChart, Bar, XAxis, YAxis, CartesianGrid
} from 'recharts'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { motion, AnimatePresence } from 'framer-motion'

interface ActivitySummary {
  category: string;
  durationMinutes: number;
  percentage: number;
  actionCount: number;
}

interface ActivityLog {
  id: string;
  activity_type: string;
  activity_name: string;
  created_at: string;
  details?: Record<string, unknown>;
  profiles?: {
    id: string;
    name: string;
    email: string;
    role: string;
  };
}

interface UserSummary {
  id: string;
  name: string;
  email: string;
  role: string;
}

interface PerformanceData {
  userId: string;
  userName: string;
  totalActiveTimeMinutes: number;
  totalIdleTimeMinutes: number;
  performanceScore: number;
  teamAverageScore: number;
  summaries: ActivitySummary[];
  dailyTrends: { date: string; score: number; teamAvg: number }[];
  dailyLogs: ActivityLog[];
}

export default function ReportsPage() {
  const { data: profile } = useProfile()
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0])
  const [endDate, setEndDate] = useState(new Date().toISOString().split('T')[0])
  const [targetUserId, setTargetUserId] = useState<string>('')
  const [users, setUsers] = useState<UserSummary[]>([])
  const [reportData, setReportData] = useState<PerformanceData | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [isUsersLoading, setIsUsersLoading] = useState(false)
  const [includePageViews, setIncludePageViews] = useState(false)
  const [selectedLog, setSelectedLog] = useState<ActivityLog | null>(null)

  const { socket, isConnected } = useSocketContext()

  // Fetch users if organization or manager
  useEffect(() => {
    const fetchUsers = async () => {
      if (['organization', 'manager', 'administrator'].includes(profile?.role || '')) {
        setIsUsersLoading(true)
        try {
          const fetchedUsers = await UserService.listUsers()
          setUsers(fetchedUsers)
          // Default to self but allow selecting others
          if (profile?.id) setTargetUserId(profile.id)
        } catch (error) {
          console.error('Failed to fetch users:', error)
        } finally {
          setIsUsersLoading(false)
        }
      } else if (profile?.id) {
        // Regular agents can only see their own report
        setTargetUserId(profile.id)
      }
    }

    if (profile) fetchUsers()
  }, [profile])

  const fetchReport = useCallback(async () => {
    if (!socket || !isConnected) {
      toast.error('WebSocket not connected')
      return
    }

    if (!targetUserId && ['organization', 'manager'].includes(profile?.role || '')) {
      toast.error('Please select a user to generate report')
      return
    }

    setIsLoading(true)
    setReportData(null) // Clear old data to prevent showing wrong user info
    try {
      const params = {
        targetUserId: targetUserId || profile?.id,
        startDate: `${startDate}T00:00:00Z`,
        endDate: `${endDate}T23:59:59Z`
      }

      socket.emit('get-performance-report', params, (response: { success: boolean; data?: PerformanceData; error?: string }) => {
        if (response?.success) {
          setReportData(response.data ?? null)
          toast.success('Report generated successfully')
        } else {
          toast.error(response?.error || 'Failed to generate report')
        }
        setIsLoading(false)
      })
    } catch (_error) {
      toast.error('An error occurred while generating report')
      setIsLoading(false)
    }
  }, [startDate, endDate, targetUserId, socket, isConnected, profile])

  const setQuickDate = (preset: 'today' | 'yesterday' | '7days') => {
    const now = new Date();
    const today = now.toISOString().split('T')[0];

    const yesterdayDate = new Date(now);
    yesterdayDate.setDate(now.getDate() - 1);
    const yesterday = yesterdayDate.toISOString().split('T')[0];

    const lastWeekDate = new Date(now);
    lastWeekDate.setDate(now.getDate() - 7);
    const lastWeek = lastWeekDate.toISOString().split('T')[0];

    if (preset === 'today') {
      setStartDate(today)
      setEndDate(today)
    } else if (preset === 'yesterday') {
      setStartDate(yesterday)
      setEndDate(yesterday)
    } else if (preset === '7days') {
      setStartDate(lastWeek)
      setEndDate(today)
    }
  }
  
  const formatDateStr = (dateStr: string) => {
    if (!dateStr) return '';
    const parts = dateStr.split('-');
    if (parts.length !== 3) return dateStr;
    const [y, m, d] = parts;
    return `${d}/${m}/${y}`;
  };

  const formatDateTime = (dateStr: string) => {
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return dateStr;
    const d = String(date.getDate()).padStart(2, '0');
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const y = date.getFullYear();
    let hours = date.getHours();
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const seconds = String(date.getSeconds()).padStart(2, '0');
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12;
    hours = hours ? hours : 12;
    const h = String(hours).padStart(2, '0');
    return `${d}/${m}/${y} ${h}:${minutes}:${seconds} ${ampm}`;
  };

  const handleDownloadPDF = () => {
    if (!reportData) return;
    const doc = new jsPDF();
    const primaryColor: [number, number, number] = [45, 101, 188]; // Maxpine Primary Blue

    // --- BRAND HEADER ---
    doc.setFillColor(primaryColor[0], primaryColor[1], primaryColor[2]);
    doc.rect(0, 0, 210, 45, 'F'); // Top Bar

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(26);
    doc.setFont('helvetica', 'bold');
    doc.text('PERFORMANCE ANALYTICS', 105, 22, { align: 'center' });

    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`REPORT PERIOD: ${formatDateStr(startDate)} to ${formatDateStr(endDate)}`, 105, 32, { align: 'center' });

    // --- EXECUTIVE SUMMARY SECTION ---
    doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text('EXECUTIVE SUMMARY', 15, 60);

    // Horizontal Line
    doc.setDrawColor(230, 230, 230);
    doc.line(15, 64, 195, 64);

    doc.setTextColor(60, 60, 60);
    doc.setFontSize(11);
    doc.setFont('helvetica', 'normal');

    const summaryData = [
      ['Team Member:', reportData.userName],
      ['Efficiency Score:', `${reportData.performanceScore}/100`],
      ['Total Working Hours:', `${Math.floor((reportData.totalActiveTimeMinutes + reportData.totalIdleTimeMinutes) / 60)}h ${(reportData.totalActiveTimeMinutes + reportData.totalIdleTimeMinutes) % 60}m`],
      ['Active CRM Engagement:', `${Math.floor(reportData.totalActiveTimeMinutes / 60)}h ${reportData.totalActiveTimeMinutes % 60}m`],
      ['Estimated Idle Time:', `${Math.floor(reportData.totalIdleTimeMinutes / 60)}h ${reportData.totalIdleTimeMinutes % 60}m`],
      ['Unique Leads Viewed:', leadDealMetrics ? `${leadDealMetrics.viewedLeadsList.length}` : '0'],
      ['Unique Leads Attended:', leadDealMetrics ? `${leadDealMetrics.attendedLeadsCount}` : '0']
    ];

    let yPos = 75;
    summaryData.forEach(([label, value]) => {
      doc.setFont('helvetica', 'bold');
      doc.text(label, 15, yPos);
      doc.setFont('helvetica', 'normal');
      doc.text(value, 65, yPos);
      yPos += 8;
    });

    // --- ACTIVITY BREAKDOWN SECTION ---
    doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text('GRANULAR ACTIVITY BREAKDOWN', 15, yPos + 10);

    const tableData = reportData.summaries.map(s => [
      s.category,
      `${s.durationMinutes}m`,
      `${s.actionCount} Events`,
      `${s.percentage}%`
    ]);

    autoTable(doc, {
      startY: yPos + 17,
      head: [['Work Category', 'Duration', 'Actions', 'Share']],
      body: tableData,
      headStyles: {
        fillColor: primaryColor,
        textColor: [255, 255, 255],
        fontSize: 10,
        fontStyle: 'bold',
        halign: 'center'
      },
      bodyStyles: {
        fontSize: 9,
        textColor: [50, 50, 50],
        halign: 'center'
      },
      columnStyles: {
        0: { halign: 'left', fontStyle: 'bold' }
      },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      margin: { left: 15, right: 15 }
    });

    // --- LEADS VIEWED SECTION ---
    const finalYAfterBreakdown = (doc as any).lastAutoTable.finalY || (yPos + 50);
    
    if (leadDealMetrics && leadDealMetrics.attendedLeadsList.length > 0) {
      let currentY = finalYAfterBreakdown + 15;
      if (currentY > 260) {
        doc.addPage();
        currentY = 20;
      }
      doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
      doc.setFontSize(16);
      doc.setFont('helvetica', 'bold');
      doc.text('LEADS ATTENDED', 15, currentY);

      const attendedLeadsData = leadDealMetrics.attendedLeadsList.map((l, index) => [
        (index + 1).toString(),
        l.name
      ]);

      autoTable(doc, {
        startY: currentY + 7,
        head: [['#', 'Lead Name']],
        body: attendedLeadsData,
        headStyles: {
          fillColor: primaryColor,
          textColor: [255, 255, 255],
          fontSize: 10,
          fontStyle: 'bold',
          halign: 'center'
        },
        bodyStyles: {
          fontSize: 9,
          textColor: [50, 50, 50],
          halign: 'center'
        },
        columnStyles: {
          0: { cellWidth: 20 },
          1: { cellWidth: 'auto', halign: 'left' }
        },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        margin: { left: 15, right: 15 }
      });
    }

    // --- ACTIVITY LOGS (TIMELINE) SECTION ---
    const filteredLogs = reportData.dailyLogs.filter((log: ActivityLog) => 
      includePageViews || (log.activity_type || '').toLowerCase() !== 'page_view'
    );

    if (filteredLogs.length > 0) {
      doc.addPage();
      
      // --- PAGE HEADER (for new page) ---
      doc.setFillColor(primaryColor[0], primaryColor[1], primaryColor[2]);
      doc.rect(0, 0, 210, 25, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(14);
      doc.text('DETAILED ACTIVITY TIMELINE', 105, 16, { align: 'center' });

      // Smart detail formatter for PDF (matching UI logic)
      const formatDetailValue = (key: string, val: unknown): string | null => {
        const skipKeys = ['method', 'status', 'endpoint', 'module', 'session_id'];
        if (skipKeys.includes(key)) return null;
        const strVal = String(val || '');
        if (/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(strVal)) return null;
        if (/^cd_[0-9a-f]{8}-/i.test(strVal)) return null;
        if (/Id$|_id$/i.test(key) && /^[0-9a-f-]+$/i.test(strVal)) return null;
        
        let keyLabel = key.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').replace(/^\w/, (c: string) => c.toUpperCase()).trim();
        
        if (key === 'pathname') keyLabel = 'Path';
        if (key === 'search') keyLabel = 'Search';

        if ((key.includes('amount') || key.includes('budget') || key.includes('value') || key.includes('price')) && !isNaN(Number(val))) {
          return `${keyLabel}: ₹${Number(val).toLocaleString('en-IN')}`;
        }
        if (key === 'count' && !isNaN(Number(val))) return `${Number(val)} items`;
        if (key === 'format') return `Format: ${String(val).toUpperCase()}`;
        if (typeof val === 'string' && val.length > 0 && val.length < 100) return `${keyLabel}: ${val}`;
        if (typeof val === 'number') return `${keyLabel}: ${val}`;
        return null;
      };

      const logTableHead = targetUserId 
        ? [['Time', 'Action Taken', 'Specific Details']]
        : [['Time', 'User', 'Action Taken', 'Specific Details']];

      const logTableData = filteredLogs.map((log: ActivityLog) => {
        const details = log.details || {};
        const detailParts = Object.entries(details)
          .map(([k, v]) => formatDetailValue(k, v))
          .filter(Boolean) as string[];
        
        const detailString = detailParts.length > 0 ? detailParts.join(' • ') : (details.module || '—');
        const displayName = (log.activity_name || 'Unknown Action').replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase());
        const time = formatDateTime(log.created_at);

        return targetUserId
          ? [time, displayName, detailString]
          : [time, log.profiles?.name || 'Unknown', displayName, detailString];
      });

      autoTable(doc, {
        startY: 35,
        head: logTableHead,
        body: logTableData,
        headStyles: {
          fillColor: [70, 70, 70],
          textColor: [255, 255, 255],
          fontSize: 10,
          fontStyle: 'bold'
        },
        bodyStyles: {
          fontSize: 8,
          textColor: [40, 40, 40]
        },
        columnStyles: targetUserId ? {
          0: { cellWidth: 30 },
          1: { cellWidth: 60, fontStyle: 'bold' },
          2: { cellWidth: 'auto' }
        } : {
          0: { cellWidth: 25 },
          1: { cellWidth: 35, fontStyle: 'bold' },
          2: { cellWidth: 45, fontStyle: 'bold' },
          3: { cellWidth: 'auto' }
        },
        alternateRowStyles: { fillColor: [250, 250, 250] },
        margin: { left: 15, right: 15 }
      });
    }

    // --- FOOTER ---
    const pageCount = (doc as jsPDF & { internal: { getNumberOfPages: () => number } }).internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFontSize(8);
      doc.setTextColor(150, 150, 150);

      // Divider line
      doc.setDrawColor(240, 240, 240);
      doc.line(15, 282, 195, 282);

      doc.text('CONFIDENTIAL - FOR INTERNAL MANAGEMENT USE ONLY', 105, 287, { align: 'center' });
      doc.setFontSize(7);
      doc.text(`Generated by Maxpine CRM System • ${formatDateTime(new Date().toISOString())}`, 15, 292);
      doc.text(`Page ${i} of ${pageCount}`, 195, 292, { align: 'right' });
    }

    doc.save(`Performance_Report_${reportData.userName.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.pdf`);
  };

  const handleDownloadCSV = () => {
    if (!reportData) return;

    let csvContent = "data:text/csv;charset=utf-8,";
    const headers = targetUserId 
      ? ["Timestamp", "Activity Type", "Activity Name", "Details"]
      : ["Timestamp", "User", "Activity Type", "Activity Name", "Details"];
    
    csvContent += headers.join(",") + "\n";

    const logsToExport = reportData.dailyLogs.filter(log => 
      includePageViews || (log.activity_type || '').toLowerCase() !== 'page_view'
    );

    logsToExport.forEach(log => {
      const details = JSON.stringify(log.details || {}).replace(/"/g, '""');
      const row = targetUserId
        ? [
            formatDateTime(log.created_at),
            log.activity_type,
            `"${log.activity_name.replace(/"/g, '""')}"`,
            `"${details}"`
          ]
        : [
            formatDateTime(log.created_at),
            `"${(log.profiles?.name || 'Unknown').replace(/"/g, '""')}"`,
            log.activity_type,
            `"${log.activity_name.replace(/"/g, '""')}"`,
            `"${details}"`
          ];
      csvContent += row.join(",") + "\n";
    });

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Activity_Logs_${reportData.userName}_${startDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  const leadDealMetrics = useMemo(() => {
    if (!reportData) return null;
    
    const attendedLeads = new Map<string, string>(); // leadId -> leadName
    const viewedLeads = new Map<string, string>(); // leadId -> leadName
    
    reportData.dailyLogs.forEach((log: ActivityLog) => {
      const type = (log.activity_type || '').toLowerCase();
      const name = (log.activity_name || '').toLowerCase();
      let detailsObj = log.details || {};
      if (typeof log.details === 'string') {
        try { detailsObj = JSON.parse(log.details); } catch (e) {}
      }

      let leadId = detailsObj.lead_id || detailsObj.leadId || detailsObj.id;
      let dealId = detailsObj.deal_id || detailsObj.dealId;

      if (detailsObj.targetId) {
        if (name.includes('deal') || detailsObj.endpoint?.includes('deal') || detailsObj.module?.toLowerCase().includes('deal')) {
          dealId = detailsObj.targetId;
        } else {
          leadId = detailsObj.targetId;
        }
      }

      // Retroactive fallback: older API-intercepted logs stripped the UUID but kept the name in the activity_name (e.g. "Updated leads: John")
      if (!leadId && !dealId && type === 'action' && name.includes(':')) {
         const fallbackId = name.split(':')[1].trim();
         if (fallbackId) {
           if (name.includes('deal')) dealId = fallbackId;
           else leadId = fallbackId;
         }
      }

      const leadName = detailsObj.lead_name || detailsObj.leadName || detailsObj.name || detailsObj.fullName || detailsObj.full_name || 'Unknown Lead';

      // Extract IDs from page_view paths if not explicitly set
      if (type === 'page_view' && detailsObj.pathname) {
        const path = detailsObj.pathname as string;
        // More forgiving regex: /leads/profile/:id, /lead_profile/:id, /lead/:id
        const leadMatch = path.match(/\/(?:leads?|lead_profile)(?:\/profile)?\/([a-zA-Z0-9-_]+)/);
        if (leadMatch && leadMatch[1]) leadId = leadMatch[1];
        
        // Match /deals/profile/:id
        const dealMatch = path.match(/\/(?:deals?|deal_profile)(?:\/profile)?\/([a-zA-Z0-9-_]+)/);
        if (dealMatch && dealMatch[1]) dealId = dealMatch[1];
      }

      const isView = name.includes('view') || type === 'page_view';

      if (!isView) {
        if (leadId) {
          const idStr = String(leadId);
          if (!attendedLeads.has(idStr) || attendedLeads.get(idStr) === 'Unknown Lead' || attendedLeads.get(idStr)?.startsWith('Lead ')) {
             attendedLeads.set(idStr, leadName !== 'Unknown Lead' ? String(leadName) : `Lead ${idStr.substring(0, 6)}`);
          }
        } else if (dealId) {
          const idStr = String(dealId);
          if (!attendedLeads.has(idStr) || attendedLeads.get(idStr) === 'Unknown Lead' || attendedLeads.get(idStr)?.startsWith('Deal ')) {
             attendedLeads.set(idStr, leadName !== 'Unknown Lead' ? String(leadName) : `Deal ${idStr.substring(0, 6)}`);
          }
        }
      } else {
        if (leadId) {
          const idStr = String(leadId);
          if (!viewedLeads.has(idStr) || viewedLeads.get(idStr) === 'Unknown Lead' || viewedLeads.get(idStr)?.startsWith('Lead ')) {
             viewedLeads.set(idStr, leadName !== 'Unknown Lead' ? String(leadName) : `Lead ${idStr.substring(0, 6)}`);
          }
        }
      }
    });

    return {
      attendedLeadsCount: attendedLeads.size,
      attendedLeadsList: Array.from(attendedLeads.entries()).map(([id, name]) => ({ id, name })),
      viewedLeadsList: Array.from(viewedLeads.entries()).map(([id, name]) => ({ id, name }))
    };
  }, [reportData]);

  const COLORS = [
    'var(--color-chart-blue-light)',
    'var(--color-chart-green-light)',
    'var(--color-chart-orange-light)',
    'var(--color-chart-purple-light)',
    'var(--color-primary-400)',
    'var(--color-info-dark)'
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="mx-auto w-full max-w-7xl px-4 py-8"
    >
      {/* HEADER */}
      <div className="mb-10">
        <div className="flex items-center gap-5 mb-2">
          <div className="w-14 h-14 bg-primary rounded-lg flex items-center justify-center text-white shadow-xl shadow-primary/30 shrink-0 transform -rotate-3 hover:rotate-0 transition-transform duration-300">
            <i className="fas fa-chart-line text-2xl"></i>
          </div>
          <div>
            <h1 className="text-4xl font-black text-neutral-900 tracking-tight leading-none mb-1">
              Activity & Performance Reports
            </h1>
            <p className="text-lg text-neutral-500 font-medium tracking-tight">
              Deep-dive into time distribution and work efficiency metrics.
            </p>
          </div>
        </div>
      </div>

      {/* FILTERS PANEL */}
      <div className="bg-white/90 backdrop-blur-xl p-12 rounded-xl shadow-2xl shadow-neutral-200/50 border border-white/50 mb-16 overflow-visible relative z-10">
        <div className="max-w-5xl mx-auto flex flex-col items-center gap-10">

          {/* QUICK PRESETS */}
          <div className="flex flex-col items-center gap-4">
            <span className="text-[11px] font-black text-neutral-400 uppercase tracking-[0.3em] mb-1">Quick Filters</span>
            <div className="flex p-2 bg-neutral-100/80 rounded-lg gap-2 border border-neutral-200/30">
              {['today', 'yesterday', '7days'].map(preset => {
                const todayStr = new Date().toISOString().split('T')[0];
                const yesterdayStr = new Date(Date.now() - 86400000).toISOString().split('T')[0];
                const sevenDaysStr = new Date(Date.now() - 7 * 86400000).toISOString().split('T')[0];

                const isActive =
                  (preset === 'today' && startDate === todayStr && endDate === todayStr) ||
                  (preset === 'yesterday' && startDate === yesterdayStr && endDate === yesterdayStr) ||
                  (preset === '7days' && startDate === sevenDaysStr && endDate === todayStr);

                return (
                  <button
                    key={preset}
                    onClick={() => setQuickDate(preset as 'today' | 'yesterday' | '7days')}
                    className={`px-8 py-3 rounded-md text-[11px] font-black transition-all uppercase tracking-widest ${isActive
                      ? 'bg-primary text-white shadow-xl shadow-primary/30 scale-105'
                      : 'text-neutral-500 hover:bg-white hover:text-primary'
                      }`}
                  >
                    {preset}
                  </button>
                )
              })}
            </div>
          </div>

          {/* MAIN CONTROLS */}
          <div className="w-full flex flex-wrap lg:flex-nowrap items-end justify-center gap-5">
            {['organization', 'manager', 'administrator'].includes(profile?.role || '') && (
              <div className="flex-1 min-w-[240px] space-y-3">
                <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-4">Analyze Member</label>
                <div className="relative group">
                  <select
                    value={targetUserId}
                    onChange={(e) => setTargetUserId(e.target.value)}
                    disabled={isUsersLoading}
                    className="block w-full h-[64px] px-8 bg-primary/5 border-2 border-primary/20 rounded-lg focus:border-primary focus:bg-white outline-none text-neutral-700 font-black shadow-sm transition-all appearance-none cursor-pointer group-hover:border-primary/40"
                  >
                    <option value="">Select a user...</option>
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>{u.name}</option>
                    ))}
                  </select>
                  <div className="absolute right-6 top-1/2 -translate-y-1/2 pointer-events-none text-primary/50">
                    <i className="fas fa-chevron-down"></i>
                  </div>
                </div>
              </div>
            )}

            <div className="flex-[2] min-w-[400px] space-y-3">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest text-center block">Selected Period</label>
              <div className="flex items-center gap-4">
                <div className="relative flex-1 group">
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="block w-full h-[64px] px-6 bg-primary/5 border-2 border-primary/20 rounded-lg focus:border-primary focus:bg-white outline-none font-black text-primary shadow-[0_0_20px_rgba(45,101,188,0.05)] transition-all group-hover:border-primary/40"
                  />
                </div>
                <div className="text-neutral-300 font-black text-xs">TO</div>
                <div className="relative flex-1 group">
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="block w-full h-[64px] px-6 bg-primary/5 border-2 border-primary/20 rounded-lg focus:border-primary focus:bg-white outline-none font-black text-primary shadow-[0_0_20px_rgba(45,101,188,0.05)] transition-all group-hover:border-primary/40"
                  />
                </div>
              </div>
            </div>

            <button
              onClick={fetchReport}
              disabled={isLoading}
              className="h-[64px] px-12 bg-primary text-white rounded-lg font-black text-xs uppercase tracking-[0.2em] hover:bg-primary-dark transition-all active:scale-95 disabled:opacity-50 shadow-xl shadow-primary/30 flex items-center justify-center gap-3 whitespace-nowrap"
            >
              {isLoading ? <i className="fas fa-spinner fa-spin"></i> : <i className="fas fa-search"></i>}
              Analyze
            </button>
          </div>

          <AnimatePresence>
            {reportData && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex gap-6 mt-2"
              >
                <button
                  onClick={handleDownloadPDF}
                  className="px-8 py-4 bg-emerald-50 text-emerald-600 rounded-md font-black text-[10px] uppercase tracking-widest hover:bg-emerald-600 hover:text-white transition-all flex items-center gap-3 border-2 border-emerald-100/50 shadow-lg shadow-emerald-500/5"
                >
                  <i className="fas fa-file-pdf text-sm"></i> Download PDF
                </button>
                <button
                  onClick={handleDownloadCSV}
                  className="px-8 py-4 bg-blue-50 text-blue-600 rounded-md font-black text-[10px] uppercase tracking-widest hover:bg-blue-600 hover:text-white transition-all flex items-center gap-3 border-2 border-blue-100/50 shadow-lg shadow-blue-500/5"
                >
                  <i className="fas fa-file-csv text-sm"></i> Export CSV
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {reportData ? (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-8"
        >
          {/* STATS */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <StatCard
              title="Total Working Hours"
              value={
                <div className="flex items-baseline gap-1">
                  <span>{Math.floor((reportData.totalActiveTimeMinutes + reportData.totalIdleTimeMinutes) / 60)}</span>
                  <span className="text-sm text-neutral-400 font-bold uppercase">h</span>
                  <span className="ml-1">{(reportData.totalActiveTimeMinutes + reportData.totalIdleTimeMinutes) % 60}</span>
                  <span className="text-sm text-neutral-400 font-bold uppercase">m</span>
                </div>
              }
              subtext="Full shift span"
              icon="fas fa-business-time"
              variant="primary"
            />

            <StatCard
              title="Performance Score"
              value={
                <div className="flex items-baseline gap-1">
                  <span>{reportData.performanceScore}</span>
                  <span className="text-sm text-neutral-400 font-bold">/100</span>
                </div>
              }
              subtext="Based on activity density"
              icon="fas fa-trophy"
              variant="success"
            />

            <StatCard
              title="Active Work Time"
              value={
                <div className="flex items-baseline gap-1">
                  <span>{Math.floor(reportData.totalActiveTimeMinutes / 60)}</span>
                  <span className="text-sm text-neutral-400 font-bold uppercase">h</span>
                  <span className="ml-1">{reportData.totalActiveTimeMinutes % 60}</span>
                  <span className="text-sm text-neutral-400 font-bold uppercase">m</span>
                </div>
              }
              subtext="Actual CRM interaction"
              icon="fas fa-user-clock"
              variant="info"
            />

            <StatCard
              title="Activity Types"
              value={
                <div className="flex items-baseline gap-2">
                  <span>{reportData.summaries.length}</span>
                  <span className="text-sm text-neutral-400 font-bold">Categories</span>
                </div>
              }
              subtext="Diverse tasks identified"
              icon="fas fa-tags"
              variant="warning"
            />
          </div>

          {/* LEAD & DEAL METRICS */}
          {leadDealMetrics && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <StatCard
                title="Unique Leads Viewed"
                value={leadDealMetrics.viewedLeadsList.length}
                subtext="Distinct profiles opened"
                icon="fas fa-eye"
                variant="info"
              />
              <StatCard
                title="Unique Leads Attended"
                value={leadDealMetrics.attendedLeadsCount}
                subtext="Distinct leads modified/called/updated"
                icon="fas fa-user-check"
                variant="primary"
              />
            </div>
          )}

          {/* ATTENDED LEADS LIST */}
          {leadDealMetrics && leadDealMetrics.attendedLeadsList.length > 0 && (
            <div className="bg-white p-8 rounded-xl shadow-xl shadow-neutral-200/30 border border-neutral-100">
               <h3 className="text-xl font-black text-neutral-800 tracking-tight mb-4">
                 <i className="fas fa-list-ul mr-2 text-primary"></i> Leads Attended
               </h3>
               <div className="flex flex-wrap gap-2">
                 {leadDealMetrics.attendedLeadsList.map(lead => (
                   <span key={lead.id} className="px-3 py-1.5 bg-neutral-50 text-neutral-700 rounded-full text-xs font-bold border border-neutral-200 shadow-sm">
                     {lead.name}
                   </span>
                 ))}
               </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
            {/* PIE CHART */}
            <motion.div
              whileHover={{ y: -5 }}
              className="bg-white p-10 rounded-xl shadow-xl shadow-neutral-200/30 border border-neutral-100"
            >
              <div className="flex items-center justify-between mb-8">
                <h3 className="text-2xl font-black text-neutral-800 tracking-tight">Time Distribution</h3>
                <i className="fas fa-chart-pie text-neutral-300 text-xl"></i>
              </div>
              <div className="h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={reportData.summaries.filter((s: ActivitySummary) => s.percentage > 0)}
                      dataKey="percentage"
                      nameKey="category"
                      cx="50%"
                      cy="50%"
                      outerRadius={100}
                    >
                      {reportData.summaries.filter((s: ActivitySummary) => s.percentage > 0).map((_entry: ActivitySummary, index: number) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip 
                      formatter={(value: string | number | (string | number)[] | undefined, _name: string | number | undefined, item: { payload: ActivitySummary }) => [
                        `${value}% (${item.payload.durationMinutes}m)`,
                        item.payload.category
                      ]}
                    />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </motion.div>

            {/* BAR CHART */}
            <motion.div
              whileHover={{ y: -5 }}
              className="bg-white p-10 rounded-xl shadow-xl shadow-neutral-200/30 border border-neutral-100"
            >
              <div className="flex items-center justify-between mb-8">
                <h3 className="text-2xl font-black text-neutral-800 tracking-tight">Action Volume</h3>
                <i className="fas fa-chart-bar text-neutral-300 text-xl"></i>
              </div>
              <div className="h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={reportData.summaries}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-gray-100)" />
                    <XAxis dataKey="category" hide />
                    <YAxis stroke="var(--color-gray-400)" fontSize={12} />
                    <Tooltip
                      contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                    />
                    <Bar dataKey="actionCount" fill="var(--color-primary)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </motion.div>
          </div>

          {/* TABLE */}
          <div className="bg-white rounded-xl shadow-2xl shadow-neutral-200/50 border border-neutral-100 overflow-hidden">
            <div className="px-10 py-8 border-b border-neutral-50 bg-neutral-50/30 flex items-center justify-between">
              <h3 className="font-black text-2xl text-neutral-800 tracking-tight">Detailed Activity Log</h3>
              <span className="text-xs font-bold px-4 py-2 bg-primary/10 text-primary rounded-full uppercase tracking-widest">
                Granular Breakdown
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="text-[10px] uppercase font-black text-neutral-400 border-b border-neutral-50 tracking-[0.2em]">
                    <th className="px-10 py-6">Work Category</th>
                    <th className="px-10 py-6 text-center">Duration</th>
                    <th className="px-10 py-6 text-center">Total Actions</th>
                    <th className="px-10 py-6">Intensity & Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-50/50">
                  {reportData.summaries.map((s, i) => (
                    <tr key={i} className="hover:bg-neutral-50/80 transition-colors group">
                      <td className="px-10 py-7 font-black text-neutral-700 text-lg">{s.category}</td>
                      <td className="px-10 py-7 text-center">
                        <span className="font-bold text-neutral-600 bg-neutral-100 px-3 py-1 rounded-lg text-sm">{s.durationMinutes}m</span>
                      </td>
                      <td className="px-10 py-7 text-center font-bold text-neutral-500">{s.actionCount} events</td>
                      <td className="px-10 py-7">
                        <div className="flex items-center gap-4">
                          <div className="flex-1 h-3 bg-neutral-100 rounded-full overflow-hidden shadow-inner">
                            <motion.div
                              initial={{ width: 0 }}
                              animate={{ width: `${s.percentage}%` }}
                              transition={{ duration: 1, delay: i * 0.1 }}
                              className="h-full bg-primary"
                            />
                          </div>
                          <span className="text-sm font-black text-neutral-800 w-10 text-right">{s.percentage}%</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* DETAILED ACTIVITY TIMELINE */}
          <div className="bg-white rounded-xl shadow-2xl shadow-neutral-200/50 border border-neutral-100 overflow-hidden">
            <div className="px-10 py-8 border-b border-neutral-50 bg-neutral-50/30 flex items-center justify-between">
              <div className="flex items-center gap-8">
                <div>
                  <h3 className="font-black text-2xl text-neutral-800 tracking-tight">Complete Activity Timeline</h3>
                  <p className="text-xs text-neutral-400 mt-1">Every action performed during the selected period</p>
                </div>
                <div className="h-10 w-[1px] bg-neutral-200 hidden md:block"></div>
                <div 
                  onClick={() => setIncludePageViews(!includePageViews)}
                  className="flex items-center gap-3 cursor-pointer select-none group"
                >
                  <div className={`relative flex items-center w-12 h-6 p-1 rounded-full transition-all duration-500 ease-in-out ${
                    includePageViews ? 'bg-primary shadow-inner shadow-black/10' : 'bg-neutral-200'
                  }`}>
                    <div className={`w-4 h-4 bg-white rounded-full shadow-md transform transition-all duration-500 ease-in-out flex items-center justify-center ${
                      includePageViews ? 'translate-x-6' : 'translate-x-0'
                    }`}>
                      <i className={`fas ${includePageViews ? 'fa-eye text-primary' : 'fa-eye-slash text-neutral-400'} text-[8px]`}></i>
                    </div>
                  </div>
                  <span className={`text-[10px] font-black uppercase tracking-widest transition-colors duration-300 ${
                    includePageViews ? 'text-primary' : 'text-neutral-500 group-hover:text-neutral-700'
                  }`}>
                    Include Page Views
                  </span>
                </div>
              </div>
              <span className="text-xs font-bold px-4 py-2 bg-primary/10 text-primary rounded-full uppercase tracking-widest">
                {reportData.dailyLogs.filter((l: ActivityLog) => includePageViews || (l.activity_type || '').toLowerCase() !== 'page_view').length} Actions
              </span>
            </div>
            <div className="overflow-x-auto max-h-[600px] overflow-y-auto">
              <table className="w-full text-left">
                <thead className="sticky top-0 bg-white z-10">
                  <tr className="text-[10px] uppercase font-black text-neutral-400 border-b border-neutral-100 tracking-[0.2em]">
                    <th className="px-8 py-5 w-12"></th>
                    <th className="px-4 py-5">Timestamp</th>
                    {!targetUserId && <th className="px-4 py-5">User</th>}
                    <th className="px-4 py-5">Action</th>
                    <th className="px-4 py-5">Type</th>
                    <th className="px-4 py-5">Details</th>
                    <th className="px-8 py-5 text-right">More</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-50/50">
                  {reportData.dailyLogs
                    .filter((log: ActivityLog) => includePageViews || (log.activity_type || '').toLowerCase() !== 'page_view')
                    .map((log: ActivityLog, i: number) => {
                    const name = (log.activity_name || '').toLowerCase();
                    const type = (log.activity_type || '').toLowerCase();
                    
                    // Icon & color mapping
                    let icon = 'fas fa-circle';
                    let iconColor = 'text-neutral-400';
                    let bgColor = 'bg-neutral-50';
                    
                    if (name.includes('lead_created') || name.includes('create_lead')) {
                      icon = 'fas fa-user-plus'; iconColor = 'text-emerald-500'; bgColor = 'bg-emerald-50';
                    } else if (name.includes('lead_deleted') || name.includes('bulk_leads_deleted')) {
                      icon = 'fas fa-user-minus'; iconColor = 'text-red-500'; bgColor = 'bg-red-50';
                    } else if (name.includes('bulk_leads_assigned')) {
                      icon = 'fas fa-users-cog'; iconColor = 'text-indigo-500'; bgColor = 'bg-indigo-50';
                    } else if (name.includes('lead_reassigned')) {
                      icon = 'fas fa-user-edit'; iconColor = 'text-orange-500'; bgColor = 'bg-orange-50';
                    } else if (name.includes('lead_assigned')) {
                      icon = 'fas fa-user-tag'; iconColor = 'text-blue-500'; bgColor = 'bg-blue-50';
                    } else if (name.includes('lead_field_updated')) {
                      icon = 'fas fa-pencil-alt'; iconColor = 'text-amber-500'; bgColor = 'bg-amber-50';
                    } else if (name.includes('lead_updated')) {
                      icon = 'fas fa-user-check'; iconColor = 'text-teal-500'; bgColor = 'bg-teal-50';
                    } else if (name.includes('lead_status') || name.includes('status_change')) {
                      icon = 'fas fa-exchange-alt'; iconColor = 'text-amber-500'; bgColor = 'bg-amber-50';
                    } else if (name.includes('lead_converted') || name.includes('convert_to_deal')) {
                      icon = 'fas fa-random'; iconColor = 'text-purple-500'; bgColor = 'bg-purple-50';
                    } else if (name.includes('leads_exported')) {
                      icon = 'fas fa-file-export'; iconColor = 'text-cyan-500'; bgColor = 'bg-cyan-50';
                    } else if (name.includes('follow_up')) {
                      icon = 'fas fa-bell'; iconColor = 'text-orange-500'; bgColor = 'bg-orange-50';
                    } else if (name.includes('lead')) {
                      icon = 'fas fa-address-book'; iconColor = 'text-blue-400'; bgColor = 'bg-blue-50';
                    } else if (name.includes('deal_won') || name.includes('closed won')) {
                      icon = 'fas fa-trophy'; iconColor = 'text-yellow-500'; bgColor = 'bg-yellow-50';
                    } else if (name.includes('deal_lost') || name.includes('closed lost')) {
                      icon = 'fas fa-times-circle'; iconColor = 'text-red-500'; bgColor = 'bg-red-50';
                    } else if (name.includes('deal_stage_changed') || name.includes('stage_change')) {
                      icon = 'fas fa-layer-group'; iconColor = 'text-violet-500'; bgColor = 'bg-violet-50';
                    } else if (name.includes('deals_exported')) {
                      icon = 'fas fa-file-export'; iconColor = 'text-cyan-600'; bgColor = 'bg-cyan-50';
                    } else if (name.includes('deal_deleted') || name.includes('bulk_deals_deleted')) {
                      icon = 'fas fa-trash-alt'; iconColor = 'text-red-500'; bgColor = 'bg-red-50';
                    } else if (name.includes('deal_created') || name.includes('deal_updated') || name.includes('deal')) {
                      icon = 'fas fa-handshake'; iconColor = 'text-indigo-500'; bgColor = 'bg-indigo-50';
                    } else if (name.includes('task_completed') || name.includes('complete_task')) {
                      icon = 'fas fa-check-circle'; iconColor = 'text-emerald-500'; bgColor = 'bg-emerald-50';
                    } else if (name.includes('task_created') || name.includes('create_task')) {
                      icon = 'fas fa-plus-circle'; iconColor = 'text-blue-500'; bgColor = 'bg-blue-50';
                    } else if (name.includes('task_viewed')) {
                      icon = 'fas fa-eye'; iconColor = 'text-cyan-500'; bgColor = 'bg-cyan-50';
                    } else if (name.includes('task_updated')) {
                      icon = 'fas fa-edit'; iconColor = 'text-amber-500'; bgColor = 'bg-amber-50';
                    } else if (name.includes('task')) {
                      icon = 'fas fa-tasks'; iconColor = 'text-teal-500'; bgColor = 'bg-teal-50';
                    } else if (name.includes('call_initiated') || name.includes('make_call') || name.includes('outbound')) {
                      icon = 'fas fa-phone-alt'; iconColor = 'text-green-500'; bgColor = 'bg-green-50';
                    } else if (name.includes('call_completed')) {
                      icon = 'fas fa-phone-slash'; iconColor = 'text-green-600'; bgColor = 'bg-green-50';
                    } else if (name.includes('call_missed') || name.includes('missed')) {
                      icon = 'fas fa-phone-slash'; iconColor = 'text-red-400'; bgColor = 'bg-red-50';
                    } else if (name.includes('call')) {
                      icon = 'fas fa-phone'; iconColor = 'text-green-500'; bgColor = 'bg-green-50';
                    } else if (name.includes('attendance') || name.includes('check_in') || name.includes('checkin')) {
                      icon = 'fas fa-fingerprint'; iconColor = 'text-violet-500'; bgColor = 'bg-violet-50';
                    } else if (name.includes('inventory') || name.includes('project operation') || name.includes('plot') || name.includes('unit')) {
                      icon = 'fas fa-building'; iconColor = 'text-sky-500'; bgColor = 'bg-sky-50';
                    } else if (name.includes('employee')) {
                      icon = 'fas fa-id-badge'; iconColor = 'text-blue-600'; bgColor = 'bg-blue-50';
                    } else if (name.includes('department')) {
                      icon = 'fas fa-sitemap'; iconColor = 'text-purple-500'; bgColor = 'bg-purple-50';
                    } else if (name.includes('leave')) {
                      icon = 'fas fa-calendar-minus'; iconColor = 'text-orange-500'; bgColor = 'bg-orange-50';
                    } else if (name.includes('payroll') || name.includes('salary')) {
                      icon = 'fas fa-money-bill-wave'; iconColor = 'text-green-600'; bgColor = 'bg-green-50';
                    } else if (name.includes('appraisal')) {
                      icon = 'fas fa-star'; iconColor = 'text-yellow-500'; bgColor = 'bg-yellow-50';
                    } else if (name.includes('performance') || name.includes('kpi')) {
                      icon = 'fas fa-chart-line'; iconColor = 'text-indigo-500'; bgColor = 'bg-indigo-50';
                    } else if (name.includes('feedback')) {
                      icon = 'fas fa-comment-dots'; iconColor = 'text-pink-500'; bgColor = 'bg-pink-50';
                    } else if (name.includes('document_uploaded') || name.includes('file upload')) {
                      icon = 'fas fa-cloud-upload-alt'; iconColor = 'text-emerald-600'; bgColor = 'bg-emerald-50';
                    } else if (name.includes('document_deleted')) {
                      icon = 'fas fa-file-excel'; iconColor = 'text-red-500'; bgColor = 'bg-red-50';
                    } else if (name.includes('document')) {
                      icon = 'fas fa-file-alt'; iconColor = 'text-amber-600'; bgColor = 'bg-amber-50';
                    } else if (name.includes('boarding') || name.includes('onboarding') || name.includes('offboarding')) {
                      icon = 'fas fa-door-open'; iconColor = 'text-teal-500'; bgColor = 'bg-teal-50';
                    } else if (name.includes('independent') || name.includes('channel partner')) {
                      icon = 'fas fa-user-friends'; iconColor = 'text-cyan-500'; bgColor = 'bg-cyan-50';
                    } else if (name.includes('integration') || name.includes('webhook')) {
                      icon = 'fas fa-puzzle-piece'; iconColor = 'text-purple-600'; bgColor = 'bg-purple-50';
                    } else if (name.includes('whatsapp')) {
                      icon = 'fab fa-whatsapp'; iconColor = 'text-green-500'; bgColor = 'bg-green-50';
                    } else if (name.includes('assignment rule') || name.includes('auto assignment') || name.includes('lead rule')) {
                      icon = 'fas fa-cogs'; iconColor = 'text-slate-500'; bgColor = 'bg-slate-50';
                    } else if (name.includes('organization')) {
                      icon = 'fas fa-briefcase'; iconColor = 'text-blue-700'; bgColor = 'bg-blue-50';
                    } else if (name.includes('subscription') || name.includes('plan')) {
                      icon = 'fas fa-credit-card'; iconColor = 'text-indigo-600'; bgColor = 'bg-indigo-50';
                    } else if (name.includes('otp') || name.includes('security')) {
                      icon = 'fas fa-shield-alt'; iconColor = 'text-amber-500'; bgColor = 'bg-amber-50';
                    } else if (name.includes('notification')) {
                      icon = 'fas fa-bell'; iconColor = 'text-pink-400'; bgColor = 'bg-pink-50';
                    } else if (name.includes('quotation')) {
                      icon = 'fas fa-file-invoice'; iconColor = 'text-indigo-500'; bgColor = 'bg-indigo-50';
                    } else if (name.includes('user operation') || name.includes('agent') || name.includes('manager operation') || name.includes('team')) {
                      icon = 'fas fa-users'; iconColor = 'text-blue-500'; bgColor = 'bg-blue-50';
                    } else if (name.includes('timeline') || name.includes('note')) {
                      icon = 'fas fa-stream'; iconColor = 'text-slate-500'; bgColor = 'bg-slate-50';
                    } else if (type === 'login' || name.includes('login')) {
                      icon = 'fas fa-sign-in-alt'; iconColor = 'text-emerald-500'; bgColor = 'bg-emerald-50';
                    } else if (type === 'logout' || name.includes('logout')) {
                      icon = 'fas fa-sign-out-alt'; iconColor = 'text-rose-500'; bgColor = 'bg-rose-50';
                    } else if (name.includes('session') || name.includes('socket') || name.includes('connect')) {
                      icon = 'fas fa-plug'; iconColor = 'text-sky-500'; bgColor = 'bg-sky-50';
                    } else if (type === 'page_view' || name.includes('viewed')) {
                      icon = 'fas fa-eye'; iconColor = 'text-slate-400'; bgColor = 'bg-slate-50';
                    } else if (type === 'error') {
                      icon = 'fas fa-exclamation-triangle'; iconColor = 'text-red-500'; bgColor = 'bg-red-50';
                    }

                    const displayName = (log.activity_name || 'Unknown Action')
                      .replace(/_/g, ' ')
                      .replace(/\b\w/g, (c: string) => c.toUpperCase());

                    const details = log.details || {};
                    
                    // Smart detail formatter — show human-readable info, hide UUIDs and technical metadata
                    const formatDetailValue = (key: string, val: unknown): string | null => {
                      // Skip technical/internal fields
                      const skipKeys = ['pathname', 'search', 'method', 'status', 'endpoint', 'module', 'session_id'];
                      if (skipKeys.includes(key)) return null;
                      
                      // Skip UUID-like values
                      const strVal = String(val || '');
                      if (/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(strVal)) return null;
                      if (/^cd_[0-9a-f]{8}-/i.test(strVal)) return null;
                      
                      // Skip keys that end with Id/ID (contain raw IDs)
                      if (/Id$|_id$/i.test(key) && /^[0-9a-f-]+$/i.test(strVal)) return null;
                      
                      // Format known keys with human-readable labels
                      const keyLabel = key
                        .replace(/([A-Z])/g, ' $1')
                        .replace(/_/g, ' ')
                        .replace(/^\w/, (c: string) => c.toUpperCase())
                        .trim();

                      // Format amounts with ₹
                      if ((key.includes('amount') || key.includes('budget') || key.includes('value') || key.includes('price')) && !isNaN(Number(val))) {
                        return `${keyLabel}: ₹${Number(val).toLocaleString('en-IN')}`;
                      }
                      
                      // Format count values
                      if (key === 'count' && !isNaN(Number(val))) {
                        return `${Number(val)} items`;
                      }

                      // Format format values
                      if (key === 'format') {
                        return `Format: ${String(val).toUpperCase()}`;
                      }

                      // Show names, types, and other meaningful string values
                      if (typeof val === 'string' && val.length > 0 && val.length < 100) {
                        return `${keyLabel}: ${val}`;
                      }
                      
                      if (typeof val === 'number') {
                        return `${keyLabel}: ${val}`;
                      }

                      return null;
                    };
                    
                    const detailParts = Object.entries(details)
                      .map(([key, val]) => formatDetailValue(key, val))
                      .filter(Boolean) as string[];
                    
                    // For auto-intercepted API events, show module as a clean badge
                    const moduleName = String(details.module || '');
                    const detailString: string = detailParts.length > 0 
                      ? detailParts.join(' • ')
                      : (moduleName ? moduleName : '—');

                    return (
                      <tr key={i} className="hover:bg-neutral-50/80 transition-colors group text-sm">
                        <td className="px-8 py-4">
                          <div className={`w-9 h-9 ${bgColor} rounded-lg flex items-center justify-center`}>
                            <i className={`${icon} ${iconColor} text-xs`}></i>
                          </div>
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <div className="font-bold text-neutral-700 text-xs">
                            {new Date(log.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                          </div>
                          <div className="text-neutral-400 text-[10px] font-semibold">
                            {new Date(log.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })}
                          </div>
                        </td>
                        {!targetUserId && (
                          <td className="px-4 py-4 whitespace-nowrap">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center text-[10px] font-black uppercase">
                                {log.profiles?.name?.substring(0, 2) || '??'}
                              </div>
                              <span className="font-bold text-neutral-700">{log.profiles?.name || 'Unknown'}</span>
                            </div>
                          </td>
                        )}
                        <td className="px-4 py-4">
                          <span className="font-bold text-neutral-800">{displayName}</span>
                        </td>
                        <td className="px-4 py-4">
                          <span className={`inline-flex items-center px-2.5 py-1 rounded-md text-[10px] font-black uppercase tracking-wider ${
                            type === 'login' || type === 'logout' ? 'bg-violet-100 text-violet-700' :
                            type === 'page_view' ? 'bg-slate-100 text-slate-600' :
                            type === 'error' ? 'bg-red-100 text-red-700' :
                            type === 'api_call' ? 'bg-cyan-100 text-cyan-700' :
                            'bg-blue-100 text-blue-700'
                          }`}>
                            {(log.activity_type || 'action').replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="px-4 py-4 max-w-[300px]">
                          <span className="text-neutral-500 text-xs truncate block" title={detailString}>{detailString}</span>
                        </td>
                        <td className="px-8 py-4 text-right">
                          <button 
                            onClick={() => setSelectedLog(log)}
                            className="w-8 h-8 rounded-full hover:bg-neutral-100 text-neutral-300 hover:text-primary transition-all flex items-center justify-center cursor-pointer"
                          >
                            <i className="fas fa-info-circle"></i>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {reportData.dailyLogs.length === 0 && (
                <div className="py-16 text-center text-neutral-300">
                  <i className="fas fa-stream text-4xl mb-4 block"></i>
                  <p className="font-bold">No activity events recorded for this period</p>
                </div>
              )}
            </div>
          </div>
        </motion.div>
      ) : (
        <div className="py-32 text-center bg-white rounded-xl border-4 border-dashed border-neutral-100">
          <motion.div
            animate={{ scale: [1, 1.1, 1] }}
            transition={{ repeat: Infinity, duration: 3 }}
            className="w-28 h-28 bg-neutral-50 rounded-full flex items-center justify-center mx-auto mb-8"
          >
            <i className="fas fa-chart-pie text-5xl text-neutral-200"></i>
          </motion.div>
          <h3 className="text-3xl font-black text-neutral-300 tracking-tight mb-3">Awaiting Analysis</h3>
          <p className="text-neutral-200 font-bold max-w-md mx-auto">Select a team member and date range to unlock deep performance insights.</p>
        </div>
      )}
      {/* ACTIVITY DETAIL MODAL */}
      <AnimatePresence>
        {selectedLog && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-neutral-900/60 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="bg-white rounded-2xl shadow-2xl w-full max-w-xl overflow-hidden"
            >
              <div className="px-8 py-6 border-b border-neutral-100 flex items-center justify-between bg-neutral-50/50">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                    <i className="fas fa-info-circle text-xl"></i>
                  </div>
                  <div>
                    <h3 className="font-black text-lg text-neutral-800 uppercase tracking-tight">Event Details</h3>
                    <p className="text-[10px] text-neutral-400 font-bold uppercase tracking-widest">Full Action Metadata</p>
                  </div>
                </div>
                <button 
                  onClick={() => setSelectedLog(null)}
                  className="w-10 h-10 rounded-full hover:bg-neutral-100 text-neutral-400 transition-all flex items-center justify-center"
                >
                  <i className="fas fa-times"></i>
                </button>
              </div>
              
              <div className="p-8 max-h-[60vh] overflow-y-auto">
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="p-4 bg-neutral-50 rounded-xl border border-neutral-100">
                      <p className="text-[10px] font-black text-neutral-400 uppercase tracking-widest mb-1">Time</p>
                      <p className="text-sm font-bold text-neutral-700">{new Date(selectedLog.created_at).toLocaleString()}</p>
                    </div>
                    <div className="p-4 bg-neutral-50 rounded-xl border border-neutral-100">
                      <p className="text-[10px] font-black text-neutral-400 uppercase tracking-widest mb-1">User</p>
                      <p className="text-sm font-bold text-neutral-700">{selectedLog.profiles?.name || 'Unknown'}</p>
                    </div>
                  </div>
                  
                  <div className="p-6 bg-neutral-50 rounded-xl border border-neutral-100">
                    <p className="text-[10px] font-black text-neutral-400 uppercase tracking-widest mb-3">Action Information</p>
                    <div className="space-y-2">
                      <div className="flex justify-between">
                        <span className="text-xs text-neutral-500 font-bold uppercase tracking-wider">Name:</span>
                        <span className="text-sm font-black text-primary">{selectedLog.activity_name}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-xs text-neutral-500 font-bold uppercase tracking-wider">Type:</span>
                        <span className="text-[10px] font-black px-2 py-0.5 bg-neutral-200 rounded uppercase">{selectedLog.activity_type}</span>
                      </div>
                    </div>
                  </div>

                  <div className="p-6 bg-neutral-900 rounded-xl border border-neutral-800 shadow-inner">
                    <p className="text-[10px] font-black text-neutral-500 uppercase tracking-widest mb-4">Metadata Payload</p>
                    <pre className="text-[11px] text-emerald-400 font-mono overflow-x-auto custom-scrollbar">
                      {JSON.stringify(selectedLog.details, null, 2)}
                    </pre>
                  </div>
                </div>
              </div>

              <div className="p-8 bg-neutral-50/80 border-t border-neutral-100 text-center">
                <button 
                  onClick={() => setSelectedLog(null)}
                  className="w-full py-4 bg-primary text-white rounded-xl font-black text-xs uppercase tracking-[0.2em] shadow-xl shadow-primary/30 hover:scale-[1.02] active:scale-95 transition-all"
                >
                  Close Insights
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

import { useState, useEffect, useCallback, useMemo } from 'react'
import { useSocketContext } from '@shared/hooks/useSocketContext'
import { useProfile } from '@shared/hooks/useProfile'
import { usePermissions } from '@core/auth/permissions-context'
import {
  canSelectPerformanceReportUsers,
  canViewPerformanceReports,
  isOrgWideSessionViewer,
} from '@shared/utils/teamSessionAccess'
import { hasTeamVisibility } from '@shared/utils/teamVisibility'
import { UserService } from '@shared/api/userService'
import type { CrmUserProfile } from '@shared/types/user'
import { toast } from 'sonner'
import StatCard from '@shared/components/StatCards'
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

// Using CrmUserProfile from types/user instead of UserSummary

interface PerformanceData {
  userId: string;
  userName: string;
  totalActiveTimeMinutes: number;
  totalIdleTimeMinutes: number;
  performanceScore: number;
  summaries: ActivitySummary[];
  dailyTrends: { date: string; score: number }[];
  dailyLogs: ActivityLog[];
}

const COLORS = [
  '#EF4444', // Red 500
  '#F59E0B', // Amber 500
  '#10B981', // Emerald 500
  '#3B82F6', // Blue 500
  '#8B5CF6', // Violet 500
  '#EC4899', // Pink 500
  '#F97316', // Orange 500
  '#14B8A6', // Teal 500
  '#0EA5E9', // Sky 500
  '#EAB308', // Yellow 500
  '#22C55E', // Green 500
  '#6366F1', // Indigo 500
  '#A855F7', // Purple 500
  '#F43F5E', // Rose 500
  '#84CC16', // Lime 500
  '#06B6D4', // Cyan 500
  '#D946EF', // Fuchsia 500
  '#1D4ED8', // Blue 700
  '#B45309', // Amber 700
  '#047857', // Emerald 700
];

export default function ReportsPage() {
  const { data: profile } = useProfile()
  const { hasPermission } = usePermissions()
  const isOrgWide = isOrgWideSessionViewer(profile)
  const canViewReports = canViewPerformanceReports(profile, hasPermission)
  const hasTeamScope = hasTeamVisibility(profile)
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0])
  const [endDate, setEndDate] = useState(new Date().toISOString().split('T')[0])
  const [targetUserId, setTargetUserId] = useState<string>('')
  const [users, setUsers] = useState<CrmUserProfile[]>([])
  const [reportData, setReportData] = useState<PerformanceData | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [isUsersLoading, setIsUsersLoading] = useState(false)
  const [includePageViews, setIncludePageViews] = useState(false)
  const [selectedLog, setSelectedLog] = useState<ActivityLog | null>(null)
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState<number>(10)
  
  const [summaryCurrentPage, setSummaryCurrentPage] = useState(1)
  const [summaryItemsPerPage, setSummaryItemsPerPage] = useState<number>(10)
  const [activePreset, setActivePreset] = useState<'today' | 'yesterday' | '7days' | 'custom'>('today')


  useEffect(() => {
    setCurrentPage(1)
    setSummaryCurrentPage(1)
  }, [includePageViews, itemsPerPage, summaryItemsPerPage, reportData])

  // Main cards DND states
  const [mainCardOrder, setMainCardOrder] = useState<string[]>(['workingHours', 'performanceScore', 'activeWorkTime', 'activityTypes'])
  const [mainDraggedIndex, setMainDraggedIndex] = useState<number | null>(null)
  const [mainDragOverIndex, setMainDragOverIndex] = useState<number | null>(null)

  // Lead/deal cards DND states
  const [leadDealCardOrder, setLeadDealCardOrder] = useState<string[]>(['viewedLeads', 'attendedLeads'])
  const [leadDealDraggedIndex, setLeadDealDraggedIndex] = useState<number | null>(null)
  const [leadDealDragOverIndex, setLeadDealDragOverIndex] = useState<number | null>(null)

  // Load card orders from localStorage
  useEffect(() => {
    const savedMainOrder = localStorage.getItem(`reports_main_metrics_order`)
    if (savedMainOrder) {
      try {
        const parsed = JSON.parse(savedMainOrder)
        const defaultOrder = ['workingHours', 'performanceScore', 'activeWorkTime', 'activityTypes']
        if (Array.isArray(parsed) && parsed.length === defaultOrder.length) {
          const hasSameKeys = parsed.every(key => defaultOrder.includes(key))
          if (hasSameKeys) {
            setMainCardOrder(parsed)
          }
        }
      } catch (e) {
        console.error('Error loading reports main metrics order:', e)
      }
    }

    const savedLeadDealOrder = localStorage.getItem(`reports_lead_deal_metrics_order`)
    if (savedLeadDealOrder) {
      try {
        const parsed = JSON.parse(savedLeadDealOrder)
        const defaultOrder = ['viewedLeads', 'attendedLeads']
        if (Array.isArray(parsed) && parsed.length === defaultOrder.length) {
          const hasSameKeys = parsed.every(key => defaultOrder.includes(key))
          if (hasSameKeys) {
            setLeadDealCardOrder(parsed)
          }
        }
      } catch (e) {
        console.error('Error loading reports lead deal metrics order:', e)
      }
    }
  }, [])

  const handleMainDragStart = (e: React.DragEvent, index: number) => {
    setMainDraggedIndex(index)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', index.toString())
  }

  const handleMainDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault()
    if (mainDraggedIndex === null || mainDraggedIndex === index) return
    if (mainDragOverIndex !== index) {
      setMainDragOverIndex(index)
    }
  }

  const handleMainDrop = (e: React.DragEvent, index: number) => {
    e.preventDefault()
    if (mainDraggedIndex === null) return

    const newOrder = [...mainCardOrder]
    const draggedKey = newOrder[mainDraggedIndex]
    
    newOrder.splice(mainDraggedIndex, 1)
    newOrder.splice(index, 0, draggedKey)

    setMainCardOrder(newOrder)
    localStorage.setItem(`reports_main_metrics_order`, JSON.stringify(newOrder))

    setMainDraggedIndex(null)
    setMainDragOverIndex(null)
  }

  const handleMainDragEnd = () => {
    setMainDraggedIndex(null)
    setMainDragOverIndex(null)
  }

  const handleLeadDealDragStart = (e: React.DragEvent, index: number) => {
    setLeadDealDraggedIndex(index)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', index.toString())
  }

  const handleLeadDealDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault()
    if (leadDealDraggedIndex === null || leadDealDraggedIndex === index) return
    if (leadDealDragOverIndex !== index) {
      setLeadDealDragOverIndex(index)
    }
  }

  const handleLeadDealDrop = (e: React.DragEvent, index: number) => {
    e.preventDefault()
    if (leadDealDraggedIndex === null) return

    const newOrder = [...leadDealCardOrder]
    const draggedKey = newOrder[leadDealDraggedIndex]
    
    newOrder.splice(leadDealDraggedIndex, 1)
    newOrder.splice(index, 0, draggedKey)

    setLeadDealCardOrder(newOrder)
    localStorage.setItem(`reports_lead_deal_metrics_order`, JSON.stringify(newOrder))

    setLeadDealDraggedIndex(null)
    setLeadDealDragOverIndex(null)
  }

  const handleLeadDealDragEnd = () => {
    setLeadDealDraggedIndex(null)
    setLeadDealDragOverIndex(null)
  }

  const { socket, isConnected } = useSocketContext()

  const { totalTimelineLogs, totalTimelinePages, paginatedTimelineLogs } = useMemo(() => {
    if (!reportData) return { filteredTimelineLogs: [], totalTimelineLogs: 0, totalTimelinePages: 0, paginatedTimelineLogs: [] };
    const filtered = reportData.dailyLogs
      .filter((log: ActivityLog) => includePageViews || (log.activity_type || '').toLowerCase() !== 'page_view')
      .sort((a: ActivityLog, b: ActivityLog) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    const total = filtered.length;
    const pages = Math.ceil(total / itemsPerPage);
    const paginated = filtered.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
    return { filteredTimelineLogs: filtered, totalTimelineLogs: total, totalTimelinePages: pages, paginatedTimelineLogs: paginated };
  }, [reportData, includePageViews, currentPage, itemsPerPage]);

  const { totalSummaryLogs, totalSummaryPages, paginatedSummaries } = useMemo(() => {
    if (!reportData || !reportData.summaries) return { totalSummaryLogs: 0, totalSummaryPages: 0, paginatedSummaries: [] };
    const total = reportData.summaries.length;
    const pages = Math.ceil(total / summaryItemsPerPage);
    const paginated = reportData.summaries.slice((summaryCurrentPage - 1) * summaryItemsPerPage, summaryCurrentPage * summaryItemsPerPage);
    return { totalSummaryLogs: total, totalSummaryPages: pages, paginatedSummaries: paginated };
  }, [reportData, summaryCurrentPage, summaryItemsPerPage]);

  // Fetch selectable users for org-wide viewers or permissioned team viewers
  useEffect(() => {
    const fetchUsers = async () => {
      if (isOrgWide) {
        setIsUsersLoading(true)
        try {
          const fetchedUsers = await UserService.listUsers()
          setUsers(fetchedUsers)
          if (profile?.id) setTargetUserId(profile.id)
        } catch (error) {
          console.error('Failed to fetch users:', error)
        } finally {
          setIsUsersLoading(false)
        }
        return
      }

      if (canViewReports && hasTeamScope) {
        setIsUsersLoading(true)
        try {
          const team = await UserService.listMyTeam()
          const selfEntry = profile
            ? [{ id: profile.id, name: profile.name, email: profile.email, role: profile.role } as CrmUserProfile]
            : []
          const combined = [
            ...selfEntry,
            ...team.filter((member) => member.id !== profile?.id),
          ]
          setUsers(combined)
          if (profile?.id) setTargetUserId(profile.id)
        } catch (error) {
          console.error('Failed to fetch team members:', error)
          if (profile?.id) setTargetUserId(profile.id)
        } finally {
          setIsUsersLoading(false)
        }
        return
      }

      if (profile?.id) {
        setTargetUserId(profile.id)
      }
    }

    if (profile) fetchUsers()
  }, [profile, isOrgWide, canViewReports, hasTeamScope])

  const showTeamMemberSelect = canSelectPerformanceReportUsers(profile, hasPermission, users.length)

  const fetchReport = useCallback(async () => {
    if (!socket || !isConnected) {
      toast.error('WebSocket not connected')
      return
    }

    if (showTeamMemberSelect && !targetUserId) {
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
  }, [startDate, endDate, targetUserId, socket, isConnected, profile, showTeamMemberSelect])

  const setQuickDate = (preset: 'today' | 'yesterday' | '7days' | 'custom') => {
    setActivePreset(preset);
    if (preset === 'custom') return;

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

  const handleDownloadPDF = async () => {
    if (!reportData) return;
    try {
      const doc = new jsPDF();
      const primaryColor: [number, number, number] = [20, 184, 166]; // Teal #14B8A6

      // --- BRAND TOP STRIP ---
      doc.setFillColor(primaryColor[0], primaryColor[1], primaryColor[2]);
      doc.rect(0, 0, 210, 3, 'F'); 

      // --- BRAND HEADER ---
      doc.setFillColor(255, 255, 255);
      doc.rect(0, 3, 210, 42, 'F'); 
    
    // Bottom border for header
    doc.setDrawColor(230, 230, 230);
    doc.setLineWidth(0.5);
    doc.line(15, 45, 195, 45);

    doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
    doc.setFontSize(26);
    doc.setFont('helvetica', 'bold');
    doc.text('PERFORMANCE ANALYTICS', 105, 22, { align: 'center' });

    doc.setTextColor(100, 100, 100);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`REPORT PERIOD: ${formatDateStr(startDate)} to ${formatDateStr(endDate)}`, 105, 32, { align: 'center' });

    // Add corporate logo to right side of header
    try {
      const response = await fetch('/icons/v-logo-512.png');
      if (response.ok) {
        const blob = await response.blob();
        const base64data = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result as string);
          reader.readAsDataURL(blob);
        });
        doc.addImage(base64data, 'PNG', 170, 7, 30, 30);
      }
    } catch (e) {
      console.warn('Logo could not be added to PDF:', e);
    }

    // The Executive Summary & User Report header are now generated inline below

    doc.setTextColor(60, 60, 60);
    doc.setFontSize(11);
    doc.setFont('helvetica', 'normal');

    // Find the selected user's details from the users list or fall back to current profile
    const currentTargetId = targetUserId || profile?.id;
    const selectedUser = users.find(u => u.id === currentTargetId) || (currentTargetId === profile?.id ? profile : null);


    // --- USER REPORT SECTION ---
    // Section Header with stylized background
    const userReportBannerY = 60;
    doc.setFillColor(primaryColor[0], primaryColor[1], primaryColor[2]);
    doc.roundedRect(15, userReportBannerY - 5, 180, 10, 1, 1, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text('USER PROFILE & PERFORMANCE SUMMARY', 20, userReportBannerY + 1.5);

    // Avatar circle with initials or profile picture
    const avatarX = 25;
    const avatarY = userReportBannerY + 20;
    const avatarRadius = 10;
    let avatarLoaded = false;

    if (selectedUser?.profile_image) {
      try {
        const base64data = await new Promise<string>((resolve, reject) => {
          const img = new Image();
          img.crossOrigin = 'Anonymous';
          img.onload = () => {
            const size = Math.min(img.width, img.height);
            const canvas = document.createElement('canvas');
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext('2d');
            if (!ctx) return resolve('');
            
            const offsetX = (img.width - size) / 2;
            const offsetY = (img.height - size) / 2;

            // Draw perfectly circular clipped image
            ctx.beginPath();
            ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
            ctx.closePath();
            ctx.clip();
            ctx.drawImage(img, offsetX, offsetY, size, size, 0, 0, size, size);
            resolve(canvas.toDataURL('image/png'));
          };
          img.onerror = reject;
          img.src = selectedUser.profile_image as string;
        });
        
        if (base64data) {
          doc.addImage(base64data, 'PNG', avatarX - avatarRadius, avatarY - avatarRadius, avatarRadius * 2, avatarRadius * 2);
          avatarLoaded = true;
        }
      } catch (e) {
        console.warn('Profile image could not be loaded or clipped for PDF:', e);
      }
    }

    if (!avatarLoaded) {
      doc.setFillColor(primaryColor[0], primaryColor[1], primaryColor[2]);
      doc.circle(avatarX, avatarY, avatarRadius, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      const initials = reportData.userName
        .split(' ')
        .slice(0, 2)
        .map((w: string) => w.charAt(0).toUpperCase())
        .join('');
      doc.text(initials, avatarX, avatarY + 3.5, { align: 'center' });
    }

    // User name and role next to avatar
    doc.setTextColor(20, 20, 20);
    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.text(reportData.userName, 40, avatarY - 2);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 100, 100);
    const roleLabel = selectedUser?.role
      ? selectedUser.role.charAt(0).toUpperCase() + selectedUser.role.slice(1)
      : 'Team Member';
    doc.text(`Role: ${roleLabel}`, 40, avatarY + 5);
    if (selectedUser?.email) {
      doc.text(`Email: ${selectedUser.email}`, 40, avatarY + 12);
    }

    // Horizontal divider
    const dividerY = avatarY + 20;
    doc.setDrawColor(220, 220, 220);
    doc.line(15, dividerY, 195, dividerY);

    // --- PERFORMANCE METRIC CARDS ---
    const totalWorkingMins = reportData.totalActiveTimeMinutes + reportData.totalIdleTimeMinutes;
    const metrics = [
      { label: 'PERFORMANCE', value: `${reportData.performanceScore}/100` },
      { label: 'WORKING HOURS', value: `${Math.floor(totalWorkingMins / 60)}h ${totalWorkingMins % 60}m` },
      { label: 'ACTIVE TIME', value: `${Math.floor(reportData.totalActiveTimeMinutes / 60)}h ${reportData.totalActiveTimeMinutes % 60}m` },
      { label: 'ATTENDED LEADS', value: leadDealMetrics ? `${leadDealMetrics.attendedLeadsCount}` : '0' }
    ];

    const cardX = 15;
    const cardY = dividerY + 10;
    const cardW = 42;
    const cardH = 22;
    const cardGap = 4;

    metrics.forEach((m, idx) => {
      // Card Background
      doc.setFillColor(250, 250, 250);
      doc.setDrawColor(235, 235, 235);
      doc.roundedRect(cardX + (idx * (cardW + cardGap)), cardY, cardW, cardH, 2, 2, 'FD');
      
      // Top accent bar
      doc.setFillColor(primaryColor[0], primaryColor[1], primaryColor[2]);
      doc.rect(cardX + (idx * (cardW + cardGap)), cardY, cardW, 1.5, 'F');

      // Label
      doc.setTextColor(120, 120, 120);
      doc.setFontSize(7);
      doc.setFont('helvetica', 'bold');
      doc.text(m.label, cardX + (idx * (cardW + cardGap)) + (cardW / 2), cardY + 7, { align: 'center' });

      // Value
      doc.setTextColor(40, 40, 40);
      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      doc.text(m.value, cardX + (idx * (cardW + cardGap)) + (cardW / 2), cardY + 15, { align: 'center' });
    });

    // --- OTHER DETAILS GRID ---
    let gridY = cardY + cardH + 10;
    const rowH = 8;
    const col1X = 15;
    const col2X = 110;

    const profileRows: [string, string, string, string][] = [
      ['Employee ID:', selectedUser?.employee_id || 'N/A', 'Department:', selectedUser?.department || 'N/A'],
      ['Designation:', selectedUser?.designation || 'N/A', 'Phone:', selectedUser?.phone || 'N/A'],
      ['Report Period:', `${formatDateStr(startDate)} - ${formatDateStr(endDate)}`, 'Leads Viewed:', leadDealMetrics ? `${leadDealMetrics.viewedLeadsList.length}` : '0'],
    ];

    profileRows.forEach(([lbl1, val1, lbl2, val2]) => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(100, 100, 100);
      doc.text(lbl1, col1X, gridY);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(40, 40, 40);
      doc.text(val1, col1X + 35, gridY);
      
      if (lbl2) {
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(100, 100, 100);
        doc.text(lbl2, col2X, gridY);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(40, 40, 40);
        doc.text(val2, col2X + 35, gridY);
      }
      gridY += rowH;
    });

    // Section separator
    const sectionSepY = gridY + 6;
    doc.setDrawColor(220, 220, 220);
    doc.line(15, sectionSepY, 195, sectionSepY);

    // --- TIME DISTRIBUTION LEGEND ---
    const hexToRgb = (hex: string) => { 
      const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex); 
      return result ? [parseInt(result[1], 16), parseInt(result[2], 16), parseInt(result[3], 16)] : [0,0,0]; 
    };

    const legendY = sectionSepY + 10;
    doc.setFillColor(primaryColor[0], primaryColor[1], primaryColor[2]);
    doc.roundedRect(15, legendY, 180, 8, 1, 1, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text('TIME DISTRIBUTION (VISUAL SUMMARY)', 20, legendY + 5.5);

    let legendCurrentX = 15;
    let legendCurrentY = legendY + 15;
    const legendBoxSize = 4;
    const legendSpacingX = 60; // 3 columns
    const legendSpacingY = 8;
    
    reportData.summaries.forEach((s, idx) => {
      if (s.percentage > 0) {
        if (legendCurrentX > 180) {
          legendCurrentX = 15;
          legendCurrentY += legendSpacingY;
        }
        const colorHex = COLORS[idx % COLORS.length];
        const [r, g, b] = hexToRgb(colorHex);
        doc.setFillColor(r, g, b);
        doc.rect(legendCurrentX, legendCurrentY, legendBoxSize, legendBoxSize, 'F');
        doc.setTextColor(60, 60, 60);
        doc.setFontSize(8);
        doc.setFont('helvetica', 'normal');
        let catText = s.category;
        if (catText.length > 25) catText = catText.substring(0, 22) + '...';
        doc.text(`${catText} (${s.percentage}%)`, legendCurrentX + 6, legendCurrentY + 3.5);
        legendCurrentX += legendSpacingX;
      }
    });

    // --- ACTIVITY BREAKDOWN SECTION ---
    let breakdownY = legendCurrentY + 15;
    if (breakdownY > 260) {
      doc.addPage();
      breakdownY = 20;
    }

    doc.setFillColor(primaryColor[0], primaryColor[1], primaryColor[2]);
    doc.roundedRect(15, breakdownY, 180, 8, 1, 1, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text('GRANULAR ACTIVITY BREAKDOWN', 20, breakdownY + 5.5);


    const tableData = reportData.summaries.map(s => [
      s.category,
      `${s.durationMinutes}m`,
      `${s.actionCount} Events`,
      `${s.percentage}%`
    ]);

    autoTable(doc, {
      startY: breakdownY + 12,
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
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const finalYAfterBreakdown = (doc as any).lastAutoTable?.finalY || (breakdownY + 50);
    
    if (leadDealMetrics && leadDealMetrics.attendedLeadsList.length > 0) {
      let currentY = finalYAfterBreakdown + 15;
      if (currentY > 260) {
        doc.addPage();
        currentY = 20;
      }
      doc.setFillColor(primaryColor[0], primaryColor[1], primaryColor[2]);
      doc.roundedRect(15, currentY - 5, 180, 8, 1, 1, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.text('LEADS ATTENDED', 20, currentY + 0.5);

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
    ).sort((a: ActivityLog, b: ActivityLog) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    if (filteredLogs.length > 0) {
      doc.addPage();
      
      // --- PAGE HEADER (for new page) ---
      doc.setFillColor(primaryColor[0], primaryColor[1], primaryColor[2]);
      doc.rect(0, 0, 210, 3, 'F'); // Top strip
      
      doc.setFillColor(255, 255, 255);
      doc.rect(0, 3, 210, 22, 'F');
      
      doc.setDrawColor(230, 230, 230);
      doc.setLineWidth(0.5);
      doc.line(15, 25, 195, 25);
      
      doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
      doc.setFontSize(14);
      doc.setFont('helvetica', 'bold');
      doc.text('DETAILED ACTIVITY TIMELINE', 105, 16, { align: 'center' });

      // Smart detail formatter for PDF (matching UI logic)
      const formatDetailValue = (key: string, val: unknown): string | null => {
        const normalizedKey = key.toLowerCase().replace(/_/g, '').replace(/\s+/g, '');
        const skipKeys = ['method', 'status', 'endpoint', 'module', 'sessionid', 'apitoken', 'webhooksecret', 'webhookurl', 'organizationid', 'metadata', 'targetid', 'agentids', 'agentid', 'projectid', 'logourl'];
        if (skipKeys.includes(normalizedKey)) return null;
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
        
        const detailString = detailParts.length > 0 ? detailParts.join(' • ') : String(details.module || '—');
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
          fillColor: primaryColor,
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
        alternateRowStyles: { fillColor: [248, 250, 252] },
        margin: { left: 15, right: 15 }
      });
    }

    // --- FOOTER ---
    const pageCount = (doc as unknown as { internal: { getNumberOfPages: () => number } }).internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFontSize(8);
      doc.setTextColor(150, 150, 150);

      // Divider line
      doc.setDrawColor(240, 240, 240);
      doc.line(15, 282, 195, 282);

      doc.text('CONFIDENTIAL - FOR INTERNAL MANAGEMENT USE ONLY', 105, 287, { align: 'center' });
      doc.setFontSize(7);
      doc.text(`Generated by Vishray CRM System • ${formatDateTime(new Date().toISOString())}`, 15, 292);
      doc.text(`Page ${i} of ${pageCount}`, 195, 292, { align: 'right' });
    }

    doc.save(`Performance_Report_${reportData.userName.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.pdf`);
    } catch (error) {
      console.error('Error generating PDF:', error);
      alert('There was an error generating the PDF. Please check the console for details.');
    }
  };



  const leadDealMetrics = useMemo(() => {
    if (!reportData) return null;
    
    const attendedLeads = new Map<string, string>(); // leadId -> leadName
    const viewedLeads = new Map<string, string>(); // leadId -> leadName
    
    reportData.dailyLogs.forEach((log: ActivityLog) => {
      const type = (log.activity_type || '').toLowerCase();
      const name = (log.activity_name || '').toLowerCase();
      let detailsObj = log.details || {};
      if (typeof log.details === 'string') {
        try { detailsObj = JSON.parse(log.details); } catch { /* ignore */ }
      }

      let leadId = detailsObj.lead_id || detailsObj.leadId || detailsObj.id;
      let dealId = detailsObj.deal_id || detailsObj.dealId;

      if (detailsObj.targetId) {
        if (name.includes('deal') || (typeof detailsObj.endpoint === 'string' && detailsObj.endpoint.includes('deal')) || (typeof detailsObj.module === 'string' && detailsObj.module.toLowerCase().includes('deal'))) {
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

  return (
    <div className="mx-auto w-full max-w-7xl">
      {/* Header Section */}
      <div className="mb-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center">
            <div className="w-12 h-12 bg-gradient-primary rounded-xl flex items-center justify-center mr-4 shadow-lg shrink-0">
              <i className="fas fa-chart-line text-white text-xl"></i>
            </div>
            <div>
              <h1 className="text-4xl font-bold text-neutral-800 mb-2">Performance Reports</h1>
              <p className="text-neutral-600 text-lg">
                Deep-dive into time distribution and work efficiency metrics across the organization.
              </p>
            </div>
          </div>

          <AnimatePresence>
            {reportData && (
              <motion.button
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                onClick={handleDownloadPDF}
                className="h-[48px] px-8 bg-primary text-white rounded-xl font-bold text-sm uppercase tracking-widest hover:bg-primary-dark transition-all active:scale-95 shadow-md shadow-primary/20 flex items-center justify-center gap-2 shrink-0"
              >
                <i className="fas fa-download text-base"></i> PDF
              </motion.button>
            )}
          </AnimatePresence>
        </div>
      </div>

      <div className="bg-background-secondary p-4 sm:p-8 rounded-xl shadow-lg border border-neutral-200 mb-6 sm:mb-12 relative z-10">
        <div className="max-w-5xl mx-auto flex flex-col items-center gap-8">

          {/* QUICK PRESETS */}
          <div className="flex flex-col items-center gap-3">
            <div className="flex p-1.5 bg-neutral-100 rounded-xl gap-1 border border-neutral-200/50">
              {['today', 'yesterday', '7days', 'custom'].map(preset => {
                const isActive = activePreset === preset;

                return (
                  <button
                    key={preset}
                    onClick={() => setQuickDate(preset as 'today' | 'yesterday' | '7days' | 'custom')}
                    className={`px-2.5 sm:px-6 py-2.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all uppercase sm:tracking-widest ${isActive
                      ? 'bg-primary text-white shadow-md'
                      : 'text-neutral-500 hover:bg-white hover:text-primary'
                      }`}
                  >
                    {preset === '7days' ? '7 DAYS' : preset}
                  </button>
                )
              })}
            </div>
          </div>

          {/* MAIN CONTROLS */}
          <div className="w-full flex flex-wrap lg:flex-nowrap items-end justify-center gap-5">
            {showTeamMemberSelect && (
              <div className="w-[240px] space-y-2">
                <label className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest ml-1">Team Member</label>
                <div className="relative group">
                  <select
                    value={targetUserId}
                    onChange={(e) => setTargetUserId(e.target.value)}
                    disabled={isUsersLoading}
                    className="block w-full h-[56px] px-6 bg-neutral-50 border border-neutral-200 rounded-xl focus:border-primary focus:bg-white outline-none text-neutral-700 font-bold shadow-sm transition-all appearance-none cursor-pointer"
                  >
                    <option value="">Select a user...</option>
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>{u.name}</option>
                    ))}
                  </select>
                  <div className="absolute right-5 top-1/2 -translate-y-1/2 pointer-events-none text-neutral-400">
                    <i className="fas fa-chevron-down"></i>
                  </div>
                </div>
              </div>
            )}

            {activePreset === 'custom' && (
              <div className="flex-[2] min-w-[400px] space-y-2 animate-in fade-in duration-300">
                <label className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest block ml-1">Analysis Period</label>
                <div className="flex items-center gap-3">
                  <div className="relative flex-1 group">
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="block w-full h-[56px] px-6 bg-neutral-50 border border-neutral-200 rounded-xl focus:border-primary focus:bg-white outline-none font-bold text-neutral-700 shadow-sm transition-all"
                    />
                  </div>
                  <div className="text-neutral-300 font-bold text-xs">—</div>
                  <div className="relative flex-1 group">
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="block w-full h-[56px] px-6 bg-neutral-50 border border-neutral-200 rounded-xl focus:border-primary focus:bg-white outline-none font-bold text-neutral-700 shadow-sm transition-all"
                    />
                  </div>
                </div>
              </div>
            )}

            <button
              onClick={fetchReport}
              disabled={isLoading}
              className="h-[56px] px-10 bg-primary text-white rounded-xl font-bold text-sm uppercase tracking-widest hover:bg-primary-dark transition-all active:scale-95 disabled:opacity-50 shadow-md shadow-primary/20 flex items-center justify-center gap-3 whitespace-nowrap"
            >
              {isLoading ? <i className="fas fa-spinner fa-spin"></i> : <i className="fas fa-search"></i>}
              Generate Report
            </button>
          </div>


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
            {mainCardOrder.map((key, index) => {
              switch (key) {
                case 'workingHours':
                  return (
                    <StatCard
                      key={key}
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
                      draggable={true}
                      onDragStart={(e) => handleMainDragStart(e, index)}
                      onDragOver={(e) => handleMainDragOver(e, index)}
                      onDragEnd={handleMainDragEnd}
                      onDrop={(e) => handleMainDrop(e, index)}
                      isDragging={mainDraggedIndex === index}
                      isDragOver={mainDragOverIndex === index}
                    />
                  )
                case 'performanceScore':
                  return (
                    <StatCard
                      key={key}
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
                      draggable={true}
                      onDragStart={(e) => handleMainDragStart(e, index)}
                      onDragOver={(e) => handleMainDragOver(e, index)}
                      onDragEnd={handleMainDragEnd}
                      onDrop={(e) => handleMainDrop(e, index)}
                      isDragging={mainDraggedIndex === index}
                      isDragOver={mainDragOverIndex === index}
                    />
                  )
                case 'activeWorkTime':
                  return (
                    <StatCard
                      key={key}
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
                      draggable={true}
                      onDragStart={(e) => handleMainDragStart(e, index)}
                      onDragOver={(e) => handleMainDragOver(e, index)}
                      onDragEnd={handleMainDragEnd}
                      onDrop={(e) => handleMainDrop(e, index)}
                      isDragging={mainDraggedIndex === index}
                      isDragOver={mainDragOverIndex === index}
                    />
                  )
                case 'activityTypes':
                  return (
                    <StatCard
                      key={key}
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
                      draggable={true}
                      onDragStart={(e) => handleMainDragStart(e, index)}
                      onDragOver={(e) => handleMainDragOver(e, index)}
                      onDragEnd={handleMainDragEnd}
                      onDrop={(e) => handleMainDrop(e, index)}
                      isDragging={mainDraggedIndex === index}
                      isDragOver={mainDragOverIndex === index}
                    />
                  )
                default:
                  return null
              }
            })}
          </div>

          {/* LEAD & DEAL METRICS */}
          {leadDealMetrics && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {leadDealCardOrder.map((key, index) => {
                switch (key) {
                  case 'viewedLeads':
                    return (
                      <StatCard
                        key={key}
                        title="Unique Leads Viewed"
                        value={leadDealMetrics.viewedLeadsList.length}
                        subtext="Distinct profiles opened"
                        icon="fas fa-eye"
                        variant="info"
                        draggable={true}
                        onDragStart={(e) => handleLeadDealDragStart(e, index)}
                        onDragOver={(e) => handleLeadDealDragOver(e, index)}
                        onDragEnd={handleLeadDealDragEnd}
                        onDrop={(e) => handleLeadDealDrop(e, index)}
                        isDragging={leadDealDraggedIndex === index}
                        isDragOver={leadDealDragOverIndex === index}
                      />
                    )
                  case 'attendedLeads':
                    return (
                      <StatCard
                        key={key}
                        title="Unique Leads Attended"
                        value={leadDealMetrics.attendedLeadsCount}
                        subtext="Distinct leads modified/called/updated"
                        icon="fas fa-user-check"
                        variant="primary"
                        draggable={true}
                        onDragStart={(e) => handleLeadDealDragStart(e, index)}
                        onDragOver={(e) => handleLeadDealDragOver(e, index)}
                        onDragEnd={handleLeadDealDragEnd}
                        onDrop={(e) => handleLeadDealDrop(e, index)}
                        isDragging={leadDealDraggedIndex === index}
                        isDragOver={leadDealDragOverIndex === index}
                      />
                    )
                  default:
                    return null
                }
              })}
            </div>
          )}

          {/* ATTENDED LEADS LIST */}
          {leadDealMetrics && leadDealMetrics.attendedLeadsList.length > 0 && (
            <div className="bg-white p-8 rounded-xl shadow-xl shadow-neutral-200/30 border border-neutral-100">
               <h3 className="text-xl font-bold text-neutral-800 tracking-tight mb-4">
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
                <h3 className="text-2xl font-bold text-neutral-800 tracking-tight">Time Distribution</h3>
                <i className="fas fa-chart-pie text-neutral-300 text-xl"></i>
              </div>
              <div className="h-[400px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={reportData.summaries.filter((s: ActivitySummary) => s.percentage > 0)}
                      dataKey="percentage"
                      nameKey="category"
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={100}
                      paddingAngle={4}
                      stroke="none"
                    >
                      {reportData.summaries.filter((s: ActivitySummary) => s.percentage > 0).map((_entry: ActivitySummary, index: number) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} className="focus:outline-none hover:opacity-80 transition-opacity duration-300 cursor-pointer" />
                      ))}
                    </Pie>
                    <Tooltip 
                      contentStyle={{ borderRadius: '12px', border: '1px solid #f1f5f9', boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1)', padding: '12px 16px' }}
                      itemStyle={{ color: '#1e293b', fontWeight: 'bold' }}
                      // eslint-disable-next-line @typescript-eslint/no-explicit-any
                      formatter={(value: any, _name: any, item: any) => [
                        `${value}% (${item.payload.durationMinutes}m)`,
                        item.payload.category
                      ]}
                    />
                    <Legend 
                      formatter={(value) => <span className="text-neutral-600 font-bold text-[11px] ml-1">{value}</span>}
                      wrapperStyle={{ paddingTop: '24px' }}
                    />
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
                <h3 className="text-2xl font-bold text-neutral-800 tracking-tight">Action Volume</h3>
                <i className="fas fa-chart-bar text-neutral-300 text-xl"></i>
              </div>
              <div className="h-[400px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={reportData.summaries}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-gray-100)" />
                    <XAxis dataKey="category" hide />
                    <YAxis stroke="var(--color-gray-400)" fontSize={12} />
                    <Tooltip
                      contentStyle={{ borderRadius: '12px', border: '1px solid #f1f5f9', boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1)', padding: '12px 16px' }}
                      itemStyle={{ color: '#1e293b', fontWeight: 'bold' }}
                      cursor={{ fill: '#f8fafc' }}
                      // eslint-disable-next-line @typescript-eslint/no-explicit-any
                      formatter={(value: any) => [value, <span key="action" className="text-neutral-500 font-medium mr-2">Actions</span>]}
                    />
                    <Bar dataKey="actionCount" radius={[6, 6, 0, 0]} animationDuration={1000}>
                      {reportData.summaries.map((_entry: ActivitySummary, index: number) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} className="hover:opacity-80 transition-opacity duration-300 cursor-pointer" />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </motion.div>
          </div>

          {/* TABLE */}
          <div className="bg-white rounded-xl shadow-2xl shadow-neutral-200/50 border border-neutral-100 overflow-hidden">
            <div className="px-10 py-8 border-b border-neutral-50 bg-neutral-50/30 flex items-center justify-between">
              <div className="flex items-center gap-6">
                <h3 className="font-bold text-2xl text-neutral-800 tracking-tight">Detailed Activity Log</h3>
                <span className="text-xs font-bold px-4 py-2 bg-primary/10 text-primary-700 rounded-full uppercase tracking-widest hidden sm:inline-block">
                  Granular Breakdown
                </span>
              </div>
              
              <select
                value={summaryItemsPerPage}
                onChange={(e) => setSummaryItemsPerPage(Number(e.target.value))}
                className="px-3 py-1.5 bg-white border border-neutral-200 rounded-lg text-xs font-bold text-neutral-600 focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer"
              >
                <option value={10}>10 Rows</option>
                <option value={20}>20 Rows</option>
                <option value={50}>50 Rows</option>
                <option value={100}>100 Rows</option>
              </select>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="text-[10px] uppercase font-bold text-neutral-400 border-b border-neutral-50 tracking-[0.2em]">
                    <th className="px-10 py-6">Work Category</th>
                    <th className="px-10 py-6 text-center">Duration</th>
                    <th className="px-10 py-6 text-center">Total Actions</th>
                    <th className="px-10 py-6">Intensity & Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-50/50">
                  {paginatedSummaries.map((s, i) => (
                    <tr key={i} className="hover:bg-neutral-50/80 transition-colors group">
                      <td className="px-10 py-7 font-bold text-neutral-700 text-lg">{s.category}</td>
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
                          <span className="text-sm font-bold text-neutral-800 w-10 text-right">{s.percentage}%</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {totalSummaryLogs > 0 && totalSummaryPages > 1 && (
              <div className="flex items-center justify-between gap-3 px-10 py-5 border-t border-neutral-100 bg-neutral-50/50">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSummaryCurrentPage(1)}
                    disabled={summaryCurrentPage === 1}
                    className="px-3 py-2 border border-neutral-200 bg-white rounded-lg disabled:opacity-40 cursor-pointer shadow-sm hover:bg-neutral-50 transition-all active:scale-95"
                  >
                    <i className="fas fa-angle-double-left text-neutral-500"></i>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSummaryCurrentPage(prev => Math.max(1, prev - 1))}
                    disabled={summaryCurrentPage === 1}
                    className="px-3 py-2 border border-neutral-200 bg-white rounded-lg disabled:opacity-40 cursor-pointer shadow-sm hover:bg-neutral-50 transition-all active:scale-95"
                  >
                    <i className="fas fa-chevron-left text-neutral-500"></i>
                  </button>
                </div>
                <span className="text-sm font-bold text-neutral-900 px-4 py-2 bg-[#34d399] rounded-lg shadow-sm border border-[#34d399]">
                  Page {summaryCurrentPage} of {totalSummaryPages}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSummaryCurrentPage(prev => Math.min(totalSummaryPages, prev + 1))}
                    disabled={summaryCurrentPage === totalSummaryPages}
                    className="px-3 py-2 border border-neutral-200 bg-white rounded-lg disabled:opacity-40 cursor-pointer shadow-sm hover:bg-neutral-50 transition-all active:scale-95"
                  >
                    <i className="fas fa-chevron-right text-neutral-500"></i>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSummaryCurrentPage(totalSummaryPages)}
                    disabled={summaryCurrentPage === totalSummaryPages}
                    className="px-3 py-2 border border-neutral-200 bg-white rounded-lg disabled:opacity-40 cursor-pointer shadow-sm hover:bg-neutral-50 transition-all active:scale-95"
                  >
                    <i className="fas fa-angle-double-right text-neutral-500"></i>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* DETAILED ACTIVITY TIMELINE */}
          <div className="bg-white rounded-xl shadow-2xl shadow-neutral-200/50 border border-neutral-100 overflow-hidden">
            <div className="px-10 py-8 border-b border-neutral-50 bg-neutral-50/30 flex items-center justify-between">
              <div className="flex items-center gap-8">
                <div>
                  <h3 className="font-bold text-2xl text-neutral-800 tracking-tight">Complete Activity Timeline</h3>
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
                  <span className={`text-[10px] font-bold uppercase tracking-widest transition-colors duration-300 ${
                    includePageViews ? 'text-primary' : 'text-neutral-500 group-hover:text-neutral-700'
                  }`}>
                    Include Page Views
                  </span>
                </div>

                <span className="text-xs font-bold px-4 py-2 bg-primary/10 text-primary-700 rounded-full uppercase tracking-widest whitespace-nowrap hidden sm:inline-block">
                  {totalTimelineLogs} Actions
                </span>
              </div>
              
              <select
                value={itemsPerPage}
                onChange={(e) => setItemsPerPage(Number(e.target.value))}
                className="px-3 py-1.5 bg-white border border-neutral-200 rounded-lg text-xs font-bold text-neutral-600 focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer"
              >
                <option value={10}>10 Rows</option>
                <option value={20}>20 Rows</option>
                <option value={50}>50 Rows</option>
                <option value={100}>100 Rows</option>
              </select>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="sticky top-0 bg-white z-10">
                  <tr className="text-[10px] uppercase font-bold text-neutral-400 border-b border-neutral-100 tracking-[0.2em]">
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
                  {paginatedTimelineLogs.map((log: ActivityLog, i: number) => {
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
                      const normalizedKey = key.toLowerCase().replace(/_/g, '').replace(/\s+/g, '');
                      const skipKeys = ['pathname', 'search', 'method', 'status', 'endpoint', 'module', 'sessionid', 'apitoken', 'webhooksecret', 'webhookurl', 'organizationid', 'metadata', 'targetid', 'agentids', 'agentid', 'projectid', 'logourl'];
                      if (skipKeys.includes(normalizedKey)) return null;
                      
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
                              <div className="w-8 h-8 rounded-full bg-primary/10 text-primary-700 flex items-center justify-center text-[10px] font-bold uppercase">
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
                          <span className={`inline-flex items-center px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider ${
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
                            className="w-8 h-8 rounded-full hover:bg-neutral-100 text-neutral-300 hover:text-primary-700 transition-all flex items-center justify-center cursor-pointer"
                          >
                            <i className="fas fa-info-circle"></i>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {totalTimelineLogs === 0 && (
                <div className="py-16 text-center text-neutral-300">
                  <i className="fas fa-stream text-4xl mb-4 block"></i>
                  <p className="font-bold">No activity events recorded for this period</p>
                </div>
              )}
            </div>

            {totalTimelineLogs > 0 && totalTimelinePages > 1 && (
              <div className="flex items-center justify-between gap-3 px-10 py-5 border-t border-neutral-100 bg-neutral-50/50">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCurrentPage(1)}
                    disabled={currentPage === 1}
                    className="px-3 py-2 border border-neutral-200 bg-white rounded-lg disabled:opacity-40 cursor-pointer shadow-sm hover:bg-neutral-50 transition-all active:scale-95"
                  >
                    <i className="fas fa-angle-double-left text-neutral-500"></i>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                    disabled={currentPage === 1}
                    className="px-3 py-2 border border-neutral-200 bg-white rounded-lg disabled:opacity-40 cursor-pointer shadow-sm hover:bg-neutral-50 transition-all active:scale-95"
                  >
                    <i className="fas fa-chevron-left text-neutral-500"></i>
                  </button>
                </div>
                <span className="text-sm font-bold text-neutral-900 px-4 py-2 bg-[#34d399] rounded-lg shadow-sm border border-[#34d399]">
                  Page {currentPage} of {totalTimelinePages}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCurrentPage(prev => Math.min(totalTimelinePages, prev + 1))}
                    disabled={currentPage === totalTimelinePages}
                    className="px-3 py-2 border border-neutral-200 bg-white rounded-lg disabled:opacity-40 cursor-pointer shadow-sm hover:bg-neutral-50 transition-all active:scale-95"
                  >
                    <i className="fas fa-chevron-right text-neutral-500"></i>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrentPage(totalTimelinePages)}
                    disabled={currentPage === totalTimelinePages}
                    className="px-3 py-2 border border-neutral-200 bg-white rounded-lg disabled:opacity-40 cursor-pointer shadow-sm hover:bg-neutral-50 transition-all active:scale-95"
                  >
                    <i className="fas fa-angle-double-right text-neutral-500"></i>
                  </button>
                </div>
              </div>
            )}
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
          <h3 className="text-3xl font-bold text-neutral-300 tracking-tight mb-3">Awaiting Analysis</h3>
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
                  <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary-700 flex items-center justify-center">
                    <i className="fas fa-info-circle text-xl"></i>
                  </div>
                  <div>
                    <h3 className="font-bold text-lg text-neutral-800 uppercase tracking-tight">Event Details</h3>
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
                      <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest mb-1">Time</p>
                      <p className="text-sm font-bold text-neutral-700">{new Date(selectedLog.created_at).toLocaleString()}</p>
                    </div>
                    <div className="p-4 bg-neutral-50 rounded-xl border border-neutral-100">
                      <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest mb-1">User</p>
                      <p className="text-sm font-bold text-neutral-700">{selectedLog.profiles?.name || 'Unknown'}</p>
                    </div>
                  </div>
                  
                  <div className="p-6 bg-neutral-50 rounded-xl border border-neutral-100">
                    <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest mb-3">Action Information</p>
                    <div className="space-y-2">
                      <div className="flex justify-between">
                        <span className="text-xs text-neutral-500 font-bold uppercase tracking-wider">Name:</span>
                        <span className="text-sm font-bold text-primary">{selectedLog.activity_name}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-xs text-neutral-500 font-bold uppercase tracking-wider">Type:</span>
                        <span className="text-[10px] font-bold px-2 py-0.5 bg-neutral-200 rounded uppercase">{selectedLog.activity_type}</span>
                      </div>
                    </div>
                  </div>

                  {selectedLog.details && Object.keys(selectedLog.details).length > 0 && (
                    <div className="p-6 bg-neutral-50 rounded-xl border border-neutral-100">
                      <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest mb-4">Event Specifics</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-5 gap-x-6">
                        {Object.entries(selectedLog.details).map(([key, value]) => {
                          const normalizedKey = key.toLowerCase().replace(/_/g, '').replace(/\s+/g, '');
                          const hiddenKeys = ['apitoken', 'endpoint', 'status', 'method', 'webhookurl', 'webhooksecret', 'module', 'sessionid', 'organizationid', 'metadata', 'targetid', 'agentids', 'agentid', 'projectid', 'logourl'];
                          if (hiddenKeys.includes(normalizedKey)) return null;
                          if (value === null || value === undefined || value === '') return null;
                          
                          let keyLabel = key
                            .replace(/([A-Z])/g, ' $1')
                            .replace(/_/g, ' ')
                            .replace(/^\w/, (c) => c.toUpperCase())
                            .trim();

                          if (key === 'pathname') keyLabel = 'Page Path';
                          if (key === 'search') keyLabel = 'Search Parameters';
                          if (keyLabel.toLowerCase() === 'id') keyLabel = 'Reference ID';

                          let formattedValue = String(value);
                          if (typeof value === 'boolean') {
                            formattedValue = value ? 'Yes' : 'No';
                          } else if (typeof value === 'string' && value.match(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/)) {
                            formattedValue = new Date(value).toLocaleString('en-IN', {
                              day: '2-digit', month: 'short', year: 'numeric',
                              hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true
                            });
                          } else if (Array.isArray(value)) {
                            formattedValue = value.length > 0 ? value.join(', ') : 'None';
                          } else if (typeof value === 'object') {
                            formattedValue = JSON.stringify(value);
                          }

                          return (
                            <div key={key} className="flex flex-col">
                              <span className="text-[10px] text-neutral-400 font-bold uppercase tracking-wider mb-1">{keyLabel}</span>
                              <span className="text-sm font-bold text-neutral-700 break-all">{formattedValue}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="p-8 bg-neutral-50/80 border-t border-neutral-100 text-center">
                <button 
                  onClick={() => setSelectedLog(null)}
                  className="w-full py-4 bg-primary text-white rounded-xl font-bold text-xs uppercase tracking-[0.2em] shadow-xl shadow-primary/30 hover:scale-[1.02] active:scale-95 transition-all"
                >
                  Close Insights
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  )
}

import { useState, useEffect, useCallback } from 'react';
import { HrmsService } from '../services/hrmsService';
import { useAuth } from './useAuth';
import type {
  AttendanceRecord,
  AttendanceSummary,
  LeaveBalance,
  LeaveRequest,
  PerformanceStats,
  HrmsTask,
  HrmsDocument,
  Payslip,
  LeaveType
} from '../types/hrms';

export function useHRMS() {
  const { user } = useAuth();
  const userId = user?.id || 'guest-user';

  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [attendanceSummary, setAttendanceSummary] = useState<AttendanceSummary | null>(null);
  const [isCheckedIn, setIsCheckedIn] = useState<boolean>(false);
  const [currentAttendanceId, setCurrentAttendanceId] = useState<string | null>(null);

  const [leaveBalance, setLeaveBalance] = useState<LeaveBalance | null>(null);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([]);
  const [teamLeaveRequests, setTeamLeaveRequests] = useState<LeaveRequest[]>([]);

  const [performanceStats, setPerformanceStats] = useState<PerformanceStats | null>(null);
  const [tasks, setTasks] = useState<HrmsTask[]>([]);
  const [documents, setDocuments] = useState<HrmsDocument[]>([]);
  const [payslips, setPayslips] = useState<Payslip[]>([]);

  const currentDate = new Date();
  const currentMonth = currentDate.getMonth() + 1;
  const currentYear = currentDate.getFullYear();

  const loadData = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    try {
      const [attRecs, attSum, lBal, lReqs, tLReqs, perf, tsk, docs, pays] = await Promise.all([
        HrmsService.getAttendanceRecords(userId, currentMonth, currentYear),
        HrmsService.getAttendanceSummary(userId, currentMonth, currentYear),
        HrmsService.getLeaveBalances(userId),
        HrmsService.getLeaveRequests(userId, false),
        HrmsService.getLeaveRequests(userId, true),
        HrmsService.getPerformanceStats(userId),
        HrmsService.getHrmsTasks(userId),
        HrmsService.getDocuments(userId),
        HrmsService.getPayslips(userId)
      ]);

      setAttendanceRecords(attRecs);
      setAttendanceSummary(attSum);
      setLeaveBalance(lBal);
      setLeaveRequests(lReqs);
      setTeamLeaveRequests(tLReqs);
      setPerformanceStats(perf);
      setTasks(tsk);
      setDocuments(docs);
      setPayslips(pays);

      // Check today's check-in status
      const todayStr = new Date().toISOString().split('T')[0];
      const todayRecord = attRecs.find(r => r.date === todayStr);
      if (todayRecord && todayRecord.check_in_time && !todayRecord.check_out_time) {
        setIsCheckedIn(true);
        setCurrentAttendanceId(todayRecord.id);
      } else {
        setIsCheckedIn(false);
        setCurrentAttendanceId(null);
      }
    } catch (err) {
      console.error('[useHRMS] Error loading HRMS data:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.id, userId, currentMonth, currentYear]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, [loadData]);

  const punchCheckIn = async (location?: string) => {
    const rec = await HrmsService.markCheckIn(userId, location);
    setIsCheckedIn(true);
    setCurrentAttendanceId(rec.id);
    loadData();
    return rec;
  };

  const punchCheckOut = async () => {
    if (!currentAttendanceId) return;
    const rec = await HrmsService.markCheckOut(userId, currentAttendanceId);
    setIsCheckedIn(false);
    setCurrentAttendanceId(null);
    loadData();
    return rec;
  };

  const submitLeave = async (payload: {
    leaveType: LeaveType;
    startDate: string;
    endDate: string;
    isHalfDay?: boolean;
    reason: string;
  }) => {
    const newReq = await HrmsService.applyLeave({ userId, ...payload });
    setLeaveRequests(prev => [newReq, ...prev]);
    return newReq;
  };

  const reviewTeamLeave = async (leaveId: string, status: 'approved' | 'rejected', remarks?: string) => {
    await HrmsService.updateLeaveStatus(leaveId, status, remarks);
    setTeamLeaveRequests(prev => prev.map(req => req.id === leaveId ? { ...req, status, reviewer_remarks: remarks } : req));
  };

  const updateTask = async (taskId: string, status: 'pending' | 'in_progress' | 'completed') => {
    await HrmsService.updateHrmsTaskStatus(taskId, status);
    setTasks(prev => prev.map(t => t.id === taskId ? { ...t, status } : t));
  };

  return {
    loading,
    refreshing,
    onRefresh,
    attendanceRecords,
    attendanceSummary,
    isCheckedIn,
    currentAttendanceId,
    punchCheckIn,
    punchCheckOut,
    leaveBalance,
    leaveRequests,
    teamLeaveRequests,
    submitLeave,
    reviewTeamLeave,
    performanceStats,
    tasks,
    updateTask,
    documents,
    payslips
  };
}

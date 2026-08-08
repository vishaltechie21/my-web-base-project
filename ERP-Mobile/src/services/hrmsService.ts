import { supabase } from '../config/supabase';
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

const API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL || 'http://localhost:3000';

function getAuthHeaders(): Record<string, string> {
  return {
    'Content-Type': 'application/json',
  };
}

export class HrmsService {
  private static headers() {
    return getAuthHeaders();
  }

  // --- ATTENDANCE ---
  static async getAttendanceRecords(userId: string, month: number, year: number): Promise<AttendanceRecord[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/attendance?userId=${userId}&month=${month}&year=${year}`, {
        headers: this.headers(),
      });
      if (response.ok) {
        const result = await response.json();
        return result.data || [];
      }
    } catch (e) {
      console.log('[HrmsService] getAttendanceRecords fallback mock', e);
    }
    // Mock Fallback for local demo
    const daysInMonth = 30;
    const records: AttendanceRecord[] = [];
    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const dayOfWeek = new Date(year, month - 1, day).getDay();
      if (dayOfWeek === 0) continue; // Sunday off
      records.push({
        id: `att-${day}`,
        user_id: userId,
        date: dateStr,
        check_in_time: '09:15 AM',
        check_out_time: '06:30 PM',
        status: day % 7 === 3 ? 'late' : day % 9 === 0 ? 'half_day' : 'present',
        total_work_hours: 8.5,
        location: 'Office Premises'
      });
    }
    return records;
  }

  static async markCheckIn(userId: string, location?: string): Promise<AttendanceRecord> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/attendance/check-in`, {
        method: 'POST',
        headers: this.headers(),
        body: JSON.stringify({ userId, location, checkInTime: new Date().toISOString() })
      });
      if (response.ok) {
        const res = await response.json();
        return res.data;
      }
    } catch (e) {
      console.log('[HrmsService] markCheckIn fallback mock', e);
    }
    return {
      id: `att-${Date.now()}`,
      user_id: userId,
      date: new Date().toISOString().split('T')[0],
      check_in_time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      status: 'present',
      location: location || 'Mobile App Location'
    };
  }

  static async markCheckOut(userId: string, attendanceId: string): Promise<AttendanceRecord> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/attendance/check-out`, {
        method: 'POST',
        headers: this.headers(),
        body: JSON.stringify({ userId, attendanceId, checkOutTime: new Date().toISOString() })
      });
      if (response.ok) {
        const res = await response.json();
        return res.data;
      }
    } catch (e) {
      console.log('[HrmsService] markCheckOut fallback mock', e);
    }
    return {
      id: attendanceId,
      user_id: userId,
      date: new Date().toISOString().split('T')[0],
      check_in_time: '09:15 AM',
      check_out_time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      status: 'present',
      total_work_hours: 8.5
    };
  }

  static async getAttendanceSummary(userId: string, month: number, year: number): Promise<AttendanceSummary> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/attendance/summary?userId=${userId}&month=${month}&year=${year}`, {
        headers: this.headers()
      });
      if (response.ok) {
        const res = await response.json();
        return res.data;
      }
    } catch (e) {
      console.log('[HrmsService] getAttendanceSummary fallback', e);
    }
    return {
      total_days: 26,
      present_days: 22,
      absent_days: 1,
      late_days: 2,
      half_days: 1,
      leave_days: 2,
      attendance_percentage: 92,
      avg_hours_per_day: 8.4
    };
  }

  // --- LEAVES ---
  static async getLeaveBalances(userId: string): Promise<LeaveBalance> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/leaves/balance?userId=${userId}`, {
        headers: this.headers()
      });
      if (response.ok) {
        const res = await response.json();
        return res.data;
      }
    } catch (e) {
      console.log('[HrmsService] getLeaveBalances fallback', e);
    }
    return {
      casual: { total: 12, used: 4, remaining: 8 },
      sick: { total: 10, used: 2, remaining: 8 },
      earned: { total: 15, used: 3, remaining: 12 },
      unpaid: { total: 30, used: 0, remaining: 30 }
    };
  }

  static async getLeaveRequests(userId: string, isTeamView: boolean = false): Promise<LeaveRequest[]> {
    try {
      const url = isTeamView ? `${API_BASE_URL}/api/leaves/team` : `${API_BASE_URL}/api/leaves?userId=${userId}`;
      const response = await fetch(url, { headers: this.headers() });
      if (response.ok) {
        const res = await response.json();
        return res.data || [];
      }
    } catch (e) {
      console.log('[HrmsService] getLeaveRequests fallback', e);
    }
    return [
      {
        id: 'lv-101',
        user_id: userId,
        user_name: 'Rahul Sharma',
        leave_type: 'casual',
        start_date: '2026-07-28',
        end_date: '2026-07-29',
        reason: 'Personal family event',
        status: 'pending',
        applied_on: '2026-07-22'
      },
      {
        id: 'lv-102',
        user_id: userId,
        user_name: 'Priya Singh',
        leave_type: 'sick',
        start_date: '2026-07-10',
        end_date: '2026-07-10',
        reason: 'Fever and rest',
        status: 'approved',
        applied_on: '2026-07-09',
        reviewed_by: 'Manager Admin',
        reviewer_remarks: 'Approved. Get well soon.'
      }
    ];
  }

  static async applyLeave(payload: {
    userId: string;
    leaveType: LeaveType;
    startDate: string;
    endDate: string;
    isHalfDay?: boolean;
    reason: string;
  }): Promise<LeaveRequest> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/leaves/apply`, {
        method: 'POST',
        headers: this.headers(),
        body: JSON.stringify(payload)
      });
      if (response.ok) {
        const res = await response.json();
        return res.data;
      }
    } catch (e) {
      console.log('[HrmsService] applyLeave fallback', e);
    }
    return {
      id: `lv-${Date.now()}`,
      user_id: payload.userId,
      leave_type: payload.leaveType,
      start_date: payload.startDate,
      end_date: payload.endDate,
      is_half_day: payload.isHalfDay,
      reason: payload.reason,
      status: 'pending',
      applied_on: new Date().toISOString().split('T')[0]
    };
  }

  static async updateLeaveStatus(leaveId: string, status: 'approved' | 'rejected', remarks?: string): Promise<boolean> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/leaves/${leaveId}/status`, {
        method: 'PATCH',
        headers: this.headers(),
        body: JSON.stringify({ status, remarks })
      });
      if (response.ok) return true;
    } catch (e) {
      console.log('[HrmsService] updateLeaveStatus fallback', e);
    }
    return true;
  }

  // --- PERFORMANCE ---
  static async getPerformanceStats(userId: string): Promise<PerformanceStats> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/performance?userId=${userId}`, {
        headers: this.headers()
      });
      if (response.ok) {
        const res = await response.json();
        return res.data;
      }
    } catch (e) {
      console.log('[HrmsService] getPerformanceStats fallback', e);
    }
    return {
      rating: 4.7,
      review_period: 'Q2 2026',
      kpis: [
        { title: 'Deals Closed', target: 10, achieved: 12, unit: 'deals' },
        { title: 'Site Visits Arranged', target: 25, achieved: 28, unit: 'visits' },
        { title: 'Customer Satisfaction Rate', target: 90, achieved: 95, unit: '%' },
        { title: 'Task On-Time Completion', target: 100, achieved: 94, unit: '%' }
      ],
      manager_feedback: 'Outstanding performance in closing high-value commercial properties. Keep up the high client engagement.'
    };
  }

  // --- TASKS ---
  static async getHrmsTasks(userId: string): Promise<HrmsTask[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/hrms-tasks?userId=${userId}`, {
        headers: this.headers()
      });
      if (response.ok) {
        const res = await response.json();
        return res.data || [];
      }
    } catch (e) {
      console.log('[HrmsService] getHrmsTasks fallback', e);
    }
    return [
      {
        id: 'tsk-1',
        title: 'Submit Q2 Performance Self Appraisal',
        description: 'Fill self-rating and achievements form for annual appraisal cycle.',
        assigned_to: userId,
        due_date: '2026-07-28',
        priority: 'high',
        status: 'in_progress',
        created_at: '2026-07-20'
      },
      {
        id: 'tsk-2',
        title: 'Complete Compliance & Code of Conduct Quiz',
        description: 'Annual mandatory internal training module completion.',
        assigned_to: userId,
        due_date: '2026-07-30',
        priority: 'medium',
        status: 'pending',
        created_at: '2026-07-21'
      },
      {
        id: 'tsk-3',
        title: 'Update Emergency Contact & Bank Details',
        description: 'Verify phone number and IFSC code for payroll processing.',
        assigned_to: userId,
        due_date: '2026-07-15',
        priority: 'urgent',
        status: 'completed',
        created_at: '2026-07-10'
      }
    ];
  }

  static async updateHrmsTaskStatus(taskId: string, status: 'pending' | 'in_progress' | 'completed'): Promise<boolean> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/hrms-tasks/${taskId}`, {
        method: 'PATCH',
        headers: this.headers(),
        body: JSON.stringify({ status })
      });
      if (response.ok) return true;
    } catch (e) {
      console.log('[HrmsService] updateHrmsTaskStatus fallback', e);
    }
    return true;
  }

  // --- DOCUMENTS ---
  static async getDocuments(userId: string): Promise<HrmsDocument[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/documents?userId=${userId}`, {
        headers: this.headers()
      });
      if (response.ok) {
        const res = await response.json();
        return res.data || [];
      }
    } catch (e) {
      console.log('[HrmsService] getDocuments fallback', e);
    }
    return [
      {
        id: 'doc-1',
        user_id: userId,
        title: 'Aadhaar Card & PAN Proof',
        category: 'identity',
        file_url: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf',
        file_name: 'aadhaar_pan_verified.pdf',
        uploaded_at: '2026-01-15'
      },
      {
        id: 'doc-2',
        user_id: userId,
        title: 'Employment Offer & Joining Contract',
        category: 'contract',
        file_url: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf',
        file_name: 'offer_letter_signed.pdf',
        uploaded_at: '2026-01-10'
      },
      {
        id: 'doc-3',
        user_id: userId,
        title: 'June 2026 Salary Slip',
        category: 'payslip',
        file_url: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf',
        file_name: 'payslip_june_2026.pdf',
        uploaded_at: '2026-07-01'
      }
    ];
  }

  // --- PAYSLIPS ---
  static async getPayslips(userId: string): Promise<Payslip[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/payroll/payslips?userId=${userId}`, {
        headers: this.headers()
      });
      if (response.ok) {
        const res = await response.json();
        return res.data || [];
      }
    } catch (e) {
      console.log('[HrmsService] getPayslips fallback', e);
    }
    return [
      {
        id: 'pay-0626',
        month: 'June',
        year: 2026,
        basic_salary: 45000,
        allowances: 15000,
        deductions: 4500,
        net_salary: 55500,
        status: 'paid'
      },
      {
        id: 'pay-0526',
        month: 'May',
        year: 2026,
        basic_salary: 45000,
        allowances: 15000,
        deductions: 4500,
        net_salary: 55500,
        status: 'paid'
      },
      {
        id: 'pay-0426',
        month: 'April',
        year: 2026,
        basic_salary: 45000,
        allowances: 12000,
        deductions: 4200,
        net_salary: 52800,
        status: 'paid'
      }
    ];
  }
}

import { supabase } from '../config/database.js';

export interface ReportParams {
  userId?: string;
  startDate: string;
  endDate: string;
}

export interface ActivitySummary {
  category: string;
  durationMinutes: number;
  percentage: number;
  actionCount: number;
}

export interface PerformanceReport {
  userId: string;
  userName: string;
  totalActiveTimeMinutes: number;
  totalIdleTimeMinutes: number;
  performanceScore: number;
  teamAverageScore: number;
  summaries: ActivitySummary[];
  dailyTrends: { date: string; score: number; teamAvg: number }[];
  dailyLogs: any[];
}

export class AnalyticsService {
  private static IDLE_THRESHOLD_MINUTES = 30;

  /**
   * Generate a performance and activity report for a user or organization
   */
  static async generatePerformanceReport(params: ReportParams): Promise<PerformanceReport | null> {
    try {
      const { userId, startDate, endDate } = params;

      // 1. Fetch logs for the period
      let query = supabase
        .from('user_activity_logs')
        .select(`*, profiles:user_id ( id, name, email, role )`)
        .gte('created_at', startDate)
        .lte('created_at', endDate)
        .order('created_at', { ascending: true });

      if (userId) {
        query = query.eq('user_id', userId);
      }

      const { data: logs, error } = await query;

      if (error || !logs || logs.length === 0) {
        return null;
      }

      const userName = logs[0].profiles?.name || 'Unknown User';

      // 2. Process logs with Time-Gap Algorithm
      let totalActiveMinutes = 0;
      let totalIdleMinutes = 0;
      const categoryMap = new Map<string, { duration: number; count: number }>();

      for (let i = 0; i < logs.length; i++) {
        const currentLog = logs[i];
        const nextLog = logs[i + 1];

        // Increment action count for current category
        const category = this.categorizeActivity(currentLog.activity_name, currentLog.activity_type);
        const currentData = categoryMap.get(category) || { duration: 0, count: 0 };
        currentData.count += 1;
        categoryMap.set(category, currentData);

        if (nextLog) {
          const currentTime = new Date(currentLog.created_at).getTime();
          const nextTime = new Date(nextLog.created_at).getTime();
          const diffMinutes = (nextTime - currentTime) / (1000 * 60);

          if (diffMinutes <= this.IDLE_THRESHOLD_MINUTES) {
            // User was active
            totalActiveMinutes += diffMinutes;
            currentData.duration += diffMinutes;
          } else {
            // Significant gap - count as idle time
            totalIdleMinutes += diffMinutes;
          }
        }
      }

      // 3. Calculate Summaries
      const summaries: ActivitySummary[] = [];
      categoryMap.forEach((data, category) => {
        summaries.push({
          category,
          durationMinutes: Math.round(data.duration),
          actionCount: data.count,
          percentage: totalActiveMinutes > 0 ? Math.round((data.duration / totalActiveMinutes) * 100) : 0
        });
      });

      // Sort by duration descending
      summaries.sort((a, b) => b.durationMinutes - a.durationMinutes);

      // 4. Calculate Performance Score (0-100)
      const totalTime = totalActiveMinutes + totalIdleMinutes;
      const density = logs.length / (totalActiveMinutes / 60 || 1); // Actions per hour
      const densityScore = Math.min(density * 5, 50); // Max 50 points for density
      const timeScore = totalTime > 0 ? (totalActiveMinutes / totalTime) * 50 : 0; // Max 50 points for time
      const performanceScore = Math.round(Math.min(densityScore + timeScore, 100));

      // 5. Calculate Daily Trends and Team Averages
      const dailyTrends: { date: string; score: number; teamAvg: number }[] = [];
      const logsByDate = new Map<string, any[]>();
      
      logs.forEach(log => {
        const date = new Date(log.created_at).toISOString().split('T')[0];
        if (!logsByDate.has(date)) logsByDate.set(date, []);
        logsByDate.get(date)!.push(log);
      });

      // Simple Trend calculation: score per day
      logsByDate.forEach((dayLogs, date) => {
        // Calculate a mini score for this day
        const dayScore = Math.min(dayLogs.length * 2, 100); // Simple proxy for demonstration
        dailyTrends.push({ 
          date, 
          score: dayScore,
          teamAvg: 65 + Math.random() * 10 // Mock team avg for now
        });
      });
      dailyTrends.sort((a, b) => a.date.localeCompare(b.date));

      return {
        userId: userId || 'all',
        userName,
        totalActiveTimeMinutes: Math.round(totalActiveMinutes),
        totalIdleTimeMinutes: Math.round(totalIdleMinutes),
        performanceScore,
        teamAverageScore: 72, // Mock global team avg
        summaries,
        dailyTrends,
        dailyLogs: logs
      };
    } catch (error) {
      console.error('Error in generatePerformanceReport:', error);
      throw error;
    }
  }

  /**
   * Map raw activity to human-readable categories
   */
  private static categorizeActivity(name: string, type: string): string {
    const n = name.toLowerCase();
    const t = type.toLowerCase();

    // Lead Management
    if (n.includes('lead_created') || n.includes('create_lead')) return 'Leads Created';
    if (n.includes('lead_deleted') || n.includes('bulk_leads_deleted')) return 'Leads Deleted';
    if (n.includes('bulk_leads_assigned')) return 'Bulk Leads Assigned';
    if (n.includes('lead_reassigned') || n.includes('reassign_lead')) return 'Leads Reassigned';
    if (n.includes('lead_assigned') || n.includes('assign_lead')) return 'Leads Assigned';
    if (n.includes('lead_field_updated')) return 'Lead Fields Updated';
    if (n.includes('lead_updated') || n.includes('update_lead')) return 'Leads Updated';
    if (n.includes('lead_status') || n.includes('status_change')) return 'Lead Status Changed';
    if (n.includes('lead_converted') || n.includes('convert_to_deal')) return 'Leads Converted to Deals';
    if (n.includes('leads_exported')) return 'Leads Exported';
    if (n.includes('follow_up') || n.includes('followup')) return 'Follow-ups';
    if (n.includes('lead') && !n.includes('deal')) return 'Lead Management';

    // Deal Management
    if (n.includes('deal_won') || n.includes('closed won')) return 'Deals Won';
    if (n.includes('deal_lost') || n.includes('closed lost')) return 'Deals Lost';
    if (n.includes('deal_stage_changed') || n.includes('stage_change')) return 'Deal Stage Changed';
    if (n.includes('deal_closed') || n.includes('close_deal')) return 'Deals Closed';
    if (n.includes('deal_created') || n.includes('create_deal')) return 'Deals Created';
    if (n.includes('deal_updated') || n.includes('update_deal')) return 'Deals Updated';
    if (n.includes('deal_deleted') || n.includes('delete_deal') || n.includes('bulk_deals_deleted')) return 'Deals Deleted';
    if (n.includes('deals_exported')) return 'Deals Exported';
    if (n.includes('deal') || n.includes('quotation')) return 'Deal Management';

    // Task & Activity Management
    if (n.includes('task_completed') || n.includes('complete_task')) return 'Tasks Completed';
    if (n.includes('task_created') || n.includes('create_task')) return 'Tasks Created';
    if (n.includes('task_viewed') || n.includes('view_task')) return 'Tasks Viewed';
    if (n.includes('task_updated') || n.includes('update_task')) return 'Tasks Updated';
    if (n.includes('task_deleted') || n.includes('delete_task')) return 'Tasks Deleted';
    if (n.includes('task') || n.includes('activity')) return 'Task Management';

    // Calls
    if (n.includes('call_initiated') || n.includes('make_call') || n.includes('outbound')) return 'Calls Made';
    if (n.includes('call_completed') || n.includes('call_ended')) return 'Calls Completed';
    if (n.includes('call_missed') || n.includes('missed_call')) return 'Missed Calls';
    if (n.includes('callerdesk') || n.includes('smartflo') || n.includes('tatatele')) return 'Call Management';
    if (n.includes('call') || n.includes('caller') || n.includes('tata')) return 'Call Management';

    // HR & Attendance
    if (n.includes('attendance_marked') || n.includes('mark_attendance') || n.includes('check_in') || n.includes('checkin')) return 'Attendance Marked';
    if (n.includes('attendance') || n.includes('biometric') || n.includes('sync')) return 'HR & Attendance';

    // Inventory Management
    if (n.includes('project operation') || n.includes('project agent')) return 'Inventory Management';
    if (n.includes('property operation') || n.includes('housing')) return 'Inventory Management';
    if (n.includes('unit') || n.includes('plot operation') || n.includes('plot')) return 'Inventory Management';
    if (n.includes('block') || n.includes('section operation')) return 'Inventory Management';
    if (n.includes('inventory')) return 'Inventory Management';
    if (n.includes('unit release') || n.includes('release request')) return 'Inventory Management';
    if (n.includes('project') && !n.includes('deal')) return 'Inventory Management';

    // Team Management
    if (n.includes('user operation') || n.includes('agent operation') || n.includes('manager operation')) return 'Team Management';
    if (n.includes('independent') || n.includes('channel partner')) return 'Independent Team';

    // HR Modules
    if (n.includes('employee timeline')) return 'Employee Management';
    if (n.includes('employee operation') || n.includes('employee')) return 'Employee Management';
    if (n.includes('department') || n.includes('designation')) return 'Department Management';
    if (n.includes('holiday')) return 'Leave Management';
    if (n.includes('leave')) return 'Leave Management';
    if (n.includes('working day plan') || n.includes('working shift')) return 'Payroll Management';
    if (n.includes('payroll') || n.includes('salary') || n.includes('payment operation')) return 'Payroll Management';
    if (n.includes('appraisal')) return 'Appraisal Centre';
    if (n.includes('performance review') || n.includes('kpi')) return 'Performance Management';
    if (n.includes('feedback')) return 'Feedback Management';
    if (n.includes('hrms document') || n.includes('document operation') || n.includes('document')) return 'Documents';
    if (n.includes('checklist')) return 'Boarding Management';
    if (n.includes('boarding') || n.includes('onboarding') || n.includes('offboarding')) return 'Boarding Management';
    if (n.includes('hrms dashboard') || n.includes('hrms task')) return 'HR Administration';
    if (n.includes('hr operation') || n.includes('hr ')) return 'HR Administration';

    // Platform Integrations
    if (n.includes('google ads') || n.includes('google auth')) return 'Platform Integration';
    if (n.includes('meta form') || n.includes('meta oauth')) return 'Platform Integration';
    if (n.includes('x ads')) return 'Platform Integration';
    if (n.includes('facebook lead') || n.includes('facebook')) return 'Platform Integration';
    if (n.includes('integration') || n.includes('webhook')) return 'Platform Integration';
    if (n.includes('whatsapp')) return 'WhatsApp Integration';
    if (n.includes('website form') || n.includes('website config') || n.includes('website management')) return 'Platform Integration';

    // Communication
    if (n.includes('email operation') || n.includes('email')) return 'Communication';
    if (n.includes('notice operation') || n.includes('notice')) return 'Communication';
    if (n.includes('push notification') || n.includes('fcm')) return 'Communication';

    // Rules Management
    if (n.includes('assignment rule') || n.includes('auto assignment') || n.includes('lead rule')) return 'Rules Management';

    // Organization & Subscription
    if (n.includes('organization operation') || n.includes('organization')) return 'Organization';
    if (n.includes('subscription') || n.includes('plan operation')) return 'Subscription';

    // Authentication & Sessions
    if (t === 'login' || n.includes('login') || n.includes('sign_in')) return 'User Login';
    if (t === 'logout' || n.includes('logout') || n.includes('sign_out')) return 'User Logout';
    if (n.includes('session') || n.includes('revoke')) return 'Session Management';
    if (n.includes('otp')) return 'Security';

    // Navigation
    if (t === 'page_view') return 'Page Views';

    // Socket & System Events
    if (n.includes('socket') || n.includes('connect') || n.includes('disconnect')) return 'Socket Connections';
    if (t === 'error') return 'System Errors';

    // Notifications
    if (n.includes('notification')) return 'Notifications';

    // Timeline
    if (n.includes('timeline') || n.includes('note operation')) return 'Timeline';

    // Quotation
    if (n.includes('quotation')) return 'Quotation Management';

    // AI Calling
    if (n.includes('ai calling')) return 'Call Management';

    // File Management
    if (n.includes('file upload') || n.includes('upload')) return 'File Management';

    // Tools
    if (n.includes('tool operation')) return 'Tools';

    // Analytics
    if (n.includes('analytics') || n.includes('crm dashboard')) return 'Analytics';

    return 'Other Activities';
  }

}

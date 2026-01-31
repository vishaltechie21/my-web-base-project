// HRMS Reminder Service
// Scheduled jobs for HRMS automated reminders

import { supabase } from '../config/database.js';
import { TaskKpiService } from './taskKpiService.js';

export class HRMSReminderService {
  /**
   * Send daily birthday reminders
   */
  static async sendBirthdayReminders(): Promise<void> {
    try {
      const today = new Date();
      const todayMonth = today.getMonth() + 1;
      const todayDay = today.getDate();

      // Find employees with birthdays today
      const { data: employees, error } = await supabase
        .from('users')
        .select('id, name, date_of_birth')
        .not('date_of_birth', 'is', null)
        .eq('status', 'active');

      if (error) {
        console.error('Error fetching employees for birthday reminders:', error);
        return;
      }

      for (const employee of employees || []) {
        if (!employee.date_of_birth) continue;

        const birthDate = new Date(employee.date_of_birth);
        if (birthDate.getMonth() + 1 === todayMonth && birthDate.getDate() === todayDay) {
          try {
            await supabase
              .from('notification')
              .insert({
                user_id: employee.id,
                title: 'Happy Birthday!',
                body: `Wishing you a wonderful birthday, ${employee.name}!`,
                type: 'birthday_reminder',
                priority: 'normal',
                channels: ['in_app', 'push', 'email']
              });
          } catch (error) {
            console.error(`Error sending birthday notification to ${employee.id}:`, error);
          }
        }
      }
    } catch (error) {
      console.error('Error in sendBirthdayReminders:', error);
    }
  }

  /**
   * Send weekly appraisal due reminders
   */
  static async sendAppraisalReminders(): Promise<void> {
    try {
      const today = new Date();
      const nextWeek = new Date(today);
      nextWeek.setDate(today.getDate() + 7);

      // Find appraisals due in the next week
      const { data: appraisals, error } = await supabase
        .from('appraisals')
        .select('id, user_id, appraisal_period, end_date')
        .eq('status', 'in_progress')
        .lte('end_date', nextWeek.toISOString().split('T')[0])
        .gte('end_date', today.toISOString().split('T')[0]);

      if (error) {
        console.error('Error fetching appraisals for reminders:', error);
        return;
      }

      for (const appraisal of appraisals || []) {
        try {
          await supabase
            .from('notification')
            .insert({
              user_id: appraisal.user_id,
              title: 'Appraisal Due Soon',
              body: `Your appraisal for ${appraisal.appraisal_period} is due soon. Please complete it.`,
              type: 'appraisal_due',
              priority: 'high',
              channels: ['in_app', 'push', 'email'],
              metadata: { appraisal_id: appraisal.id }
            });
        } catch (error) {
          console.error(`Error sending appraisal reminder for ${appraisal.id}:`, error);
        }
      }
    } catch (error) {
      console.error('Error in sendAppraisalReminders:', error);
    }
  }

  /**
   * Check for contract renewals (monthly)
   */
  static async checkContractRenewals(): Promise<void> {
    try {
      const today = new Date();
      const nextMonth = new Date(today);
      nextMonth.setMonth(today.getMonth() + 1);

      // Find documents expiring in the next month
      const { data: documents, error } = await supabase
        .from('hrms_documents')
        .select('id, user_id, title, expiry_date')
        .not('expiry_date', 'is', null)
        .lte('expiry_date', nextMonth.toISOString().split('T')[0])
        .gte('expiry_date', today.toISOString().split('T')[0]);

      if (error) {
        console.error('Error fetching documents for renewal reminders:', error);
        return;
      }

      for (const document of documents || []) {
        try {
          await supabase
            .from('notification')
            .insert({
              user_id: document.user_id,
              title: 'Contract Renewal Reminder',
              body: `Your document "${document.title}" is expiring soon. Please review and renew.`,
              type: 'contract_renewal',
              priority: 'high',
              channels: ['in_app', 'push', 'email'],
              metadata: { document_id: document.id }
            });
        } catch (error) {
          console.error(`Error sending contract renewal reminder for ${document.id}:`, error);
        }
      }
    } catch (error) {
      console.error('Error in checkContractRenewals:', error);
    }
  }

  /**
   * Send daily attendance missing alerts
   */
  static async sendAttendanceMissingAlerts(): Promise<void> {
    try {
      const today = new Date();
      const todayStr = today.toISOString().split('T')[0];

      // Get all active employees
      const { data: employees, error: empError } = await supabase
        .from('users')
        .select('id, name, organization_id')
        .eq('status', 'active')
        .in('role', ['manager', 'agent']);

      if (empError) {
        console.error('Error fetching employees for attendance alerts:', empError);
        return;
      }

      for (const employee of employees || []) {
        // Check if attendance exists for today
        const { data: _attendance, error: attError } = await supabase
          .from('attendance')
          .select('id')
          .eq('user_id', employee.id)
          .eq('date', todayStr)
          .single();

        if (attError && attError.code === 'PGRST116') {
          // No attendance found - send alert
          try {
            await supabase
              .from('notification')
              .insert({
                user_id: employee.id,
                title: 'Attendance Missing',
                body: `You haven't marked attendance for ${today.toLocaleDateString()}. Please mark it.`,
                type: 'attendance_missing',
                priority: 'normal',
                channels: ['in_app', 'push'],
                metadata: { date: todayStr }
              });
          } catch (error) {
            console.error(`Error sending attendance alert to ${employee.id}:`, error);
          }
        }
      }
    } catch (error) {
      console.error('Error in sendAttendanceMissingAlerts:', error);
    }
  }

  /**
   * Run all reminder checks
   */
  static async runAllReminders(): Promise<void> {
    console.log('Running HRMS reminders...');
    await Promise.all([
      this.sendBirthdayReminders(),
      this.sendAppraisalReminders(),
      this.checkContractRenewals(),
      this.sendAttendanceMissingAlerts(),
      TaskKpiService.calculateAllEmployeesKpi('daily')
    ]);
    console.log('HRMS reminders completed');
  }
}


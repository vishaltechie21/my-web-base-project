import { supabase } from '../config/database.js';
import { hashPassword, generateTempPassword } from '../utils/passwordHash.js';

interface HrUserRecord {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  organization_id: string;
  created_at: string;
  updated_at: string;
}

interface AttendanceFilter {
  startDate?: string;
  endDate?: string;
}

type LeaveStatus = 'approved' | 'rejected';

export class HrService {
  private static readonly emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  private static async ensureOrganization(orgId: string): Promise<void> {
    const { data, error } = await supabase
      .from('users')
      .select('id')
      .eq('id', orgId)
      .eq('role', 'organization')
      .single();

    if (error || !data) {
      throw new Error('Organization not found or unauthorized');
    }
  }

  private static sanitizeName(name: string): string {
    return name.trim().replace(/\s+/g, ' ');
  }

  static async createHrUser(orgId: string, name: string, email: string, password?: string, permissions?: string[]): Promise<{
    hr: HrUserRecord;
    tempPassword?: string;
  }> {
    if (!orgId) {
      throw new Error('Organization ID is required');
    }
    if (!name?.trim()) {
      throw new Error('Name is required');
    }
    if (!email?.trim() || !this.emailRegex.test(email.trim().toLowerCase())) {
      throw new Error('A valid email address is required');
    }

    await this.ensureOrganization(orgId);

    const normalizedEmail = email.trim().toLowerCase();
    const sanitizedName = this.sanitizeName(name);

    const { data: existingUser } = await supabase
      .from('users')
      .select('id')
      .eq('email', normalizedEmail)
      .single();

    if (existingUser) {
      throw new Error('Email already exists');
    }

    if (password?.trim()) {
      const trimmed = password.trim();
      if (trimmed.length < 8) {
        throw new Error('Password must be at least 8 characters long');
      }
      const complexityRegex = /^(?=.*[A-Za-z])(?=.*\d).+$/;
      if (!complexityRegex.test(trimmed)) {
        throw new Error('Password must include at least one letter and one number');
      }
    }

    const chosenPassword = password?.trim() || generateTempPassword();
    const passwordHash = hashPassword(chosenPassword);

    const { data: created, error: insertError } = await supabase
      .from('users')
      .insert({
        name: sanitizedName,
        email: normalizedEmail,
        password_hash: passwordHash,
        role: 'hr',
        parent_id: orgId,
        organization_id: orgId,
        status: 'active',
        permissions: permissions || [],
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (insertError || !created) {
      throw new Error(insertError?.message || 'Failed to create HR user');
    }

    return {
      hr: created as HrUserRecord,
      ...(password ? {} : { tempPassword: chosenPassword }),
    };
  }

  static async updateHrPermissions(orgId: string, hrId: string, permissions: string[]): Promise<HrUserRecord> {
    await this.ensureOrganization(orgId);
    await this.ensureHrWithinOrg(hrId, orgId);

    const { data: updated, error: updateError } = await supabase
      .from('users')
      .update({
        permissions,
        updated_at: new Date().toISOString(),
      })
      .eq('id', hrId)
      .select()
      .single();

    if (updateError || !updated) {
      throw new Error(updateError?.message || 'Failed to update HR permissions');
    }

    return updated as HrUserRecord;
  }

  static async getAllHrUsers(orgId: string): Promise<HrUserRecord[]> {
    await this.ensureOrganization(orgId);

    const { data, error } = await supabase
      .from('users')
      .select('id, name, email, role, status, organization_id, created_at, updated_at, permissions')
      .eq('organization_id', orgId)
      .eq('role', 'hr')
      .order('created_at', { ascending: true });

    if (error) {
      throw new Error(error.message || 'Failed to load HR users');
    }

    return (data as HrUserRecord[]) || [];
  }

  private static async ensureHrWithinOrg(hrId: string, orgId: string): Promise<HrUserRecord> {
    const { data, error } = await supabase
      .from('users')
      .select('id, name, role, organization_id, status, created_at, updated_at')
      .eq('id', hrId)
      .eq('role', 'hr')
      .single();

    if (error || !data) {
      throw new Error('HR user not found');
    }
    if (data.organization_id !== orgId) {
      throw new Error('HR user does not belong to this organization');
    }

    return data as HrUserRecord;
  }

  private static async ensureEmployeeInOrg(employeeId: string, orgId: string): Promise<{
    id: string;
    name: string;
    role: string;
    organization_id: string | null;
  }> {
    const { data, error } = await supabase
      .from('users')
      .select('id, name, role, organization_id')
      .eq('id', employeeId)
      .in('role', ['manager', 'agent'])
      .single();

    if (error || !data) {
      throw new Error('Employee not found');
    }
    if (data.organization_id !== orgId) {
      throw new Error('Employee does not belong to this organization');
    }

    return data;
  }

  static async assignEmployeeToHr(orgId: string, employeeId: string, hrId: string): Promise<void> {
    await this.ensureOrganization(orgId);
    await this.ensureHrWithinOrg(hrId, orgId);
    await this.ensureEmployeeInOrg(employeeId, orgId);

    const { error } = await supabase
      .from('users')
      .update({
        hr_manager_id: hrId,
        updated_at: new Date().toISOString(),
      })
      .eq('id', employeeId);

    if (error) {
      throw new Error(error.message || 'Failed to assign employee to HR');
    }
  }

  static async removeEmployeeFromHr(orgId: string, employeeId: string): Promise<void> {
    await this.ensureOrganization(orgId);
    await this.ensureEmployeeInOrg(employeeId, orgId);

    const { error } = await supabase
      .from('users')
      .update({
        hr_manager_id: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', employeeId);

    if (error) {
      throw new Error(error.message || 'Failed to remove HR assignment');
    }
  }

  static async getHrEmployees(hrId: string, organizationId?: string): Promise<HrUserRecord[]> {
    const { data: hrUser, error: hrError } = await supabase
      .from('users')
      .select('id, organization_id')
      .eq('id', hrId)
      .eq('role', 'hr')
      .single();

    if (hrError || !hrUser) {
      throw new Error('HR user not found');
    }

    if (organizationId && hrUser.organization_id !== organizationId) {
      throw new Error('Unauthorized to view employees for this HR user');
    }

    const { data, error } = await supabase
      .from('users')
      .select('id, name, email, role, status, organization_id, hr_manager_id, created_at, updated_at, department, designation')
      .eq('hr_manager_id', hrId)
      .in('role', ['manager', 'agent'])
      .order('name', { ascending: true });

    if (error) {
      throw new Error(error.message || 'Failed to load HR employee list');
    }

    return (data as HrUserRecord[]) || [];
  }

  private static async getAssignedEmployeeIds(hrId: string): Promise<string[]> {
    const { data, error } = await supabase
      .from('users')
      .select('id')
      .eq('hr_manager_id', hrId)
      .in('role', ['manager', 'agent']);

    if (error) {
      throw new Error(error.message || 'Failed to resolve HR employees');
    }

    return (data || []).map((row) => row.id);
  }

  static async getLeaveRequestsForHr(hrId: string) {
    const employeeIds = await this.getAssignedEmployeeIds(hrId);
    if (employeeIds.length === 0) {
      return [];
    }

    const { data, error } = await supabase
      .from('leave_requests')
      .select(`
        id,
        user_id,
        leave_type_id,
        start_date,
        end_date,
        total_days,
        reason,
        status,
        approved_by,
        approved_at,
        rejection_reason,
        created_at,
        updated_at,
        leave_types (id, name),
        user:users!leave_requests_user_id_fkey (id, name, email, role)
      `)
      .in('user_id', employeeIds)
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(error.message || 'Failed to load leave requests');
    }

    return data || [];
  }

  static async updateLeaveRequestStatus(
    hrId: string,
    requestId: string,
    status: LeaveStatus,
    reason?: string
  ): Promise<void> {
    const employeeIds = await this.getAssignedEmployeeIds(hrId);
    if (employeeIds.length === 0) {
      throw new Error('No employees assigned to this HR');
    }

    const { data: leaveRequest, error: leaveError } = await supabase
      .from('leave_requests')
      .select('id, user_id, status, leave_type_id, total_days')
      .eq('id', requestId)
      .single();

    if (leaveError || !leaveRequest) {
      throw new Error('Leave request not found');
    }

    if (!employeeIds.includes(leaveRequest.user_id)) {
      throw new Error('Unauthorized to update this leave request');
    }

    // Only allow transitions from 'pending'
    if (leaveRequest.status !== 'pending') {
      throw new Error(`Cannot update leave request: status is already '${leaveRequest.status}'`);
    }

    const updatePayload: Record<string, unknown> = {
      status,
      updated_at: new Date().toISOString(),
    };

    if (status === 'approved') {
      updatePayload.approved_by = hrId;
      updatePayload.approved_at = new Date().toISOString();
      updatePayload.rejection_reason = null;
    } else if (status === 'rejected') {
      updatePayload.approved_by = hrId;
      updatePayload.approved_at = null;
      updatePayload.rejection_reason = reason ?? 'Rejected by HR';
    }

    const { error } = await supabase
      .from('leave_requests')
      .update(updatePayload)
      .eq('id', requestId);

    if (error) {
      throw new Error(error.message || 'Failed to update leave status');
    }

    // When approving, deduct from the employee's leave balance
    if (status === 'approved') {
      const currentYear = new Date().getFullYear();

      const { data: balance } = await supabase
        .from('leave_balances')
        .select('id, used_days, allocated_days')
        .eq('user_id', leaveRequest.user_id)
        .eq('leave_type_id', leaveRequest.leave_type_id)
        .eq('year', currentYear)
        .single();

      if (balance) {
        await supabase
          .from('leave_balances')
          .update({ used_days: balance.used_days + leaveRequest.total_days })
          .eq('id', balance.id);
      } else {
        // Create balance record if it doesn't exist yet
        const { data: leaveType } = await supabase
          .from('leave_types')
          .select('max_days_per_year')
          .eq('id', leaveRequest.leave_type_id)
          .single();

        await supabase.from('leave_balances').insert({
          user_id: leaveRequest.user_id,
          leave_type_id: leaveRequest.leave_type_id,
          year: currentYear,
          allocated_days: leaveType?.max_days_per_year ?? 0,
          used_days: leaveRequest.total_days,
          carried_forward_days: 0,
        });
      }
    }
  }

  static async getAttendanceForHr(hrId: string, filters?: AttendanceFilter) {
    const employeeIds = await this.getAssignedEmployeeIds(hrId);
    if (employeeIds.length === 0) {
      return [];
    }

    const endDate = filters?.endDate ? new Date(filters.endDate) : new Date();
    const startDate = filters?.startDate
      ? new Date(filters.startDate)
      : new Date(endDate.getTime() - 7 * 24 * 60 * 60 * 1000);

    const { data, error } = await supabase
      .from('attendance')
      .select(`
        id,
        user_id,
        date,
        check_in_time,
        check_out_time,
        total_work_hours,
        status,
        attendance_source,
        remarks,
        created_at,
        updated_at,
        user:users!attendance_user_id_fkey (id, name, email, role)
      `)
      .in('user_id', employeeIds)
      .gte('date', startDate.toISOString().slice(0, 10))
      .lte('date', endDate.toISOString().slice(0, 10))
      .order('date', { ascending: false });

    if (error) {
      throw new Error(error.message || 'Failed to load attendance records');
    }

    return data || [];
  }
}


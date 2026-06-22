import { Request, Response } from 'express';
import { supabase } from '../config/database.js';
import type { CustomRequest } from '../middleware/auth.js';
import { HierarchyService } from '../authorization/HierarchyService.js';

export class HrmsTaskController {
  /**
   * Get tasks with filters
   */
  static async getTasks(req: Request, res: Response): Promise<void> {
    try {
      const typed = req as CustomRequest;
      const userId = typed.userId;
      const userRole = typed.userRole;
      const userOrgId = typed.organizationId;

      if (!userId || !userRole) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const { assignedTo, assignedBy, status, priority, organizationId, startDate, endDate } = req.query;

      let query = supabase
        .from('hrms_tasks')
        .select(`
          *,
          assigned_to_user:users!hrms_tasks_assigned_to_fkey(id, name, email, role, department),
          assigned_by_user:users!hrms_tasks_assigned_by_fkey(id, name, email, role, department),
          completed_by_user:users!hrms_tasks_completed_by_fkey(id, name, email, role, department),
          last_updated_by_user:users!hrms_tasks_last_updated_by_fkey(id, name, email, role, department)
        `)
        .order('created_at', { ascending: false });

      // Apply scoping
      if (userRole === 'administrator') {
        if (organizationId) {
          query = query.eq('organization_id', organizationId);
        }
        if (assignedTo) {
          if (Array.isArray(assignedTo)) {
            query = query.in('assigned_to', assignedTo);
          } else {
            query = query.eq('assigned_to', assignedTo);
          }
        }
        if (assignedBy) query = query.eq('assigned_by', assignedBy);
      } else if (userRole === 'organization') {
        query = query.eq('organization_id', userOrgId || userId);
        if (assignedTo) {
          if (Array.isArray(assignedTo)) {
            query = query.in('assigned_to', assignedTo);
          } else {
            query = query.eq('assigned_to', assignedTo);
          }
        }
        if (assignedBy) query = query.eq('assigned_by', assignedBy);
      } else {
        const orgId = userOrgId || null;
        let descendants: string[] = [];
        if (orgId) {
          descendants = await HierarchyService.getDescendantUserIds(orgId, userId);
        } else {
          const { data: legacyDescendants } = await supabase
            .from('users')
            .select('id')
            .eq('parent_id', userId);
          descendants = (legacyDescendants || []).map((u) => u.id);
        }

        const allowedUserIds = [userId, ...descendants];
        
        query = query.or(`assigned_to.in.(${allowedUserIds.join(',')}),assigned_by.in.(${allowedUserIds.join(',')})`);
        
        if (assignedTo) {
          const targetIds = Array.isArray(assignedTo) ? assignedTo.map(String) : [String(assignedTo)];
          const scopedTargetIds = targetIds.filter(id => allowedUserIds.includes(id));
          if (scopedTargetIds.length > 0) {
            query = query.in('assigned_to', scopedTargetIds);
          } else {
            query = query.eq('assigned_to', '00000000-0000-0000-0000-000000000000');
          }
        }
        if (assignedBy) {
          const targetBy = String(assignedBy);
          if (allowedUserIds.includes(targetBy)) {
            query = query.eq('assigned_by', targetBy);
          } else {
            query = query.eq('assigned_by', '00000000-0000-0000-0000-000000000000');
          }
        }
      }

      if (status) query = query.eq('status', status);
      if (priority) query = query.eq('priority', priority);
      if (organizationId && (userRole === 'administrator' || userRole === 'organization')) {
        query = query.eq('organization_id', organizationId);
      }
      if (startDate) query = query.gte('created_at', startDate);
      if (endDate) query = query.lte('created_at', endDate);

      const { data, error } = await query;
      if (error) throw error;

      res.json({ success: true, data: data || [] });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Create task
   */
  static async createTask(req: Request, res: Response): Promise<void> {
    try {
      const { ...taskData } = req.body;

      const { data, error } = await supabase
        .from('hrms_tasks')
        .insert(taskData)
        .select(`
          *,
          assigned_to_user:users!hrms_tasks_assigned_to_fkey(id, name, email, role, department),
          assigned_by_user:users!hrms_tasks_assigned_by_fkey(id, name, email, role, department)
        `)
        .single();

      if (error) throw error;
      res.status(201).json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Update task
   */
  static async updateTask(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      const updateData: any = {
        ...req.body,
        updated_at: new Date().toISOString()
      };

      if (req.body.status === 'completed') {
        updateData.completed_at = new Date().toISOString();
        // optionally set completed_by if we extract it from req context
      } else if (req.body.status && req.body.status !== 'completed') {
        updateData.completed_at = null;
      }

      const { data, error } = await supabase
        .from('hrms_tasks')
        .update(updateData)
        .eq('id', id)
        .select(`
          *,
          assigned_to_user:users!hrms_tasks_assigned_to_fkey(id, name, email, role, department),
          assigned_by_user:users!hrms_tasks_assigned_by_fkey(id, name, email, role, department),
          completed_by_user:users!hrms_tasks_completed_by_fkey(id, name, email, role, department),
          last_updated_by_user:users!hrms_tasks_last_updated_by_fkey(id, name, email, role, department)
        `)
        .single();

      if (error) throw error;
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Delete task
   */
  static async deleteTask(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      const { error } = await supabase
        .from('hrms_tasks')
        .delete()
        .eq('id', id);

      if (error) throw error;
      res.json({ success: true, message: 'Task deleted successfully' });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Get task by ID
   */
  static async getTaskById(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      const { data, error } = await supabase
        .from('hrms_tasks')
        .select(`
          *,
          assigned_to_user:users!hrms_tasks_assigned_to_fkey(id, name, email, role, department),
          assigned_by_user:users!hrms_tasks_assigned_by_fkey(id, name, email, role, department),
          completed_by_user:users!hrms_tasks_completed_by_fkey(id, name, email, role, department),
          last_updated_by_user:users!hrms_tasks_last_updated_by_fkey(id, name, email, role, department)
        `)
        .eq('id', id)
        .single();

      if (error) throw error;
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Mark tasks as overdue and check performance impact
   * POST /api/hrms-tasks/mark-overdue
   */
  static async markOverdue(req: Request, res: Response): Promise<void> {
    try {
      const now = new Date().toISOString();

      // 1. Mark as overdue
      const { error: overdueError } = await supabase
        .from('hrms_tasks')
        .update({ status: 'overdue' })
        .lt('due_date', now)
        .not('status', 'eq', 'completed')
        .not('status', 'eq', 'cancelled');

      if (overdueError) throw overdueError;

      // 2. Performance impact check for all active tasks
      const { data: tasks, error: fetchError } = await supabase
        .from('hrms_tasks')
        .select('id, last_updated_at, created_at, update_reminder_hours, performance_impacted, status')
        .not('status', 'eq', 'completed')
        .not('status', 'eq', 'cancelled');

      if (fetchError) throw fetchError;

      const nowTime = new Date().getTime();
      const updates = [];

      for (const task of tasks || []) {
        const lastUpdated = task.last_updated_at || task.created_at;
        const lastUpdateDate = new Date(lastUpdated);
        const reminderHours = task.update_reminder_hours || 24;
        const diffHours = (nowTime - lastUpdateDate.getTime()) / (1000 * 60 * 60);
        const isImpacted = diffHours > reminderHours;

        if (isImpacted !== task.performance_impacted) {
          updates.push(
            supabase
              .from('hrms_tasks')
              .update({ performance_impacted: isImpacted })
              .eq('id', task.id)
          );
        }
      }

      if (updates.length > 0) {
        await Promise.all(updates);
      }

      res.json({ success: true, message: 'Overdue and impact check completed', updated_count: updates.length });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }
}

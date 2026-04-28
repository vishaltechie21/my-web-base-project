import { Request, Response } from 'express';
import { supabase } from '../config/database.js';

export class HrmsTaskController {
  /**
   * Get tasks with filters
   */
  static async getTasks(req: Request, res: Response): Promise<void> {
    try {
      const { assignedTo, assignedBy, status, priority, organizationId, startDate, endDate } = req.query;

      let query = supabase
        .from('hrms_tasks')
        .select(`
          *,
          assigned_to_user:users!hrms_tasks_assigned_to_fkey(id, name, email, role),
          assigned_by_user:users!hrms_tasks_assigned_by_fkey(id, name, email, role),
          completed_by_user:users!hrms_tasks_completed_by_fkey(id, name, email, role),
          last_updated_by_user:users!hrms_tasks_last_updated_by_fkey(id, name, email, role)
        `)
        .order('created_at', { ascending: false });

      if (assignedTo) {
        if (Array.isArray(assignedTo)) {
          query = query.in('assigned_to', assignedTo);
        } else {
          query = query.eq('assigned_to', assignedTo);
        }
      }
      if (assignedBy) query = query.eq('assigned_by', assignedBy);
      if (status) query = query.eq('status', status);
      if (priority) query = query.eq('priority', priority);
      if (organizationId) query = query.eq('organization_id', organizationId);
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
          assigned_to_user:users!hrms_tasks_assigned_to_fkey(id, name, email, role),
          assigned_by_user:users!hrms_tasks_assigned_by_fkey(id, name, email, role)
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

      const { data, error } = await supabase
        .from('hrms_tasks')
        .update({
          ...req.body,
          updated_at: new Date().toISOString()
        })
        .eq('id', id)
        .select(`
          *,
          assigned_to_user:users!hrms_tasks_assigned_to_fkey(id, name, email, role),
          assigned_by_user:users!hrms_tasks_assigned_by_fkey(id, name, email, role),
          completed_by_user:users!hrms_tasks_completed_by_fkey(id, name, email, role),
          last_updated_by_user:users!hrms_tasks_last_updated_by_fkey(id, name, email, role)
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
          assigned_to_user:users!hrms_tasks_assigned_to_fkey(id, name, email, role),
          assigned_by_user:users!hrms_tasks_assigned_by_fkey(id, name, email, role),
          completed_by_user:users!hrms_tasks_completed_by_fkey(id, name, email, role),
          last_updated_by_user:users!hrms_tasks_last_updated_by_fkey(id, name, email, role)
        `)
        .eq('id', id)
        .single();

      if (error) throw error;
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }
}

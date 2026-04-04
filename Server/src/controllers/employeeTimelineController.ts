import { Request, Response } from 'express';
import { supabase } from '../config/database.js';

export class EmployeeTimelineController {
  /**
   * Get all timeline events for an employee
   */
  static async getEmployeeTimelineEvents(req: Request, res: Response): Promise<void> {
    try {
      const { employeeId } = req.params;

      const { data: events, error } = await supabase
        .from('employee_timeline_events')
        .select(`
          *,
          creator:users!employee_timeline_events_created_by_fkey (
            id,
            name,
            email
          )
        `)
        .eq('employee_id', employeeId)
        .order('event_date', { ascending: false });

      if (error) throw error;
      res.json({ success: true, data: events || [] });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Create a new employee timeline event
   */
  static async createTimelineEvent(req: Request, res: Response): Promise<void> {
    try {
      const { employee_id, ...eventData } = req.body;
      const created_by = req.body.created_by; // Ideally from auth middleware

      // Determine organization_id for the employee
      const { data: employee, error: empError } = await supabase
        .from('users')
        .select('organization_id, role, id')
        .eq('id', employee_id)
        .single();

      if (empError || !employee) {
        throw new Error('Employee not found');
      }

      // If the employee is an organization, use their own ID
      const resolvedOrgId = employee.organization_id || 
                            (employee.role === 'organization' ? employee.id : null) || 
                            req.body.organization_id || 
                            created_by;

      const { data, error } = await supabase
        .from('employee_timeline_events')
        .insert({
          employee_id,
          ...eventData,
          organization_id: resolvedOrgId,
          created_by: created_by,
          event_date: eventData.event_date || new Date().toISOString()
        })
        .select('id')
        .single();

      if (error) throw error;
      res.status(201).json({ success: true, id: data.id });
    } catch (error: unknown) {
      console.error('[createTimelineEvent] Error:', error);
      const errorMessage = error instanceof Error ? error.message : 'Internal server error';
      res.status(500).json({ success: false, error: errorMessage });
    }
  }
}

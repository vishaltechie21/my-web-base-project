import { Request, Response } from 'express';
import { supabase } from '../config/database.js';

export class ShiftController {
  /**
   * Get all working shifts for an organization
   */
  static async getShifts(req: Request, res: Response): Promise<void> {
    try {
      const { organizationId } = req.params;

      const { data, error } = await supabase
        .from('working_shifts')
        .select('*')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false });

      if (error) throw error;

      res.json({
        success: true,
        data: data || []
      });
    } catch (error) {
      console.error('Error in getShifts:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Get a single shift by ID
   */
  static async getShiftById(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      const { data, error } = await supabase
        .from('working_shifts')
        .select('*')
        .eq('id', id)
        .single();

      if (error) {
        if (error.code === 'PGRST116') {
          res.status(404).json({ error: 'Shift not found' });
          return;
        }
        throw error;
      }

      res.json({
        success: true,
        data
      });
    } catch (error) {
      console.error('Error in getShiftById:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Create a new working shift
   */
  static async createShift(req: Request, res: Response): Promise<void> {
    try {
      const { organization_id, shift_name, start_time, end_time, grace_minutes, created_by } = req.body;

      if (!organization_id || !shift_name || !start_time || !end_time) {
        res.status(400).json({ error: 'Missing required fields' });
        return;
      }

      const { data, error } = await supabase
        .from('working_shifts')
        .insert({
          organization_id,
          shift_name,
          start_time,
          end_time,
          grace_minutes: grace_minutes || 0,
          created_by,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .select()
        .single();

      if (error) throw error;

      res.status(201).json({
        success: true,
        data
      });
    } catch (error) {
      console.error('Error in createShift:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Update a working shift
   */
  static async updateShift(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const updateData = req.body;

      const { data, error } = await supabase
        .from('working_shifts')
        .update({
          ...updateData,
          updated_at: new Date().toISOString()
        })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      res.json({
        success: true,
        data
      });
    } catch (error) {
      console.error('Error in updateShift:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Delete a working shift
   */
  static async deleteShift(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      // Unassign this shift from all employees first
      const { error: unassignError } = await supabase
        .from('users')
        .update({ shift_id: null })
        .eq('shift_id', id);

      if (unassignError) {
        console.error('Error unassigning shift from employees:', unassignError);
      }

      const { error } = await supabase
        .from('working_shifts')
        .delete()
        .eq('id', id);

      if (error) throw error;

      res.json({
        success: true,
        message: 'Shift deleted successfully'
      });
    } catch (error) {
      console.error('Error in deleteShift:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Assign shift to employee
   */
  static async assignShift(req: Request, res: Response): Promise<void> {
    try {
      const { employeeId, shiftId } = req.body;

      if (!employeeId) {
        res.status(400).json({ error: 'Employee ID is required' });
        return;
      }

      const { error } = await supabase
        .from('users')
        .update({
          shift_id: shiftId || null,
          updated_at: new Date().toISOString()
        })
        .eq('id', employeeId);

      if (error) throw error;

      res.json({
        success: true,
        message: 'Shift assigned successfully'
      });
    } catch (error) {
      console.error('Error in assignShift:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }
}

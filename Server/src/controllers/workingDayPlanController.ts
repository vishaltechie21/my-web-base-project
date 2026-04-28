import { Request, Response } from 'express';
import { supabase } from '../config/database.js';

export class WorkingDayPlanController {
  /**
   * Get all working day plans for an organization
   */
  static async getPlans(req: Request, res: Response): Promise<void> {
    try {
      const { organizationId } = req.params;

      const { data, error } = await supabase
        .from('working_day_plans')
        .select('*')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false });

      if (error) throw error;

      res.json({
        success: true,
        data: data || []
      });
    } catch (error) {
      console.error('Error in getPlans:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Get a single plan by ID
   */
  static async getPlanById(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      const { data, error } = await supabase
        .from('working_day_plans')
        .select('*')
        .eq('id', id)
        .single();

      if (error) {
        if (error.code === 'PGRST116') {
          res.status(404).json({ error: 'Working day plan not found' });
          return;
        }
        throw error;
      }

      res.json({
        success: true,
        data
      });
    } catch (error) {
      console.error('Error in getPlanById:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Create a new working day plan
   */
  static async createPlan(req: Request, res: Response): Promise<void> {
    try {
      const { organization_id, plan_name, working_days, created_by } = req.body;

      if (!organization_id || !plan_name || !working_days) {
        res.status(400).json({ error: 'Missing required fields' });
        return;
      }

      const { data, error } = await supabase
        .from('working_day_plans')
        .insert({
          organization_id,
          plan_name,
          working_days,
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
      console.error('Error in createPlan:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Update a working day plan
   */
  static async updatePlan(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const updateData = req.body;

      const { data, error } = await supabase
        .from('working_day_plans')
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
      console.error('Error in updatePlan:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Delete a working day plan
   */
  static async deletePlan(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      // Unassign this plan from all employees first
      const { error: unassignError } = await supabase
        .from('users')
        .update({ working_day_plan_id: null })
        .eq('working_day_plan_id', id);

      if (unassignError) {
        console.error('Error unassigning plan from employees:', unassignError);
      }

      const { error } = await supabase
        .from('working_day_plans')
        .delete()
        .eq('id', id);

      if (error) throw error;

      res.json({
        success: true,
        message: 'Plan deleted successfully'
      });
    } catch (error) {
      console.error('Error in deletePlan:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Assign plan to employee
   */
  static async assignPlan(req: Request, res: Response): Promise<void> {
    try {
      const { employeeId, planId } = req.body;

      if (!employeeId) {
        res.status(400).json({ error: 'Employee ID is required' });
        return;
      }

      const { error } = await supabase
        .from('users')
        .update({
          working_day_plan_id: planId || null,
          updated_at: new Date().toISOString()
        })
        .eq('id', employeeId);

      if (error) throw error;

      res.json({
        success: true,
        message: 'Plan assigned successfully'
      });
    } catch (error) {
      console.error('Error in assignPlan:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Get employee count by plan
   */
  static async getEmployeeCount(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      const { count, error } = await supabase
        .from('users')
        .select('id', { count: 'exact', head: true })
        .eq('working_day_plan_id', id);

      if (error) throw error;

      res.json({
        success: true,
        count: count || 0
      });
    } catch (error) {
      console.error('Error in getEmployeeCount:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }
}

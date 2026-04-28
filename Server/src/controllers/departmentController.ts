import { Request, Response } from 'express';
import { supabase } from '../config/database.js';

export class DepartmentController {
  /**
   * List all departments
   */
  static async listDepartments(req: Request, res: Response): Promise<void> {
    try {
      const { data, error } = await supabase
        .from('departments')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({ 
        success: false, 
        error: error instanceof Error ? error.message : 'Failed to fetch departments' 
      });
    }
  }

  /**
   * Create a new department
   */
  static async createDepartment(req: Request, res: Response): Promise<void> {
    try {
      const { name, description, department_type, capacity } = req.body;
      
      const { data, error } = await supabase
        .from('departments')
        .insert([{
          name,
          description,
          department_type,
          capacity: capacity || 0,
          is_active: true
        }])
        .select()
        .single();

      if (error) throw error;
      res.status(201).json({ success: true, data });
    } catch (error) {
      res.status(400).json({ 
        success: false, 
        error: error instanceof Error ? error.message : 'Failed to create department' 
      });
    }
  }

  /**
   * Update a department
   */
  static async updateDepartment(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { name, description, department_type, capacity, is_active } = req.body;

      const { data, error } = await supabase
        .from('departments')
        .update({
          name,
          description,
          department_type,
          capacity,
          is_active
        })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      res.json({ success: true, data });
    } catch (error) {
      res.status(400).json({ 
        success: false, 
        error: error instanceof Error ? error.message : 'Failed to update department' 
      });
    }
  }

  /**
   * Delete a department
   */
  static async deleteDepartment(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { error } = await supabase
        .from('departments')
        .delete()
        .eq('id', id);

      if (error) throw error;
      res.json({ success: true, message: 'Department deleted successfully' });
    } catch (error) {
      res.status(400).json({ 
        success: false, 
        error: error instanceof Error ? error.message : 'Failed to delete department' 
      });
    }
  }
}

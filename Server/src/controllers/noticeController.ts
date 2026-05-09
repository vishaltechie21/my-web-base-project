import { Request, Response } from 'express';
import { supabase } from '../config/database.js';

export class NoticeController {
  /**
   * Get active notices for organization
   */
  static async getActiveNotices(req: Request, res: Response): Promise<void> {
    try {
      const { organizationId } = req.params;
      const now = new Date().toISOString();

      const { data, error } = await supabase
        .from('notices')
        .select(`
          *,
          author:users!author_id (id, name, email, role)
        `)
        .eq('organization_id', organizationId)
        .eq('is_active', true)
        .or(`expires_at.is.null,expires_at.gt.${now}`)
        .order('created_at', { ascending: false });

      if (error) throw error;
      res.json({ success: true, data: data || [] });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Get all notices for organization
   */
  static async getAllNotices(req: Request, res: Response): Promise<void> {
    try {
      const { organizationId } = req.params;

      const { data, error } = await supabase
        .from('notices')
        .select(`
          *,
          author:users!author_id (id, name, email, role)
        `)
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      res.json({ success: true, data: data || [] });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Create notice
   */
  static async createNotice(req: Request, res: Response): Promise<void> {
    try {
      const { organization_id, author_id, ...noticeData } = req.body;

      const { data, error } = await supabase
        .from('notices')
        .insert({
          organization_id,
          author_id,
          ...noticeData
        })
        .select(`
          *,
          author:users!author_id (id, name, email, role)
        `)
        .single();

      if (error) throw error;
      res.status(201).json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Update notice
   */
  static async updateNotice(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      const { data, error } = await supabase
        .from('notices')
        .update({
          ...req.body,
          updated_at: new Date().toISOString()
        })
        .eq('id', id)
        .select(`
          *,
          author:users!author_id (id, name, email, role)
        `)
        .single();

      if (error) throw error;
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Delete notice
   */
  static async deleteNotice(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      const { error } = await supabase
        .from('notices')
        .delete()
        .eq('id', id);

      if (error) throw error;
      res.json({ success: true, message: 'Notice deleted successfully' });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }
}

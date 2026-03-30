import { Response, type Request } from 'express';
import { supabase } from '../config/database.js';

type LeadListRequest = Request & {
  userId?: string;
  userRole?: string;
  organizationId?: string;
};

export class LeadController {
  /**
   * List leads for the current user's role and organization
   */
  static async listLeads(req: LeadListRequest, res: Response): Promise<void> {
    try {
      const { userId, userRole, organizationId } = req;
      const { page = 1, limit = 20, status, search } = req.query;

      if (!userId || !userRole) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      let query = supabase
        .from('leads')
        .select('*', { count: 'exact' });

      // Role-based filtering
      if (userRole === 'organization') {
        query = query.eq('organization_id', organizationId || userId);
      } else if (userRole === 'manager') {
        // Fetch manager's agents if necessary, but usually checking parent_id or assigned_to
        // For simplicity, let's assume we list all leads in the organization for managers
        query = query.eq('organization_id', organizationId);
      } else if (userRole === 'agent') {
        query = query.eq('assigned_to', userId);
      }

      // Filter by status
      if (status) {
        query = query.eq('status', status);
      }

      // Search query
      if (search) {
        query = query.or(`full_name.ilike.%${search}%,phone.ilike.%${search}%,email.ilike.%${search}%`);
      }

      // Pagination
      const from = (Number(page) - 1) * Number(limit);
      const to = from + Number(limit) - 1;
      query = query.range(from, to).order('created_at', { ascending: false });

      const { data: leads, error, count } = await query;

      if (error) {
        throw error;
      }

      res.status(200).json({
        success: true,
        data: leads,
        pagination: {
          total: count,
          page: Number(page),
          limit: Number(limit)
        }
      });
    } catch (error) {
      console.error('List leads error:', error);
      res.status(500).json({ success: false, error: 'Internal server error' });
    }
  }
}

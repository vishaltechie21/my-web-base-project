import { Request, Response } from 'express';
import { supabase } from '../config/database.js';
import type { CustomRequest } from '../middleware/auth.js';
import { getRequestAuthContext } from '../authorization/requestAuthContext.js';

export class HrmsDocumentController {
  /**
   * Create document record
   */
  static async createDocument(req: Request, res: Response): Promise<void> {
    try {
      const ctx = await getRequestAuthContext(req as CustomRequest);
      if (!ctx) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      let { user_id } = req.body;
      const { document_type, title, file_path, file_name, file_size, mime_type, uploaded_by, is_confidential, expiry_date, metadata } = req.body;

      const hasManagePermission = ctx.permissions.some(
        (p) => p.module === 'hrms' && p.action === 'documents.manage'
      ) || ctx.legacyRole === 'administrator' || ctx.legacyRole === 'organization';

      if (!hasManagePermission) {
        user_id = ctx.userId;
      }

      const { data, error } = await supabase
        .from('hrms_documents')
        .insert({
          user_id,
          document_type,
          title,
          file_path,
          file_name,
          file_size,
          mime_type,
          uploaded_by,
          is_confidential: is_confidential || false,
          expiry_date: expiry_date || null,
          metadata: metadata || {},
          updated_at: new Date().toISOString()
        })
        .select()
        .single();

      if (error) throw error;
      res.status(201).json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Get documents with filters
   */
  static async getDocuments(req: Request, res: Response): Promise<void> {
    try {
      const ctx = await getRequestAuthContext(req as CustomRequest);
      if (!ctx) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const { userId, documentType, organizationId, managerId } = req.query;

      const hasManagePermission = ctx.permissions.some(
        (p) => p.module === 'hrms' && p.action === 'documents.manage'
      ) || ctx.legacyRole === 'administrator' || ctx.legacyRole === 'organization';

      let queryUserId = userId;
      let queryManagerId = managerId;
      let queryOrgId = organizationId;

      if (!hasManagePermission) {
        // Standard user can only query their own documents
        queryUserId = ctx.userId;
        queryManagerId = undefined;
        queryOrgId = undefined;
      }

      let query = supabase
        .from('hrms_documents')
        .select(`
          *,
          uploaded_by_user:users!hrms_documents_uploaded_by_fkey (id, name),
          user:users!hrms_documents_user_id_fkey!inner (id, name, email, organization_id, reporting_manager_id)
        `);
      
      if (queryOrgId) {
        // Filter by organization via the joined users table
        query = query.eq('user.organization_id', queryOrgId);
      } else if (queryManagerId) {
        // Filter by manager via the joined users table
        query = query.eq('user.reporting_manager_id', queryManagerId);
      } else if (queryUserId) {
        if (Array.isArray(queryUserId)) {
          const validIds = queryUserId.filter(id => 
            id && 
            typeof id === 'string' && 
            id !== '[object Object]' && 
            !id.includes('[object') &&
            id.length > 30
          );
          
          if (validIds.length === 0) {
            res.json({ success: true, data: [] });
            return;
          }
          query = query.in('user_id', validIds);
        } else {
          const userIdStr = String(queryUserId);
          if (userIdStr === '[object Object]' || userIdStr.includes('[object') || userIdStr.length <= 30) {
            res.json({ success: true, data: [] });
            return;
          }
          query = query.eq('user_id', userIdStr);
        }
      }

      if (documentType) {
        query = query.eq('document_type', documentType);
      }

      const { data, error } = await query.order('created_at', { ascending: false });

      if (error) throw error;
      res.json({ success: true, data: data || [] });
    } catch (error: any) {
      console.error('Error in getDocuments:', error);
      res.status(500).json({ 
        success: false, 
        error: error.message || (typeof error === 'string' ? error : 'Internal server error'),
        code: error.code,
        details: error
      });
    }
  }

  /**
   * Delete document
   */
  static async deleteDocument(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      const { error } = await supabase
        .from('hrms_documents')
        .delete()
        .eq('id', id);

      if (error) throw error;
      res.json({ success: true, message: 'Document deleted successfully' });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Get expiring documents
   */
  static async getExpiringDocuments(req: Request, res: Response): Promise<void> {
    try {
      const { organizationId, daysAhead } = req.query;
      const days = daysAhead ? parseInt(daysAhead as string, 10) : 30;

      // Get organization users first
      const { data: users } = await supabase
        .from('users')
        .select('id')
        .eq('organization_id', organizationId)
        .in('role', ['manager', 'agent']);

      const userIds = users?.map(u => u.id) || [];
      if (userIds.length === 0) {
        res.json({ success: true, data: [] });
        return;
      }

      const today = new Date();
      const futureDate = new Date();
      futureDate.setDate(today.getDate() + days);

      const { data, error } = await supabase
        .from('hrms_documents')
        .select('*')
        .in('user_id', userIds)
        .not('expiry_date', 'is', null)
        .gte('expiry_date', today.toISOString().split('T')[0])
        .lte('expiry_date', futureDate.toISOString().split('T')[0])
        .order('expiry_date', { ascending: true });

      if (error) throw error;
      res.json({ success: true, data: data || [] });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }
}

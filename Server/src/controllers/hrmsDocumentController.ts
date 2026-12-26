import { Request, Response } from 'express';
import { supabase } from '../config/database.js';
import type { CustomRequest } from '../middleware/auth.js';
import { getRequestAuthContext } from '../authorization/requestAuthContext.js';
import { resolveDocumentQueryFilters } from '../authorization/hrmsScopeAuthorization.js';

export class HrmsDocumentController {
  /**
   * Create document record
   * Security: always forces uploaded_by = ctx.userId; non-managers can only upload to self.
   */
  static async createDocument(req: Request, res: Response): Promise<void> {
    try {
      const ctx = await getRequestAuthContext(req as CustomRequest);
      if (!ctx) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      let { user_id } = req.body;
      const {
        document_type,
        title,
        file_path,
        file_name,
        file_size,
        mime_type,
        is_confidential,
        expiry_date,
        metadata,
      } = req.body;

      const hasManagePermission =
        ctx.permissions.includes('manage_documents') ||
        ctx.legacyRole === 'administrator' ||
        ctx.legacyRole === 'organization' ||
        ctx.legacyRole === 'hr';

      if (!hasManagePermission || !user_id) {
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
          uploaded_by: ctx.userId,
          is_confidential: is_confidential || false,
          expiry_date: expiry_date || null,
          metadata: metadata || {},
          updated_at: new Date().toISOString(),
        })
        .select()
        .single();

      if (error) throw error;
      res.status(201).json({ success: true, data });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Internal server error',
      });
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

      const scope = await resolveDocumentQueryFilters(ctx, {
        ...(userId !== undefined ? { userId: userId as string | string[] } : {}),
        ...(documentType !== undefined ? { documentType: documentType as string } : {}),
        ...(organizationId !== undefined ? { organizationId: organizationId as string } : {}),
        ...(managerId !== undefined ? { managerId: managerId as string } : {}),
      });

      let query = supabase
        .from('hrms_documents')
        .select(`
          *,
          uploaded_by_user:users!hrms_documents_uploaded_by_fkey (id, name),
          user:users!hrms_documents_user_id_fkey!inner (id, name, email, organization_id, reporting_manager_id)
        `);

      if (scope.organizationId) {
        query = query.eq('user.organization_id', scope.organizationId);
        if (scope.userIds && scope.userIds.length === 1) {
          query = query.eq('user_id', scope.userIds[0]);
        } else if (scope.userIds && scope.userIds.length > 1) {
          query = query.in('user_id', scope.userIds);
        }
      } else if (scope.userIds) {
        if (scope.userIds.length === 0) {
          res.json({ success: true, data: [] });
          return;
        }
        if (scope.userIds.length === 1) {
          query = query.eq('user_id', scope.userIds[0]);
        } else {
          query = query.in('user_id', scope.userIds);
        }
      }

      if (scope.documentType) {
        query = query.eq('document_type', scope.documentType);
      }

      const { data, error } = await query.order('created_at', { ascending: false });

      if (error) throw error;
      res.json({ success: true, data: data || [] });
    } catch (error: unknown) {
      console.error('Error in getDocuments:', error);
      const err = error as { message?: string; code?: string };
      res.status(500).json({
        success: false,
        error: err?.message || (typeof error === 'string' ? error : 'Internal server error'),
        code: err?.code,
      });
    }
  }

  /**
   * Delete document
   * Security: enforces ownership (uploaded_by === ctx.userId && user_id === ctx.userId)
   * or manage_documents permission within the caller's organization.
   */
  static async deleteDocument(req: Request, res: Response): Promise<void> {
    try {
      const ctx = await getRequestAuthContext(req as CustomRequest);
      if (!ctx) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const { id } = req.params;
      if (!id) {
        res.status(400).json({ success: false, error: 'Document ID is required' });
        return;
      }

      const { data: doc, error: fetchError } = await supabase
        .from('hrms_documents')
        .select('id, user_id, uploaded_by, user:users!hrms_documents_user_id_fkey (organization_id)')
        .eq('id', id)
        .maybeSingle();

      if (fetchError) throw fetchError;
      if (!doc) {
        res.status(404).json({ success: false, error: 'Document not found' });
        return;
      }

      const ownerUser = Array.isArray(doc.user) ? doc.user[0] : doc.user;
      const docOrgId = (ownerUser as { organization_id?: string } | null)?.organization_id ?? doc.user_id;

      const isAdmin = ctx.legacyRole === 'administrator';
      const isOrgManager =
        (ctx.legacyRole === 'organization' || ctx.legacyRole === 'hr' || ctx.permissions.includes('manage_documents')) &&
        docOrgId === (ctx.organizationId || ctx.userId);
      const isSelfUploader = doc.user_id === ctx.userId && doc.uploaded_by === ctx.userId;

      if (!isAdmin && !isOrgManager && !isSelfUploader) {
        res.status(403).json({ success: false, error: 'You do not have permission to delete this document' });
        return;
      }

      const { error } = await supabase.from('hrms_documents').delete().eq('id', id);
      if (error) throw error;

      res.json({ success: true, message: 'Document deleted successfully' });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Internal server error',
      });
    }
  }

  /**
   * Get expiring documents
   */
  static async getExpiringDocuments(req: Request, res: Response): Promise<void> {
    try {
      const ctx = await getRequestAuthContext(req as CustomRequest);
      if (!ctx) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const { organizationId, daysAhead } = req.query;
      const effectiveOrgId =
        ctx.legacyRole === 'administrator' && typeof organizationId === 'string' && organizationId
          ? organizationId
          : ctx.organizationId || ctx.userId;

      const days = daysAhead ? parseInt(daysAhead as string, 10) : 30;

      const { data: users } = await supabase
        .from('users')
        .select('id')
        .eq('organization_id', effectiveOrgId)
        .in('role', ['manager', 'agent', 'hr', 'other', 'user']);

      const userIds = users?.map((u) => u.id) || [];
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
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Internal server error',
      });
    }
  }
}

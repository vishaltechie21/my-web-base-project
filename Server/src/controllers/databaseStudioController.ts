import { Request, Response } from 'express';
import { DatabaseStudioService } from '../services/databaseStudioService.js';
import { supabase } from '../config/database.js';

interface AuthRequest extends Request {
  userId?: string;
  userRole?: string;
}

export class DatabaseStudioController {
  /**
   * Fetch complete schema metadata
   */
  static async getMetadata(req: Request, res: Response): Promise<void> {
    try {
      const userRole = (req as AuthRequest).userRole;
      if (userRole !== 'administrator') {
        res.status(403).json({ success: false, error: 'Forbidden' });
        return;
      }

      const metadata = await DatabaseStudioService.getMetadata();
      res.json({ success: true, data: metadata });
    } catch (error) {
      console.error('Error in DatabaseStudioController.getMetadata:', error);
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Fetch table schema (estimated count & columns)
   */
  static async getTableSchema(req: Request, res: Response): Promise<void> {
    try {
      const userRole = (req as AuthRequest).userRole;
      if (userRole !== 'administrator') {
        res.status(403).json({ success: false, error: 'Forbidden' });
        return;
      }

      const tableName = req.params.tableName;
      if (!tableName) {
        res.status(400).json({ success: false, error: 'Table name is required' });
        return;
      }
      const schema = await DatabaseStudioService.getTableSchema(tableName);
      res.json({ success: true, data: schema });
    } catch (error) {
      console.error('Error in DatabaseStudioController.getTableSchema:', error);
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Fetch rows from a table (paginated, sorted, and filtered)
   */
  static async getTableData(req: Request, res: Response): Promise<void> {
    try {
      const userRole = (req as AuthRequest).userRole;
      if (userRole !== 'administrator') {
        res.status(403).json({ success: false, error: 'Forbidden' });
        return;
      }

      const tableName = req.params.tableName;
      if (!tableName) {
        res.status(400).json({ success: false, error: 'Table name is required' });
        return;
      }
      const { limit, offset, sortColumn, sortOrder, filters } = req.body;

      const data = await DatabaseStudioService.getTableData(
        tableName,
        limit,
        offset,
        sortColumn,
        sortOrder,
        filters
      );
      res.json({ success: true, data });
    } catch (error) {
      console.error('Error in DatabaseStudioController.getTableData:', error);
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Execute raw SQL query with audit trail logging
   */
  static async executeQuery(req: Request, res: Response): Promise<void> {
    try {
      const auth = req as AuthRequest;
      if (auth.userRole !== 'administrator') {
        res.status(403).json({ success: false, error: 'Forbidden' });
        return;
      }

      const { sqlQuery } = req.body;
      if (!sqlQuery || !sqlQuery.trim()) {
        res.status(400).json({ success: false, error: 'SQL query is required' });
        return;
      }

      // Query user email for auditing logs
      const { data: user } = await supabase
        .from('users')
        .select('email')
        .eq('id', auth.userId || '')
        .maybeSingle();

      const userEmail = user?.email || 'admin@crm.com';
      const clientIp = req.ip || req.socket.remoteAddress;

      const result = await DatabaseStudioService.executeQuery(
        sqlQuery,
        auth.userId || '',
        userEmail,
        clientIp
      );
      res.json(result);
    } catch (error) {
      console.error('Error in DatabaseStudioController.executeQuery:', error);
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }
}

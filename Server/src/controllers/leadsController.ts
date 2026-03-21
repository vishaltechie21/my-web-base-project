import { Response } from 'express';
import { LeadsService, LeadQueryParams } from '../services/leadsService.js';
import { LeadStatsService } from '../services/leadStatsService.js';
import { CustomRequest } from '../middleware/auth.js';

export class LeadsController {
  static async getLeads(req: CustomRequest, res: Response) {
    try {
      const userRole = req.userRole;
      const userId = req.userId;
      const organizationId = req.organizationId || (req.query.organization_id as string);

      if (!organizationId) {
        return res.status(400).json({ success: false, error: 'organization_id is required' });
      }

      const result = await LeadsService.getLeads(organizationId, userRole || '', userId || '', req.query as unknown as LeadQueryParams);
      return res.status(200).json({ success: true, ...result });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(500).json({ success: false, error: message });
    }
  }

  static async getLeadById(req: CustomRequest, res: Response) {
    try {
      const userRole = req.userRole;
      const userId = req.userId;
      const { id } = req.params;

      if (!id) {
        return res.status(400).json({ success: false, error: 'Lead ID is required' });
      }

      const lead = await LeadsService.getLeadById(id, userRole || '', userId || '');
      return res.status(200).json({ success: true, lead });
    } catch (error: unknown) {
      console.error('Error in getLeadById:', error);
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(message.includes('Unauthorized') ? 403 : 500)
                .json({ success: false, error: message });
    }
  }

  static async createLead(req: CustomRequest, res: Response) {
    try {
      const userRole = req.userRole;
      const userId = req.userId;
      
      const lead = await LeadsService.createLead(userId || '', userRole || '', req.body);
      return res.status(201).json({ success: true, lead });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(400).json({ success: false, error: message });
    }
  }

  static async updateLead(req: CustomRequest, res: Response) {
    try {
      const userRole = req.userRole;
      const userId = req.userId;
      const { id } = req.params;

      if (!id) {
        return res.status(400).json({ success: false, error: 'Lead ID is required' });
      }

      const lead = await LeadsService.updateLead({ 
        id, 
        updateData: req.body, 
        userRole: userRole || '', 
        userId: userId || '' 
      });
      return res.status(200).json({ success: true, lead });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(400).json({ success: false, error: message });
    }
  }

  static async deleteLead(req: CustomRequest, res: Response) {
    try {
      const userRole = req.userRole;
      const userId = req.userId;
      const { id } = req.params;

      if (!id) {
        return res.status(400).json({ success: false, error: 'Lead ID is required' });
      }

      const result = await LeadsService.deleteLead(id, userRole || '', userId || '');
      return res.status(200).json(result);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(400).json({ success: false, error: message });
    }
  }

  static async importLeads(req: CustomRequest, res: Response) {
    try {
      const userRole = req.userRole;
      const userId = req.userId;
      const organizationId = req.organizationId || req.body.organization_id;

      if (!organizationId) {
        return res.status(400).json({ success: false, error: 'organization_id is required' });
      }

      const leads = await LeadsService.importLeads(organizationId, userId || '', userRole || '', req.body.leads);
      return res.status(201).json({ success: true, count: leads.length, leads });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(400).json({ success: false, error: message });
    }
  }

  static async getLeadStats(req: CustomRequest, res: Response) {
    try {
      const { organizationId, agentId } = req.query;
      const stats = await LeadStatsService.getLeadSourceStats(organizationId as string, agentId as string);
      return res.status(200).json({ success: true, ...stats });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(500).json({ success: false, error: message });
    }
  }

  static async getDealStats(req: CustomRequest, res: Response) {
    try {
      const { organizationId, agentId } = req.query;
      const stats = await LeadStatsService.getDealSourceStats(organizationId as string, agentId as string);
      return res.status(200).json({ success: true, ...stats });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(500).json({ success: false, error: message });
    }
  }

  static async convertToSale(req: CustomRequest, res: Response) {
    try {
      const userRole = req.userRole;
      const userId = req.userId;
      const { id } = req.params;

      if (!id) {
        return res.status(400).json({ success: false, error: 'Lead ID is required' });
      }

      const result = await LeadsService.convertToSale(id, req.body, userRole || '', userId || '');
      return res.status(200).json({ success: true, ...result });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(400).json({ success: false, error: message });
    }
  }
}

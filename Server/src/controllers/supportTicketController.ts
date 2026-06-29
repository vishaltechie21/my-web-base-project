import { Request, Response } from 'express';
import { supabase } from '../config/database.js';
import { SupportTicketAccessService } from '../services/SupportTicketAccessService.js';
import type { CustomRequest } from '../middleware/auth.js';

export class SupportTicketController {
  /**
   * Get eligible recipients for ticket creation
   */
  static async getEligibleRecipients(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.userId;
      const organizationId = req.organizationId || null;

      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const eligibleUserIds = await SupportTicketAccessService.getEligibleTicketRecipients(
        userId,
        organizationId
      );

      // Fetch user details
      const { data: users, error } = await supabase
        .from('users')
        .select('id, name, email, role, designation, department')
        .in('id', eligibleUserIds)
        .eq('status', 'active')
        .order('name');

      if (error) throw error;

      res.json({ success: true, data: users || [] });
    } catch (error) {
      console.error('Error fetching eligible recipients:', error);
      res.status(500).json({ success: false, error: 'Failed to fetch eligible recipients' });
    }
  }

  /**
   * Create a new support ticket
   */
  static async createTicket(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.userId;
      const organizationId =
        req.organizationId ||
        req.user?.organizationId ||
        (req.userRole === 'organization' ? userId : null);
      const { subject, description, priority, tags, attachments, image_urls, video_url } = req.body;

      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      // Validate required fields
      if (!subject) {
        res.status(400).json({ success: false, error: 'Subject is required' });
        return;
      }

      // Determine organization-level assignee: find an admin/organization user for this organization
      let assigned_to = userId; // fallback

      if (organizationId) {
        const { data: admins } = await supabase
          .from('users')
          .select('id')
          .eq('organization_id', organizationId)
          .in('role', ['organization', 'administrator'])
          .eq('status', 'active')
          .limit(1);

        if (admins && admins.length > 0) {
          assigned_to = admins[0]?.id ?? userId;
        }
      }

      // Generate ticket number (format: TKT-YYYYMMDD-XXX)
      const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const { count } = await supabase
        .from('support_tickets')
        .select('id', { count: 'exact', head: true })
        .like('ticket_number', `TKT-${today}-%`);

      const ticketNumber = `TKT-${today}-${String((count || 0) + 1).padStart(3, '0')}`;

      // Create ticket assigned to organization admin/support user
      const { data: ticket, error } = await supabase
        .from('support_tickets')
        .insert({
          ticket_number: ticketNumber,
          subject,
          description,
          priority: priority || 'medium',
          created_by: userId,
          assigned_to,
          organization_id: organizationId,
          status: 'pending',
          tags: tags || [],
          attachments: attachments || [],
          image_urls: image_urls || [],
          video_url: video_url || null
        })
        .select()
        .single();

      if (error) throw error;

      // Create initial message if description provided
      if (description) {
        await supabase.from('support_ticket_messages').insert({
          ticket_id: ticket.id,
          user_id: userId,
          message: description,
          is_internal: false
        });
      }

      res.status(201).json({ success: true, data: ticket });
    } catch (error) {
      console.error('Error creating ticket:', error);
      res.status(500).json({ success: false, error: 'Failed to create ticket' });
    }
  }

  /**
   * Get tickets for current user
   * - Organization/Administrator: see all tickets in their organization
   * - Users with 'access_support_tickets' permission: see all tickets in organization
   * - Other users: see only tickets they created or are assigned to
   */
  static async getMyTickets(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.userId;
      const { status, priority } = req.query;

      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      // Get user details to check role and permissions
      const { data: user, error: userError } = await supabase
        .from('users')
        .select('role, organization_id, permissions')
        .eq('id', userId)
        .single();

      if (userError || !user) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      // Check if user can view all tickets
      const canViewAllTickets =
        user.role === 'organization' ||
        user.role === 'administrator' ||
        (Array.isArray(user.permissions) && user.permissions.includes('access_support_tickets'));

      let query = supabase
        .from('support_tickets')
        .select(`
          *,
          creator:created_by(id, name, email, role),
          assignee:assigned_to(id, name, email, role)
        `);

      // Apply access filter
      if (canViewAllTickets && user.organization_id) {
        // View all tickets in organization
        query = query.eq('organization_id', user.organization_id);
      } else {
        // View only own tickets (created by or assigned to)
        query = query.or(`created_by.eq.${userId},assigned_to.eq.${userId}`);
      }

      query = query.order('created_at', { ascending: false });

      if (status) {
        query = query.eq('status', status);
      }
      if (priority) {
        query = query.eq('priority', priority);
      }

      const { data, error } = await query;

      if (error) throw error;

      res.json({ success: true, data: data || [] });
    } catch (error) {
      console.error('Error fetching tickets:', error);
      res.status(500).json({ success: false, error: 'Failed to fetch tickets' });
    }
  }

  /**
   * Get ticket by ID with messages
   */
  static async getTicketById(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.userId;
      const { ticketId } = req.params;

      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      // Fetch ticket
      const { data: ticket, error: ticketError } = await supabase
        .from('support_tickets')
        .select(`
          *,
          creator:created_by(id, name, email, role),
          assignee:assigned_to(id, name, email, role)
        `)
        .eq('id', ticketId)
        .single();

      if (ticketError) throw ticketError;
      if (!ticket) {
        res.status(404).json({ success: false, error: 'Ticket not found' });
        return;
      }

      // Check access
      if (!await SupportTicketAccessService.canAccessTicket(userId, ticket)) {
        res.status(403).json({ success: false, error: 'Access denied' });
        return;
      }

      // Fetch messages
      const { data: messages, error: messagesError } = await supabase
        .from('support_ticket_messages')
        .select(`
          *,
          user:user_id(id, name, email, role)
        `)
        .eq('ticket_id', ticketId)
        .order('created_at', { ascending: true });

      if (messagesError) throw messagesError;

      res.json({ success: true, data: { ...ticket, messages: messages || [] } });
    } catch (error) {
      console.error('Error fetching ticket:', error);
      res.status(500).json({ success: false, error: 'Failed to fetch ticket' });
    }
  }

  /**
   * Add message to ticket
   */
  static async addMessage(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.userId;
      const { ticketId } = req.params;
      const { message, attachments, is_internal } = req.body;

      if (!userId || !message) {
        res.status(400).json({ success: false, error: 'Message is required' });
        return;
      }

      // Check ticket access
      const { data: ticket } = await supabase
        .from('support_tickets')
        .select('created_by, assigned_to, organization_id')
        .eq('id', ticketId)
        .single();

      if (!ticket || !await SupportTicketAccessService.canAccessTicket(userId, ticket)) {
        res.status(403).json({ success: false, error: 'Access denied' });
        return;
      }

      // Add message
      const { data, error } = await supabase
        .from('support_ticket_messages')
        .insert({
          ticket_id: ticketId,
          user_id: userId,
          message,
          attachments: attachments || [],
          is_internal: is_internal || false
        })
        .select(`
          *,
          user:user_id(id, name, email, role)
        `)
        .single();

      if (error) throw error;

      // Update ticket updated_at
      await supabase
        .from('support_tickets')
        .update({ updated_at: new Date().toISOString() })
        .eq('id', ticketId);

      res.status(201).json({ success: true, data });
    } catch (error) {
      console.error('Error adding message:', error);
      res.status(500).json({ success: false, error: 'Failed to add message' });
    }
  }

  /**
   * Update ticket status
   */
  static async updateTicketStatus(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.userId;
      const { ticketId } = req.params;
      const { status, deadline } = req.body;

      if (!userId || !status) {
        res.status(400).json({ success: false, error: 'Status is required' });
        return;
      }

      // Check ticket access
      const { data: ticket } = await supabase
        .from('support_tickets')
        .select('created_by, assigned_to, status, organization_id')
        .eq('id', ticketId)
        .single();

      if (!ticket || !await SupportTicketAccessService.canAccessTicket(userId, ticket)) {
        res.status(403).json({ success: false, error: 'Access denied' });
        return;
      }

      const updates: Record<string, unknown> = { status, updated_at: new Date().toISOString() };

      // Set deadline when status changes to in_progress
      if (status === 'in_progress' && ticket.status !== 'in_progress') {
        if (!deadline) {
          res.status(400).json({ success: false, error: 'Deadline is required when changing status to in_progress' });
          return;
        }
        updates.deadline = deadline;
      }

      if (status === 'resolved' && ticket.status !== 'resolved') {
        updates.resolved_at = new Date().toISOString();
      }
      if (status === 'closed' && ticket.status !== 'closed') {
        updates.closed_at = new Date().toISOString();
      }

      const { data, error } = await supabase
        .from('support_tickets')
        .update(updates)
        .eq('id', ticketId)
        .select()
        .single();

      if (error) throw error;

      res.json({ success: true, data });
    } catch (error) {
      console.error('Error updating ticket status:', error);
      res.status(500).json({ success: false, error: 'Failed to update ticket status' });
    }
  }

  /**
   * Get ticket counts by status
   * - Organization/Administrator: count all tickets in their organization
   * - Users with 'access_support_tickets' permission: count all tickets in organization
   * - Other users: count only tickets they created or are assigned to
   */
  static async getTicketCounts(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.userId;

      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      // Get user details to check role and permissions
      const { data: user, error: userError } = await supabase
        .from('users')
        .select('role, organization_id, permissions')
        .eq('id', userId)
        .single();

      if (userError || !user) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      // Check if user can view all tickets
      const canViewAllTickets =
        user.role === 'organization' ||
        user.role === 'administrator' ||
        (Array.isArray(user.permissions) && user.permissions.includes('access_support_tickets'));

      let query = supabase
        .from('support_tickets')
        .select('status');

      // Apply access filter
      if (canViewAllTickets && user.organization_id) {
        // Count all tickets in organization
        query = query.eq('organization_id', user.organization_id);
      } else {
        // Count only own tickets (created by or assigned to)
        query = query.or(`created_by.eq.${userId},assigned_to.eq.${userId}`);
      }

      const { data, error } = await query;

      if (error) throw error;

      const counts = {
        total: data?.length || 0,
        pending: data?.filter(t => t.status === 'pending').length || 0,
        in_progress: data?.filter(t => t.status === 'in_progress').length || 0,
        resolved: data?.filter(t => t.status === 'resolved').length || 0,
        closed: data?.filter(t => t.status === 'closed').length || 0
      };

      res.json({ success: true, data: counts });
    } catch (error) {
      console.error('Error fetching ticket counts:', error);
      res.status(500).json({ success: false, error: 'Failed to fetch ticket counts' });
    }
  }
}

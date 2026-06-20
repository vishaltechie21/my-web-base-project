import { API_BASE_URL, getAuthHeaders } from '../api';
import type {
  SupportTicket,
  TicketWithMessages,
  CreateTicketData,
  EligibleRecipient,
  TicketCounts,
  TicketStatus,
  TicketPriority,
  TicketMessage
} from '../types/supportTicket';

const getHeaders = () => ({
  ...getAuthHeaders(),
  'Content-Type': 'application/json'
});

export class SupportTicketService {
  /**
   * Get eligible recipients for creating tickets
   */
  static async getEligibleRecipients(): Promise<EligibleRecipient[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/support-tickets/eligible-recipients`, {
        headers: getHeaders()
      });

      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || 'Failed to fetch eligible recipients');
      }

      const result = await response.json();
      return result.data || [];
    } catch (error) {
      console.error('Error in getEligibleRecipients:', error);
      throw error;
    }
  }

  /**
   * Create a new support ticket
   */
  static async createTicket(ticketData: CreateTicketData): Promise<SupportTicket> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/support-tickets`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(ticketData)
      });

      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || 'Failed to create ticket');
      }

      const result = await response.json();
      return result.data;
    } catch (error) {
      console.error('Error in createTicket:', error);
      throw error;
    }
  }

  /**
   * Get all tickets for current user (created by or assigned to)
   */
  static async getMyTickets(
    status?: TicketStatus,
    priority?: TicketPriority
  ): Promise<SupportTicket[]> {
    try {
      const params = new URLSearchParams();
      if (status) params.append('status', status);
      if (priority) params.append('priority', priority);

      const response = await fetch(
        `${API_BASE_URL}/api/support-tickets/my-tickets?${params.toString()}`,
        {
          headers: getHeaders()
        }
      );

      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || 'Failed to fetch tickets');
      }

      const result = await response.json();
      return result.data || [];
    } catch (error) {
      console.error('Error in getMyTickets:', error);
      throw error;
    }
  }

  /**
   * Get ticket by ID with messages
   */
  static async getTicketById(ticketId: string): Promise<TicketWithMessages> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/support-tickets/${ticketId}`, {
        headers: getHeaders()
      });

      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || 'Failed to fetch ticket');
      }

      const result = await response.json();
      return result.data;
    } catch (error) {
      console.error('Error in getTicketById:', error);
      throw error;
    }
  }

  /**
   * Add message to ticket
   */
  static async addMessage(
    ticketId: string,
    message: string,
    attachments?: unknown[],
    isInternal?: boolean
  ): Promise<TicketMessage> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/support-tickets/${ticketId}/messages`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({
          message,
          attachments: attachments || [],
          is_internal: isInternal || false
        })
      });

      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || 'Failed to add message');
      }

      const result = await response.json();
      return result.data;
    } catch (error) {
      console.error('Error in addMessage:', error);
      throw error;
    }
  }

  /**
   * Update ticket status
   */
  static async updateTicketStatus(ticketId: string, status: TicketStatus): Promise<SupportTicket> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/support-tickets/${ticketId}/status`, {
        method: 'PATCH',
        headers: getHeaders(),
        body: JSON.stringify({ status })
      });

      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || 'Failed to update ticket status');
      }

      const result = await response.json();
      return result.data;
    } catch (error) {
      console.error('Error in updateTicketStatus:', error);
      throw error;
    }
  }

  /**
   * Get ticket counts by status
   */
  static async getTicketCounts(): Promise<TicketCounts> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/support-tickets/counts`, {
        headers: getHeaders()
      });

      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || 'Failed to fetch ticket counts');
      }

      const result = await response.json();
      return result.data;
    } catch (error) {
      console.error('Error in getTicketCounts:', error);
      return { total: 0, pending: 0, in_progress: 0, resolved: 0, closed: 0 };
    }
  }
}

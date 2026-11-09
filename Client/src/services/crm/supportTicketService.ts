import { API_BASE_URL, getAuthHeaders } from '@core/http/api';
import type {
  SupportTicket,
  TicketWithMessages,
  CreateTicketData,
  EligibleRecipient,
  TicketCounts,
  TicketStatus,
  TicketPriority,
  TicketMessage
} from '../../types/supportTicket';

const getHeaders = () => ({
  ...getAuthHeaders(),
  'Content-Type': 'application/json'
});

export class SupportTicketService {
  /**
   * Validate file size
   */
  static validateFileSize(file: File, resourceType: 'image' | 'video'): void {
    const maxSizeMB = resourceType === 'image' ? 1 : 10;
    const maxSizeBytes = maxSizeMB * 1024 * 1024;

    if (file.size > maxSizeBytes) {
      throw new Error(
        `${resourceType === 'image' ? 'Image' : 'Video'} size must be less than ${maxSizeMB}MB`
      );
    }
  }

  /**
   * Upload file to Cloudinary
   */
  static async uploadToCloudinary(
    file: File,
    resourceType: 'image' | 'video'
  ): Promise<string> {
    try {
      // Validate file size first
      this.validateFileSize(file, resourceType);

      const formData = new FormData();
      formData.append('file', file);
      formData.append('folder', 'support_tickets');

      // Parse Cloudinary URL from env
      const cloudinaryUrl = 'cloudinary://267561471245388:Jf6mRWVjc1Pjr-6L8LQuieN-ytA@ddqs3d1nu';
      const cloudName = cloudinaryUrl.split('@')[1];
      const apiKey = cloudinaryUrl.split('://')[1].split(':')[0];
      const apiSecret = cloudinaryUrl.split(':')[2].split('@')[0];

      // Generate timestamp
      const timestamp = Math.round(Date.now() / 1000).toString();

      // Create signature for authenticated upload
      const paramsToSign = `folder=support_tickets&timestamp=${timestamp}${apiSecret}`;

      // Use SubtleCrypto for SHA-1 signature
      const encoder = new TextEncoder();
      const dataToHash = encoder.encode(paramsToSign);
      const hashBuffer = await crypto.subtle.digest('SHA-1', dataToHash);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const signature = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');

      formData.append('api_key', apiKey);
      formData.append('timestamp', timestamp);
      formData.append('signature', signature);

      const response = await fetch(
        `https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`,
        {
          method: 'POST',
          body: formData
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error?.message || `Failed to upload ${resourceType}`);
      }

      const uploadData = await response.json();
      return uploadData.secure_url;
    } catch (error) {
      console.error(`Error uploading ${resourceType} to Cloudinary:`, error);
      throw error;
    }
  }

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
  static async updateTicketStatus(ticketId: string, status: TicketStatus, deadline?: string): Promise<SupportTicket> {
    try {
      const body: Record<string, unknown> = { status };
      if (deadline) {
        body.deadline = deadline;
      }

      const response = await fetch(`${API_BASE_URL}/api/support-tickets/${ticketId}/status`, {
        method: 'PATCH',
        headers: getHeaders(),
        body: JSON.stringify(body)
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

import { getAuthHeaders } from '@core/http/api';
import type {
  Feedback,
  CreateFeedbackDTO,
  CreateMessageDTO,
  FeedbackMessage,
  FeedbackStatus
} from '@shared/types/feedback';
import type { CrmUserProfile } from '@shared/types/user';

export class FeedbackService {
  private baseUrl: string;

  constructor(private user: CrmUserProfile, private organizationId?: string | null) {
    const isLocalhost = typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
    this.baseUrl = import.meta.env.VITE_API_BASE_URL || 
      (isLocalhost ? 'http://127.0.0.1:3002' : (import.meta.env.VITE_APP_URL || 'https://crm.vishraytechnology.com'));
  }

  private async getHeaders() {
    const headers: Record<string, string> = {
      ...getAuthHeaders(),
      'X-User-Id': this.user.id,
      'X-User-Role': this.user.role
    };

    if (this.organizationId && this.organizationId !== 'undefined' && this.organizationId !== 'null') {
      headers['X-Organization-Id'] = this.organizationId;
    }

    return headers;
  }

  /**
   * Create new feedback
   */
  async createFeedback(data: CreateFeedbackDTO): Promise<Feedback> {
    try {
      const response = await fetch(`${this.baseUrl}/api/feedback`, {
        method: 'POST',
        headers: await this.getHeaders(),
        body: JSON.stringify(data)
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || error.error || 'Failed to create feedback');
      }

      const result = await response.json();
      return result.data;
    } catch (error) {
      console.error('Error creating feedback:', error);
      throw error;
    }
  }

  /**
   * Get feedback list
   */
  async getFeedbackList(filters: { status?: string; type?: string; priority?: string } = {}): Promise<Feedback[]> {
    try {
      const queryParams = new URLSearchParams();
      if (filters.status) queryParams.append('status', filters.status);
      if (filters.type) queryParams.append('type', filters.type);
      if (filters.priority) queryParams.append('priority', filters.priority);

      const response = await fetch(`${this.baseUrl}/api/feedback?${queryParams.toString()}`, {
        method: 'GET',
        headers: await this.getHeaders()
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || error.error || 'Failed to fetch feedback list');
      }

      const result = await response.json();
      return result.data;
    } catch (error) {
      console.error('Error fetching feedback list:', error);
      throw error;
    }
  }

  /**
   * Get feedback details
   */
  async getFeedbackDetails(id: string): Promise<Feedback> {
    try {
      const response = await fetch(`${this.baseUrl}/api/feedback/${id}`, {
        method: 'GET',
        headers: await this.getHeaders()
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || error.error || 'Failed to fetch feedback details');
      }

      const result = await response.json();
      return result.data;
    } catch (error) {
      console.error('Error fetching feedback details:', error);
      throw error;
    }
  }

  /**
   * Send a message
   */
  async sendMessage(data: CreateMessageDTO): Promise<FeedbackMessage> {
    try {
      const response = await fetch(`${this.baseUrl}/api/feedback/message`, {
        method: 'POST',
        headers: await this.getHeaders(),
        body: JSON.stringify(data)
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || error.error || 'Failed to send message');
      }

      const result = await response.json();
      return result.data;
    } catch (error) {
      console.error('Error sending message:', error);
      throw error;
    }
  }

  /**
   * Update status
   */
  async updateStatus(id: string, status: FeedbackStatus): Promise<void> {
    try {
      const response = await fetch(`${this.baseUrl}/api/feedback/${id}/status`, {
        method: 'PATCH',
        headers: await this.getHeaders(),
        body: JSON.stringify({ status })
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || error.error || 'Failed to update status');
      }
    } catch (error) {
      console.error('Error updating status:', error);
      throw error;
    }
  }

  /**
   * Delete feedback
   */
  async deleteFeedback(id: string): Promise<void> {
    try {
      const response = await fetch(`${this.baseUrl}/api/feedback/${id}`, {
        method: 'DELETE',
        headers: await this.getHeaders()
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || error.error || 'Failed to delete feedback');
      }
    } catch (error) {
      console.error('Error deleting feedback:', error);
      throw error;
    }
  }
}


import { API_BASE_URL } from '@core/http/api';

export interface EmailMessage {
  to: string | string[];
  subject: string;
  text?: string;
  html?: string;
  attachments?: Array<{
    filename: string;
    content: string;
    contentType?: string;
  }>;
}

export interface EmailResponse {
  success: boolean;
  data?: {
    messageId: string;
    service: string;
    recipient: string | string[];
  };
  error?: string;
}

export class EmailService {
  /**
   * Send a plain text or HTML email
   */
  static async sendEmail(message: EmailMessage): Promise<EmailResponse> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/email/send`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(message),
      });

      const result = await response.json();
      
      if (!response.ok) {
        return {
          success: false,
          error: result.error || 'Failed to send email'
        };
      }

      return {
        success: true,
        data: result.data
      };
    } catch (error) {
      console.error('Error in EmailService.sendEmail:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'An unknown error occurred'
      };
    }
  }

  /**
   * Get email service status
   */
  static async getStatus() {
    try {
      const response = await fetch(`${API_BASE_URL}/api/email/status`);
      const result = await response.json();
      return result.data;
    } catch (error) {
      console.error('Error getting email status:', error);
      return { configured: false, error: 'Failed to connect to backend' };
    }
  }

  /**
   * Test connection to SendGrid
   */
  static async testConnection() {
    try {
      const response = await fetch(`${API_BASE_URL}/api/email/test-connection`);
      const result = await response.json();
      return result.data;
    } catch (error) {
      console.error('Error testing email connection:', error);
      return { connected: false, error: 'Failed to connect' };
    }
  }
}

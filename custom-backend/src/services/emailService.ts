import * as sgMail from '@sendgrid/mail';
import type { EmailMessage, EmailResponse } from '../types/email.js';
import { generateEmailTemplate, generateTextFromHtml } from '../utils/emailTemplates.js';

function getEnvVar(name: string): string {
  const value = process.env[name] || process.env[`VITE_${name}`] || '';
  return value.trim();
}

export class EmailService {
  private fromEmail: string;
  private fromName: string;
  private apiKey: string;

  constructor() {
    this.fromEmail = getEnvVar('EMAIL_FROM');
    this.fromName = getEnvVar('EMAIL_FROM_NAME');
    this.apiKey = getEnvVar('SENDGRID_API_KEY');

    if (this.apiKey) {
      const mailService = ((sgMail as unknown as Record<string, unknown>).default || sgMail) as { setApiKey: (key: string) => void };
      mailService.setApiKey(this.apiKey);
    } else if (this.apiKey) {
      console.warn(`[EmailService] Invalid SendGrid API Key format (starts with "${this.apiKey.substring(0, 3)}..."). Email sending disabled.`);
      this.apiKey = ''; // Disable service
    }
  }

  async sendEmail(message: EmailMessage): Promise<EmailResponse> {
    try {
      return await this.sendEmailViaSendGrid(message);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error(`[EmailService] sendEmail error: ${errorMessage}`);
      throw new Error(`Failed to send email: ${errorMessage}`);
    }
  }

  private async sendEmailViaSendGrid(message: EmailMessage): Promise<EmailResponse> {
    if (!this.isConfigured()) {
      throw new Error('Email service not configured. Please set SENDGRID_API_KEY and EMAIL_FROM environment variables.');
    }

    const mailService = ((sgMail as unknown as Record<string, unknown>).default || sgMail) as { setApiKey: (key: string) => void; send: (msg: Record<string, unknown>) => Promise<Array<Record<string, unknown>>> };
    mailService.setApiKey(this.apiKey);

    const msg = {
      to: message.to,
      from: {
        email: this.fromEmail,
        name: this.fromName || 'Maxpine CRM'
      },
      subject: message.subject,
      text: message.text || (message.html ? generateTextFromHtml(message.html) : ''),
      html: message.html,
      attachments: message.attachments?.map(att => ({
        content: Buffer.from(att.content).toString('base64'),
        filename: att.filename,
        type: att.contentType || 'application/octet-stream',
        disposition: 'attachment'
      }))
    };

    // NON-BLOCKING: Send email in background to prevent request timeout.
    mailService.send(msg)
      .then((response: Array<Record<string, unknown>>) => {
        console.log(`[EmailService] Email sent successfully via SendGrid. Status: ${response[0]?.statusCode}`);
      })
      .catch((error: unknown) => {
        const err = error as { response?: { body?: unknown }; message?: string };
        const recipient = Array.isArray(message.to) ? message.to.join(', ') : message.to;
        console.error(`[EmailService] Failed to send email to ${recipient}:`, err.response?.body || err.message || error);
      });

    // Return success immediately (optimistic response)
    return {
      success: true,
      messageId: `queued-${Date.now()}`,
      service: 'sendgrid'
    };
  }

  async sendTemplateEmail(
    to: string | string[],
    subject: string,
    templateData: Record<string, unknown>,
    templateName: string = 'default'
  ): Promise<EmailResponse> {
    const html = generateEmailTemplate(templateName, templateData);
    const text = generateTextFromHtml(html);

    return await this.sendEmail({
      to,
      subject,
      html,
      text
    });
  }

  isConfigured(): boolean {
    return !!this.apiKey && !!this.fromEmail;
  }

  getServiceStatus() {
    return {
      serviceType: 'sendgrid',
      provider: 'SendGrid',
      configured: this.isConfigured(),
      fromEmail: this.fromEmail,
      fromName: this.fromName,
      hasApiKey: !!this.apiKey
    };
  }

  async testConnection(): Promise<boolean> {
    try {
      if (!this.isConfigured()) return false;
      // We don't want to send a real email, but we can verify the API key 
      // by checking its format at minimum.
      return this.apiKey.length > 20 && this.apiKey.startsWith('SG.');
    } catch (error) {
      console.error('SendGrid connection test failed:', error);
      return false;
    }
  }
}

export const emailService = new EmailService();

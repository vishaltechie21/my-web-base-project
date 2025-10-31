import { Request, Response } from 'express';
import { emailService } from '../services/emailService.js';
import type { EmailMessage } from '../types/email.js';

export class EmailController {
  
  /** 
   * Send email notification
   */
  async sendEmail(req: Request, res: Response): Promise<void> {
    try {
      console.log('📤 Received email send request:', req.body);
      
      const { to, subject, text, html, attachments } = req.body;

      if (!to || !subject) {
        console.log('❌ Missing required fields:', { to: !!to, subject: !!subject });
        res.status(400).json({
          success: false,
          error: 'Recipient email and subject are required'
        });
        return;
      }

      console.log('🔧 Checking email service configuration...');
      if (!emailService.isConfigured()) {
        console.log('❌ Email service not configured');
        res.status(500).json({
          success: false,
          error: 'Email service not configured. Please set SMTP_USER and SMTP_PASS environment variables.'
        });
        return;
      }

      const emailMessage: EmailMessage = {
        to,
        subject,
        text,
        html,
        attachments
      };

      console.log('📧 Sending email...');
      const response = await emailService.sendEmail(emailMessage);

      console.log('✅ Email sent successfully:', response);
      res.json({
        success: true,
        data: {
          messageId: response.messageId,
          service: response.service,
          recipient: to
        }
      });

    } catch (error: any) {
      console.error('❌ Error in sendEmail:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to send email'
      });
    }
  }

  /**
   * Send template email
   */
  async sendTemplateEmail(req: Request, res: Response): Promise<void> {
    try {
      console.log('📤 Received template email send request:', req.body);
      
      const { to, subject, templateName, templateData } = req.body;

      if (!to || !subject || !templateName) {
        console.log('❌ Missing required fields:', { to: !!to, subject: !!subject, templateName: !!templateName });
        res.status(400).json({
          success: false,
          error: 'Recipient email, subject, and template name are required'
        });
        return;
      }

      console.log('🔧 Checking email service configuration...');
      if (!emailService.isConfigured()) {
        console.log('❌ Email service not configured');
        res.status(500).json({
          success: false,
          error: 'Email service not configured. Please set SMTP_USER and SMTP_PASS environment variables.'
        });
        return;
      }

      console.log('📧 Sending template email...');
      const response = await emailService.sendTemplateEmail(
        to,
        subject,
        templateData || {},
        templateName
      );

      console.log('✅ Template email sent successfully:', response);
      res.json({
        success: true,
        data: {
          messageId: response.messageId,
          service: response.service,
          recipient: to,
          templateName
        }
      });

    } catch (error: any) {
      console.error('❌ Error in sendTemplateEmail:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to send template email'
      });
    }
  }

  /**
   * Get email service status
   */
  async getStatus(req: Request, res: Response): Promise<void> {
    try {
      const status = emailService.getServiceStatus();
      const connectionTest = await emailService.testConnection();
      
      res.json({
        success: true,
        data: {
          ...status,
          connectionTest,
          message: status.configured 
            ? `Email service is ready with SMTP (${status.smtpHost}:${status.smtpPort})`
            : 'Email service not configured. Set SMTP_USER and SMTP_PASS environment variables.'
        }
      });

    } catch (error: any) {
      console.error('Error in getStatus:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get email service status'
      });
    }
  }

  /**
   * Test email connection
   */
  async testConnection(req: Request, res: Response): Promise<void> {
    try {
      const isConnected = await emailService.testConnection();
      
      res.json({
        success: true,
        data: {
          connected: isConnected,
          message: isConnected 
            ? 'SMTP connection test successful'
            : 'SMTP connection test failed. Check your credentials and network connection.'
        }
      });

    } catch (error: any) {
      console.error('Error in testConnection:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to test SMTP connection'
      });
    }
  }
}

export const emailController = new EmailController();




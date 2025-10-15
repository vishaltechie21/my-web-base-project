import dotenv from "dotenv";
dotenv.config();

import nodemailer, { Transporter } from 'nodemailer';
import type { EmailMessage, EmailResponse, SMTPConfig } from '../types/email.js';
export class EmailService {
  private transporter: Transporter | null = null;
  private fromEmail: string;
  private fromName: string;
  private smtpConfig: SMTPConfig;

  constructor() {
    this.fromEmail = process.env.EMAIL_FROM || 'priya.rushclickmedia@gmail.com';
    this.fromName = process.env.EMAIL_FROM_NAME || 'RushClick CRM';
    
    this.smtpConfig = {
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port: parseInt(process.env.SMTP_PORT || '587'),
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER || 'priya.rushclickmedia@gmail.com',
        pass: process.env.SMTP_PASS || 'oqrpjaxkfxjumpzj'
      }
    };
    
    this.initializeTransporter();
  }

  private async initializeTransporter() {
    console.log('🔧 Email Service Configuration:');
    console.log('📧 SMTP Host:', this.smtpConfig.host);
    console.log('📧 SMTP Port:', this.smtpConfig.port);
    console.log('📧 SMTP User:', this.smtpConfig.auth.user);
    console.log('📧 SMTP Secure:', this.smtpConfig.secure);
    console.log('📧 From Email:', this.fromEmail);
    console.log('📧 From Name:', this.fromName);

    if (!this.smtpConfig.auth.user || !this.smtpConfig.auth.pass) {
      console.warn('⚠️ SMTP credentials not configured. Set SMTP_USER and SMTP_PASS environment variables.');
      return;
    }

    try {
        this.transporter = nodemailer.createTransport(this.smtpConfig);      
      // Verify connection
      await this.transporter.verify();
      console.log('✅ SMTP transporter verified and ready');
    } catch (error) {
      console.error('❌ SMTP verification failed:', error);
      this.transporter = null;
    }
  }

  /**
   * Send email notification
   */
  async sendEmail(message: EmailMessage): Promise<EmailResponse> {
    try {
      if (!this.isConfigured()) {
        throw new Error('Email service not configured. Please set SMTP_USER and SMTP_PASS environment variables.');
      }

      console.log('📤 Sending email to:', message.to);
      console.log('📧 Subject:', message.subject);

      const mailOptions = {
        from: `"${this.fromName}" <${this.fromEmail}>`,
        to: Array.isArray(message.to) ? message.to.join(', ') : message.to,
        subject: message.subject,
        text: message.text,
        html: message.html,
        attachments: message.attachments
      };

      const info = await this.transporter!.sendMail(mailOptions);
      
      console.log('✅ Email sent successfully:', info.messageId);
      
      return {
        success: true,
        messageId: info.messageId,
        service: 'smtp'
      };

    } catch (error: any) {
      console.error('❌ Error sending email:', error);
      throw new Error(`Failed to send email: ${error.message}`);
    }
  }

  /**
   * Send HTML email with template
   */
  async sendTemplateEmail(
    to: string | string[],
    subject: string,
    templateData: Record<string, any>,
    templateName: string = 'default'
  ): Promise<EmailResponse> {
    const html = this.generateEmailTemplate(templateName, templateData);
    const text = this.generateTextFromHtml(html);

    return await this.sendEmail({
      to,
      subject,
      html,
      text
    });
  }

  /**
   * Generate email template HTML
   */
  private generateEmailTemplate(templateName: string, data: Record<string, any>): string {
    const baseUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
    
    switch (templateName) {
      case 'lead_assigned':
        return `
          <!DOCTYPE html>
          <html>
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>New Lead Assigned</title>
          </head>
          <body style="margin: 0; padding: 0; font-family: Arial, sans-serif; background-color: #f8fafc;">
            <div style="max-width: 600px; margin: 0 auto; background-color: white; padding: 20px;">
              <div style="text-align: center; margin-bottom: 30px;">
                <h1 style="color: #2563eb; margin: 0;">RushClick CRM</h1>
              </div>
              
              <h2 style="color: #1f2937; margin-bottom: 20px;">New Lead Assigned</h2>
              
              <p style="color: #374151; line-height: 1.6;">Hello,</p>
              <p style="color: #374151; line-height: 1.6;">You have been assigned a new lead:</p>
              
              <div style="background-color: #f8fafc; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #2563eb;">
                <h3 style="color: #1f2937; margin-top: 0;">${data.title || 'New Lead'}</h3>
                <p style="color: #374151; line-height: 1.6; margin-bottom: 0;">${data.body || 'Please check the lead details in your CRM dashboard.'}</p>
              </div>
              
              <div style="text-align: center; margin: 30px 0;">
                <a href="${baseUrl}/leads" style="background-color: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block; font-weight: 500;">View Leads Dashboard</a>
              </div>
              
              <div style="border-top: 1px solid #e5e7eb; padding-top: 20px; margin-top: 30px;">
                <p style="color: #6b7280; font-size: 14px; margin: 0;">
                  This is an automated notification from RushClick CRM.<br>
                  If you have any questions, please contact your administrator.
                </p>
              </div>
            </div>
          </body>
          </html>
        `;
        
      case 'lead_updated':
        return `
          <!DOCTYPE html>
          <html>
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Lead Updated</title>
          </head>
          <body style="margin: 0; padding: 0; font-family: Arial, sans-serif; background-color: #f8fafc;">
            <div style="max-width: 600px; margin: 0 auto; background-color: white; padding: 20px;">
              <div style="text-align: center; margin-bottom: 30px;">
                <h1 style="color: #2563eb; margin: 0;">RushClick CRM</h1>
              </div>
              
              <h2 style="color: #059669; margin-bottom: 20px;">Lead Updated</h2>
              
              <p style="color: #374151; line-height: 1.6;">Hello,</p>
              <p style="color: #374151; line-height: 1.6;">A lead has been updated:</p>
              
              <div style="background-color: #f0fdf4; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #059669;">
                <h3 style="color: #1f2937; margin-top: 0;">${data.title || 'Lead Update'}</h3>
                <p style="color: #374151; line-height: 1.6; margin-bottom: 0;">${data.body || 'Please check the updated lead details in your CRM dashboard.'}</p>
              </div>
              
              <div style="text-align: center; margin: 30px 0;">
                <a href="${baseUrl}/leads" style="background-color: #059669; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block; font-weight: 500;">View Leads Dashboard</a>
              </div>
              
              <div style="border-top: 1px solid #e5e7eb; padding-top: 20px; margin-top: 30px;">
                <p style="color: #6b7280; font-size: 14px; margin: 0;">
                  This is an automated notification from RushClick CRM.<br>
                  If you have any questions, please contact your administrator.
                </p>
              </div>
            </div>
          </body>
          </html>
        `;
        
      case 'system_alert':
        return `
          <!DOCTYPE html>
          <html>
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>System Alert</title>
          </head>
          <body style="margin: 0; padding: 0; font-family: Arial, sans-serif; background-color: #f8fafc;">
            <div style="max-width: 600px; margin: 0 auto; background-color: white; padding: 20px;">
              <div style="text-align: center; margin-bottom: 30px;">
                <h1 style="color: #2563eb; margin: 0;">RushClick CRM</h1>
              </div>
              
              <h2 style="color: #dc2626; margin-bottom: 20px;">System Alert</h2>
              
              <p style="color: #374151; line-height: 1.6;">Hello,</p>
              
              <div style="background-color: #fef2f2; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #dc2626;">
                <h3 style="color: #1f2937; margin-top: 0;">${data.title || 'System Alert'}</h3>
                <p style="color: #374151; line-height: 1.6; margin-bottom: 0;">${data.body || 'Please take appropriate action if required.'}</p>
              </div>
              
              <div style="text-align: center; margin: 30px 0;">
                <a href="${baseUrl}/dashboard" style="background-color: #dc2626; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block; font-weight: 500;">View Dashboard</a>
              </div>
              
              <div style="border-top: 1px solid #e5e7eb; padding-top: 20px; margin-top: 30px;">
                <p style="color: #6b7280; font-size: 14px; margin: 0;">
                  This is an automated notification from RushClick CRM.<br>
                  If you have any questions, please contact your administrator.
                </p>
              </div>
            </div>
          </body>
          </html>
        `;
        
      default:
        return `
          <!DOCTYPE html>
          <html>
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>${data.title || 'Notification'}</title>
          </head>
          <body style="margin: 0; padding: 0; font-family: Arial, sans-serif; background-color: #f8fafc;">
            <div style="max-width: 600px; margin: 0 auto; background-color: white; padding: 20px;">
              <div style="text-align: center; margin-bottom: 30px;">
                <h1 style="color: #2563eb; margin: 0;">RushClick CRM</h1>
              </div>
              
              <h2 style="color: #1f2937; margin-bottom: 20px;">${data.title || 'Notification'}</h2>
              
              <p style="color: #374151; line-height: 1.6;">Hello,</p>
              
              <div style="background-color: #f8fafc; padding: 20px; border-radius: 8px; margin: 20px 0;">
                <p style="color: #374151; line-height: 1.6; margin: 0;">${data.body || 'Please check your CRM dashboard for more details.'}</p>
              </div>
              
              <div style="text-align: center; margin: 30px 0;">
                <a href="${baseUrl}/dashboard" style="background-color: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block; font-weight: 500;">View Dashboard</a>
              </div>
              
              <div style="border-top: 1px solid #e5e7eb; padding-top: 20px; margin-top: 30px;">
                <p style="color: #6b7280; font-size: 14px; margin: 0;">
                  This is an automated notification from RushClick CRM.<br>
                  If you have any questions, please contact your administrator.
                </p>
              </div>
            </div>
          </body>
          </html>
        `;
    }
  }

  /**
   * Generate plain text from HTML
   */
  private generateTextFromHtml(html: string): string {
    // Simple HTML to text conversion
    return html
      .replace(/<[^>]*>/g, '') // Remove HTML tags
      .replace(/&nbsp;/g, ' ') // Replace &nbsp; with space
      .replace(/&amp;/g, '&') // Replace &amp; with &
      .replace(/&lt;/g, '<') // Replace &lt; with <
      .replace(/&gt;/g, '>') // Replace &gt; with >
      .replace(/&quot;/g, '"') // Replace &quot; with "
      .replace(/\s+/g, ' ') // Replace multiple spaces with single space
      .trim();
  }

  /**
   * Check if email service is properly configured
   */
  isConfigured(): boolean {
    return !!(this.smtpConfig.auth.user && this.smtpConfig.auth.pass && this.transporter);
  }

  /**
   * Get service status
   */
  getServiceStatus() {
    return {
      serviceType: 'smtp',
      configured: this.isConfigured(),
      fromEmail: this.fromEmail,
      fromName: this.fromName,
      smtpHost: this.smtpConfig.host,
      smtpPort: this.smtpConfig.port,
      smtpSecure: this.smtpConfig.secure
    };
  }

  /**
   * Test email connection
   */
  async testConnection(): Promise<boolean> {
    try {
      if (!this.transporter) {
        return false;
      }
      
      await this.transporter.verify();
      return true;
    } catch (error) {
      console.error('SMTP connection test failed:', error);
      return false;
    }
  }
}

export const emailService = new EmailService();


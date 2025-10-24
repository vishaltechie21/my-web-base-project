import dotenv from "dotenv";
dotenv.config();

import nodemailer, { Transporter } from 'nodemailer';
import sgMail from '@sendgrid/mail';
import type { EmailMessage, EmailResponse, SMTPConfig } from '../types/email.js';
export class EmailService {
  private transporter: Transporter | null = null;
  private fromEmail: string;
  private fromName: string;
  private smtpConfig: SMTPConfig;
  private emailProvider: string;

  constructor() {
    this.fromEmail = process.env.EMAIL_FROM || 'priya.rushclickmedia@gmail.com';
    this.fromName = process.env.EMAIL_FROM_NAME || 'RushClick CRM';
    this.emailProvider = process.env.EMAIL_SERVICE_PROVIDER || 'smtp';
    
    this.smtpConfig = {
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port: parseInt(process.env.SMTP_PORT || '587'),
      secure: false, // Gmail SMTP with port 587 uses STARTTLS (not SSL)
      auth: {
        user: process.env.SMTP_USER || 'priya.rushclickmedia@gmail.com',
        pass: process.env.SMTP_PASS || 'pyqgsmswmfgnlumk'
      },
      // Enhanced settings for Render hosting
      connectionTimeout: 30000,  // 30 seconds
      greetingTimeout: 10000,     // 10 seconds
      socketTimeout: 30000,       // 30 seconds
      pool: true,                 // Use connection pooling
      maxConnections: 5,          // Max connections in pool
      maxMessages: 100,           // Max messages per connection
      rateDelta: 20000,           // Rate limiting
      rateLimit: 5,               // Max 5 emails per 20 seconds
    };
    
    // Initialize email service based on provider
    if (this.emailProvider === 'sendgrid') {
      this.initializeSendGrid();
    } else {
      this.initializeTransporter();
    }
  }

  private initializeSendGrid() {
    console.log('🔧 SENDGRID EMAIL SERVICE INITIALIZATION STARTED');
    
    const apiKey = process.env.SENDGRID_API_KEY;
    if (!apiKey || apiKey === 'SG.placeholder-replace-with-real-sendgrid-key') {
      console.error('❌ SendGrid API key not configured');
      console.error('❌ Set SENDGRID_API_KEY environment variable');
      return;
    }
    
    sgMail.setApiKey(apiKey);
    console.log('✅ SendGrid initialized successfully');
    console.log('📧 From Email:', this.fromEmail);
    console.log('📧 From Name:', this.fromName);
  }

  private async initializeTransporter() {
    console.log('🔧 EMAIL SERVICE INITIALIZATION STARTED');
    console.log('🔧 Email Service Configuration:');
    console.log('📧 SMTP Host:', this.smtpConfig.host);
    console.log('📧 SMTP Port:', this.smtpConfig.port);
    console.log('📧 SMTP User:', this.smtpConfig.auth.user);
    console.log('📧 SMTP Pass:', this.smtpConfig.auth.pass ? 'SET' : 'NOT SET');
    console.log('📧 SMTP Secure:', this.smtpConfig.secure);
    console.log('📧 From Email:', this.fromEmail);
    console.log('📧 From Name:', this.fromName);
    console.log('📧 Email Provider:', this.emailProvider);

    if (!this.smtpConfig.auth.user || !this.smtpConfig.auth.pass) {
      console.warn('⚠️ SMTP credentials not configured. Set SMTP_USER and SMTP_PASS environment variables.');
      console.warn('⚠️ SMTP User missing:', !this.smtpConfig.auth.user);
      console.warn('⚠️ SMTP Pass missing:', !this.smtpConfig.auth.pass);
      return;
    }

    try {
      console.log('🔧 Creating nodemailer transporter...');
      this.transporter = nodemailer.createTransport(this.smtpConfig);
      
      if (!this.transporter) {
        throw new Error('Failed to create transporter');
      }
      
      console.log('🔧 Transporter created successfully');
      
      console.log('🔧 Verifying SMTP connection...');
      // Verify connection with timeout
      if (this.transporter) {
        const verifyPromise = this.transporter.verify();
        const timeoutPromise = new Promise((_, reject) => 
          setTimeout(() => reject(new Error('SMTP verification timeout')), 15000)
        );
        
        await Promise.race([verifyPromise, timeoutPromise]);
        console.log('✅ SMTP transporter verified and ready');
      } else {
        throw new Error('Transporter is null');
      }
    } catch (error) {
      console.error('❌ SMTP verification failed:', error);
      console.error('❌ Error details:', error instanceof Error ? error.message : 'Unknown error');
      console.error('❌ This is likely due to Render blocking outbound SMTP connections');
      console.error('❌ Consider using SendGrid or another email service provider');
      
      // Don't set transporter to null - let it try anyway
      // Some hosting providers block verification but allow actual sending
      console.log('⚠️ Keeping transporter for potential sending attempts');
      // Note: transporter is NOT set to null here - it remains available
    }
  }

  /**
   * Send email notification
   */
  async sendEmail(message: EmailMessage): Promise<EmailResponse> {
    try {
      console.log('📧 EMAIL SERVICE: sendEmail called');
      console.log('📧 Provider:', this.emailProvider);
      console.log('📧 Message to:', message.to);
      console.log('📧 Message subject:', message.subject);
      
      if (this.emailProvider === 'sendgrid') {
        return await this.sendEmailViaSendGrid(message);
      } else {
        return await this.sendEmailViaSMTP(message);
      }
    } catch (error: any) {
      console.error('❌ EMAIL SERVICE ERROR:', error);
      console.error('❌ Error message:', error.message);
      console.error('❌ Error code:', error.code);
      console.error('❌ Error response:', error.response);
      console.error('❌ Error stack:', error.stack);
      throw new Error(`Failed to send email: ${error.message}`);
    }
  }

  private async sendEmailViaSendGrid(message: EmailMessage): Promise<EmailResponse> {
    console.log('📧 Sending email via SendGrid...');
    
    const msg = {
      to: Array.isArray(message.to) ? message.to : [message.to],
      from: {
        email: this.fromEmail,
        name: this.fromName
      },
      subject: message.subject,
      text: message.text || '',
      html: message.html || '',
    };

    console.log('📧 SendGrid message:', {
      to: msg.to,
      from: msg.from,
      subject: msg.subject,
      hasText: !!msg.text,
      hasHtml: !!msg.html
    });

    const response = await sgMail.send(msg);
    console.log('✅ EMAIL SENT VIA SENDGRID SUCCESSFULLY!');
    console.log('✅ Response:', response[0].statusCode);
    
    return {
      success: true,
      messageId: response[0].headers['x-message-id'] || 'unknown',
      service: 'sendgrid'
    };
  }

  private async sendEmailViaSMTP(message: EmailMessage): Promise<EmailResponse> {
    console.log('📧 Sending email via SMTP...');
    
    if (!this.isConfigured()) {
      console.error('❌ EMAIL SERVICE: Not configured!');
      console.error('❌ SMTP User:', this.smtpConfig.auth.user);
      console.error('❌ SMTP Pass:', this.smtpConfig.auth.pass ? 'SET' : 'NOT SET');
      console.error('❌ Transporter:', this.transporter ? 'INITIALIZED' : 'NULL');
      throw new Error('Email service not configured. Please set SMTP_USER and SMTP_PASS environment variables.');
    }

    console.log('✅ EMAIL SERVICE: Configuration verified');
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

    console.log('📧 Mail options:', {
      from: mailOptions.from,
      to: mailOptions.to,
      subject: mailOptions.subject,
      hasText: !!mailOptions.text,
      hasHtml: !!mailOptions.html,
      attachmentsCount: mailOptions.attachments?.length || 0
    });

    console.log('📧 Attempting to send email...');
    
    // Add timeout wrapper for sendMail
    const sendPromise = this.transporter!.sendMail(mailOptions);
    const timeoutPromise = new Promise((_, reject) => 
      setTimeout(() => reject(new Error('Email sending timeout')), 30000)
    );
    
    const info = await Promise.race([sendPromise, timeoutPromise]);
    
    console.log('✅ EMAIL SENT VIA SMTP SUCCESSFULLY!');
    console.log('✅ Message ID:', info.messageId);
    console.log('✅ Response:', info.response);
    
    return {
      success: true,
      messageId: info.messageId,
      service: 'smtp'
    };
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
    console.log('📧 EMAIL SERVICE: sendTemplateEmail called');
    console.log('📧 To:', to);
    console.log('📧 Subject:', subject);
    console.log('📧 Template name:', templateName);
    console.log('📧 Template data:', JSON.stringify(templateData, null, 2));
    
    try {
      const html = this.generateEmailTemplate(templateName, templateData);
      const text = this.generateTextFromHtml(html);
      
      console.log('📧 Generated HTML length:', html.length);
      console.log('📧 Generated text length:', text.length);

      const result = await this.sendEmail({
        to,
        subject,
        html,
        text
      });
      
      console.log('📧 EMAIL SERVICE: sendTemplateEmail result:', result);
      return result;
    } catch (error) {
      console.error('📧 EMAIL SERVICE: sendTemplateEmail error:', error);
      throw error;
    }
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
        
      case 'lead_created':
        return `
          <!DOCTYPE html>
          <html>
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>New Lead Received</title>
          </head>
          <body style="margin: 0; padding: 0; font-family: Arial, sans-serif; background-color: #f8fafc;">
            <div style="max-width: 600px; margin: 0 auto; background-color: white; padding: 20px;">
              <div style="text-align: center; margin-bottom: 30px;">
                <h1 style="color: #2563eb; margin: 0;">RushClick CRM</h1>
              </div>
              
              <h2 style="color: #059669; margin-bottom: 20px;">New Lead Received</h2>
              
              <p style="color: #374151; line-height: 1.6;">Hello ${data.user_name || ''},</p>
              <p style="color: #374151; line-height: 1.6;">You have received a new lead:</p>
              
              <div style="background-color: #f0fdf4; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #059669;">
                <h3 style="color: #1f2937; margin-top: 0;">${data.title || 'New Lead'}</h3>
                <p style="color: #374151; line-height: 1.6; margin-bottom: 0;">${data.body || 'Please check the lead details in your CRM dashboard.'}</p>
                ${data.metadata?.lead_name ? `<p style="color: #374151; line-height: 1.6; margin: 10px 0 0 0;"><strong>Lead:</strong> ${data.metadata.lead_name}</p>` : ''}
                ${data.metadata?.lead_source ? `<p style="color: #374151; line-height: 1.6; margin: 5px 0 0 0;"><strong>Source:</strong> ${data.metadata.lead_source}</p>` : ''}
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

      case 'user_created':
        return `
          <!DOCTYPE html>
          <html>
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>New User Created</title>
          </head>
          <body style="margin: 0; padding: 0; font-family: Arial, sans-serif; background-color: #f8fafc;">
            <div style="max-width: 600px; margin: 0 auto; background-color: white; padding: 20px;">
              <div style="text-align: center; margin-bottom: 30px;">
                <h1 style="color: #2563eb; margin: 0;">RushClick CRM</h1>
              </div>
              
              <h2 style="color: #7c3aed; margin-bottom: 20px;">New User Created</h2>
              
              <p style="color: #374151; line-height: 1.6;">Hello ${data.user_name || ''},</p>
              <p style="color: #374151; line-height: 1.6;">A new user has been created in your organization:</p>
              
              <div style="background-color: #faf5ff; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #7c3aed;">
                <h3 style="color: #1f2937; margin-top: 0;">${data.title || 'New User'}</h3>
                <p style="color: #374151; line-height: 1.6; margin-bottom: 0;">${data.body || 'Please review the new user details in your CRM dashboard.'}</p>
                ${data.metadata?.user_role ? `<p style="color: #374151; line-height: 1.6; margin: 10px 0 0 0;"><strong>Role:</strong> ${data.metadata.user_role}</p>` : ''}
                ${data.metadata?.created_by ? `<p style="color: #374151; line-height: 1.6; margin: 5px 0 0 0;"><strong>Created by:</strong> ${data.metadata.created_by}</p>` : ''}
              </div>
              
              <div style="text-align: center; margin: 30px 0;">
                <a href="${baseUrl}/user-management" style="background-color: #7c3aed; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block; font-weight: 500;">View User Management</a>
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

      case 'user_approved':
        return `
          <!DOCTYPE html>
          <html>
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>User Approved</title>
          </head>
          <body style="margin: 0; padding: 0; font-family: Arial, sans-serif; background-color: #f8fafc;">
            <div style="max-width: 600px; margin: 0 auto; background-color: white; padding: 20px;">
              <div style="text-align: center; margin-bottom: 30px;">
                <h1 style="color: #2563eb; margin: 0;">RushClick CRM</h1>
              </div>
              
              <h2 style="color: #059669; margin-bottom: 20px;">User Approved</h2>
              
              <p style="color: #374151; line-height: 1.6;">Hello ${data.user_name || ''},</p>
              <p style="color: #374151; line-height: 1.6;">Great news! A user has been approved:</p>
              
              <div style="background-color: #f0fdf4; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #059669;">
                <h3 style="color: #1f2937; margin-top: 0;">${data.title || 'User Approved'}</h3>
                <p style="color: #374151; line-height: 1.6; margin-bottom: 0;">${data.body || 'The user can now access the CRM system.'}</p>
                ${data.metadata?.approved_by ? `<p style="color: #374151; line-height: 1.6; margin: 10px 0 0 0;"><strong>Approved by:</strong> ${data.metadata.approved_by}</p>` : ''}
                ${data.metadata?.user_role ? `<p style="color: #374151; line-height: 1.6; margin: 5px 0 0 0;"><strong>Role:</strong> ${data.metadata.user_role}</p>` : ''}
              </div>
              
              <div style="text-align: center; margin: 30px 0;">
                <a href="${baseUrl}/user-management" style="background-color: #059669; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block; font-weight: 500;">View User Management</a>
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

      case 'integration_sync':
        return `
          <!DOCTYPE html>
          <html>
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Integration Sync</title>
          </head>
          <body style="margin: 0; padding: 0; font-family: Arial, sans-serif; background-color: #f8fafc;">
            <div style="max-width: 600px; margin: 0 auto; background-color: white; padding: 20px;">
              <div style="text-align: center; margin-bottom: 30px;">
                <h1 style="color: #2563eb; margin: 0;">RushClick CRM</h1>
              </div>
              
              <h2 style="color: #ea580c; margin-bottom: 20px;">Integration Sync</h2>
              
              <p style="color: #374151; line-height: 1.6;">Hello ${data.user_name || ''},</p>
              <p style="color: #374151; line-height: 1.6;">Your ad platform integration has been synchronized:</p>
              
              <div style="background-color: #fff7ed; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #ea580c;">
                <h3 style="color: #1f2937; margin-top: 0;">${data.title || 'Integration Sync Complete'}</h3>
                <p style="color: #374151; line-height: 1.6; margin-bottom: 0;">${data.body || 'Your ad platform data has been synchronized successfully.'}</p>
                ${data.metadata?.platform ? `<p style="color: #374151; line-height: 1.6; margin: 10px 0 0 0;"><strong>Platform:</strong> ${data.metadata.platform}</p>` : ''}
                ${data.metadata?.lead_count ? `<p style="color: #374151; line-height: 1.6; margin: 5px 0 0 0;"><strong>Leads Synced:</strong> ${data.metadata.lead_count}</p>` : ''}
                ${data.metadata?.sync_time ? `<p style="color: #374151; line-height: 1.6; margin: 5px 0 0 0;"><strong>Sync Time:</strong> ${data.metadata.sync_time}</p>` : ''}
              </div>
              
              <div style="text-align: center; margin: 30px 0;">
                <a href="${baseUrl}/integrations" style="background-color: #ea580c; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block; font-weight: 500;">View Integrations</a>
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

      case 'task_reminder':
        return `
          <!DOCTYPE html>
          <html>
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Task Reminder</title>
          </head>
          <body style="margin: 0; padding: 0; font-family: Arial, sans-serif; background-color: #f8fafc;">
            <div style="max-width: 600px; margin: 0 auto; background-color: white; padding: 20px;">
              <div style="text-align: center; margin-bottom: 30px;">
                <h1 style="color: #2563eb; margin: 0;">RushClick CRM</h1>
              </div>
              
              <h2 style="color: #dc2626; margin-bottom: 20px;">Task Reminder</h2>
              
              <p style="color: #374151; line-height: 1.6;">Hello ${data.user_name || ''},</p>
              <p style="color: #374151; line-height: 1.6;">This is a reminder for an important task:</p>
              
              <div style="background-color: #fef2f2; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #dc2626;">
                <h3 style="color: #1f2937; margin-top: 0;">${data.title || 'Task Reminder'}</h3>
                <p style="color: #374151; line-height: 1.6; margin-bottom: 0;">${data.body || 'Please complete this task as soon as possible.'}</p>
                ${data.metadata?.due_date ? `<p style="color: #374151; line-height: 1.6; margin: 10px 0 0 0;"><strong>Due Date:</strong> ${data.metadata.due_date}</p>` : ''}
                ${data.metadata?.priority ? `<p style="color: #374151; line-height: 1.6; margin: 5px 0 0 0;"><strong>Priority:</strong> ${data.metadata.priority}</p>` : ''}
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
              
              <p style="color: #374151; line-height: 1.6;">Hello ${data.user_name || ''},</p>
              
              <div style="background-color: #fef2f2; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #dc2626;">
                <h3 style="color: #1f2937; margin-top: 0;">${data.title || 'System Alert'}</h3>
                <p style="color: #374151; line-height: 1.6; margin-bottom: 0;">${data.body || 'Please take appropriate action if required.'}</p>
                ${data.metadata?.alert_type ? `<p style="color: #374151; line-height: 1.6; margin: 10px 0 0 0;"><strong>Alert Type:</strong> ${data.metadata.alert_type}</p>` : ''}
                ${data.metadata?.severity ? `<p style="color: #374151; line-height: 1.6; margin: 5px 0 0 0;"><strong>Severity:</strong> ${data.metadata.severity}</p>` : ''}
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

      case 'organization_welcome':
        return `
          <!DOCTYPE html>
          <html>
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Welcome to RushClick CRM</title>
          </head>
          <body style="margin: 0; padding: 0; font-family: Arial, sans-serif; background-color: #f8fafc;">
            <div style="max-width: 600px; margin: 0 auto; background-color: white; padding: 20px;">
              <div style="text-align: center; margin-bottom: 30px;">
                <h1 style="color: #2563eb; margin: 0;">RushClick CRM</h1>
              </div>
              
              <h2 style="color: #059669; margin-bottom: 20px;">Welcome to RushClick CRM!</h2>
              
              <p style="color: #374151; line-height: 1.6;">Dear ${data.metadata?.organization_name || 'Organization'},</p>
              <p style="color: #374151; line-height: 1.6;">Welcome to RushClick CRM! We're excited to have you on board.</p>
              
              <div style="background-color: #f0fdf4; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #059669;">
                <h3 style="color: #1f2937; margin-top: 0;">Your Organization Details</h3>
                <p style="color: #374151; line-height: 1.6; margin: 10px 0 0 0;"><strong>Organization Name:</strong> ${data.metadata?.organization_name || 'N/A'}</p>
                <p style="color: #374151; line-height: 1.6; margin: 5px 0 0 0;"><strong>Email:</strong> ${data.metadata?.organization_email || 'N/A'}</p>
                <p style="color: #374151; line-height: 1.6; margin: 5px 0 0 0;"><strong>Role:</strong> Organization Administrator</p>
                <p style="color: #374151; line-height: 1.6; margin: 5px 0 0 0;"><strong>Status:</strong> Active</p>
                ${data.metadata?.created_by ? `<p style="color: #374151; line-height: 1.6; margin: 5px 0 0 0;"><strong>Created by:</strong> ${data.metadata.created_by}</p>` : ''}
              </div>
              
             
              
              <div style="text-align: center; margin: 30px 0;">
                <a href="${baseUrl}/dashboard" style="background-color: #059669; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block; font-weight: 500;">Access Your Dashboard</a>
              </div>
              
              <div style="background-color: #fef3c7; padding: 15px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #f59e0b;">
                <p style="color: #92400e; line-height: 1.6; margin: 0; font-weight: 500;">Important:</p>
                <p style="color: #92400e; line-height: 1.6; margin: 5px 0 0 0;">Please keep your login credentials secure. If you need to reset your password, contact your administrator.</p>
              </div>
              
              <div style="border-top: 1px solid #e5e7eb; padding-top: 20px; margin-top: 30px;">
                <p style="color: #6b7280; font-size: 14px; margin: 0;">
                  This is an automated welcome email from RushClick CRM.<br>
                  If you have any questions or need assistance, please contact our support team.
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
            <title>${data.title || 'RushClick CRM Notification'}</title>
          </head>
          <body style="margin: 0; padding: 0; font-family: Arial, sans-serif; background-color: #f8fafc;">
            <div style="max-width: 600px; margin: 0 auto; background-color: white; padding: 20px;">
              <div style="text-align: center; margin-bottom: 30px;">
                <h1 style="color: #2563eb; margin: 0;">RushClick CRM</h1>
              </div>
              
              <h2 style="color: #1f2937; margin-bottom: 20px;">${data.title || 'Notification'}</h2>
              
              <p style="color: #374151; line-height: 1.6;">Hello ${data.user_name || ''},</p>
              
              <div style="background-color: #f8fafc; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #2563eb;">
                <p style="color: #374151; line-height: 1.6; margin: 0;">${data.body || 'Please check your CRM dashboard for more details.'}</p>
                ${data.metadata && Object.keys(data.metadata).length > 0 ? `
                  <div style="margin-top: 15px; padding-top: 15px; border-top: 1px solid #e5e7eb;">
                    ${Object.entries(data.metadata).map(([key, value]) => 
                      `<p style="color: #374151; line-height: 1.6; margin: 5px 0 0 0;"><strong>${key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}:</strong> ${value}</p>`
                    ).join('')}
                  </div>
                ` : ''}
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
    if (this.emailProvider === 'sendgrid') {
      const apiKey = process.env.SENDGRID_API_KEY;
      const isConfigured = !!(apiKey && apiKey !== 'SG.placeholder-replace-with-real-sendgrid-key');
      
      console.log('🔍 SendGrid configuration check:');
      console.log('🔍 Has API key:', !!apiKey);
      console.log('🔍 API key is valid:', isConfigured);
      console.log('🔍 Overall configured:', isConfigured);
      
      return isConfigured;
    } else {
      // Check if we have credentials and transporter (even if verification failed)
      const hasCredentials = !!(this.smtpConfig.auth.user && this.smtpConfig.auth.pass);
      const hasTransporter = !!this.transporter;
      
      console.log('🔍 SMTP configuration check:');
      console.log('🔍 Has credentials:', hasCredentials);
      console.log('🔍 Has transporter:', hasTransporter);
      console.log('🔍 Overall configured:', hasCredentials && hasTransporter);
      
      return hasCredentials && hasTransporter;
    }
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


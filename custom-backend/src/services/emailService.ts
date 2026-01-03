import dotenv from "dotenv";
dotenv.config();

import nodemailer, { Transporter } from 'nodemailer';
import type { EmailMessage, EmailResponse, SMTPConfig } from '../types/email.js';
import { generateEmailTemplate, generateTextFromHtml } from '../utils/emailTemplates.js';

function getEnvVar(name: string): string {
  return process.env[`VITE_${name}`] || process.env[name] || '';
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, errorMessage: string): Promise<T> {
  const timeoutPromise = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error(errorMessage)), timeoutMs)
  );
  return Promise.race([promise, timeoutPromise]);
}

export class EmailService {
  private transporter: Transporter | null = null;
  private fromEmail: string;
  private fromName: string;
  private smtpConfig: SMTPConfig;

  constructor() {
    this.fromEmail = getEnvVar('EMAIL_FROM');
    this.fromName = getEnvVar('EMAIL_FROM_NAME');

    this.smtpConfig = {
      host: getEnvVar('SMTP_HOST'),
      port: parseInt(getEnvVar('SMTP_PORT') || '587'),
      secure: false,
      auth: {
        user: getEnvVar('SMTP_USER'),
        pass: getEnvVar('SMTP_PASS')
      }
    };
  }

  /*
   * Important: Do NOT verify the SMTP connection during module import or
   * application startup. Calling `transporter.verify()` at startup can
   * block or introduce timeouts in long-running backend processes. The
   * verification has therefore been removed from the constructor.
   *
   * Transporter is created lazily on the first send and reused thereafter
   * (singleton per process). Any runtime SMTP errors will surface from
   * `sendMail()` calls — this keeps startup fast and resilient.
   */

  private getOrCreateTransporter(): Transporter | null {
    if (this.transporter) return this.transporter;
    if (!this.smtpConfig.auth.user || !this.smtpConfig.auth.pass) {
      console.warn('SMTP credentials not configured');
      return null;
    }
    this.transporter = nodemailer.createTransport(this.smtpConfig);
    return this.transporter;
  }

  async sendEmail(message: EmailMessage): Promise<EmailResponse> {
    try {
      return await this.sendEmailViaSMTP(message);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      throw new Error(`Failed to send email: ${errorMessage}`);
    }
  }

  private async sendEmailViaSMTP(message: EmailMessage): Promise<EmailResponse> {
    if (!this.isConfigured()) {
      throw new Error('Email service not configured. Please set SMTP_USER and SMTP_PASS environment variables.');
    }

    const transporter = this.getOrCreateTransporter();
    if (!transporter) {
      throw new Error('Failed to create SMTP transporter');
    }

    const mailOptions = {
      from: `"${this.fromName}" <${this.fromEmail}>`,
      to: Array.isArray(message.to) ? message.to.join(', ') : message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
      attachments: message.attachments
    };

    // sendMail will throw runtime errors if SMTP auth/connection fail.
    // Wrap with timeout to avoid very long-hanging sends.
    const info = await withTimeout(
      transporter.sendMail(mailOptions),
      30000,
      'Email sending timeout'
    );

    return {
      success: true,
      messageId: info.messageId,
      service: 'smtp'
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
    return !!(this.smtpConfig.auth.user && this.smtpConfig.auth.pass);
  }

  getServiceStatus() {
    return {
      serviceType: 'smtp',
      provider: 'SMTP',
      configured: this.isConfigured(),
      fromEmail: this.fromEmail,
      fromName: this.fromName,
      smtpHost: this.smtpConfig.host,
      smtpPort: this.smtpConfig.port,
      smtpSecure: this.smtpConfig.secure
    };
  }

  async testConnection(): Promise<boolean> {
    try {
      const transporter = this.getOrCreateTransporter();
      if (!transporter) return false;
      await transporter.verify();
      return true;
    } catch (error) {
      console.error('SMTP connection test failed:', error);
      return false;
    }
  }
}

export const emailService = new EmailService();
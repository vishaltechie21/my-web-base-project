import dotenv from "dotenv";
dotenv.config(); 

import axios, { AxiosResponse } from 'axios';
import type { WhatsAppMessage, WhatsAppResponse, WhatsAppError } from '../types/whatsapp.js';

export class WhatsAppService {
  private accessToken: string;
  private phoneNumberId: string;
  private businessAccountId: string;
  private baseUrl: string;
  private businessApiUrl: string;
  private defaultCountryCode: string;
  private apiVersion: string;

  constructor() {
    this.accessToken = process.env.WHATSAPP_ACCESS_TOKEN || process.env.VITE_WHATSAPP_ACCESS_TOKEN || '';
    this.phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID || process.env.VITE_WHATSAPP_PHONE_NUMBER_ID || '';
    this.businessAccountId = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || '';
    this.defaultCountryCode = process.env.DEFAULT_COUNTRY_CODE || process.env.VITE_DEFAULT_COUNTRY_CODE || '91';
    this.apiVersion = process.env.WHATSAPP_API_VERSION || 'v22.0';
    
    this.baseUrl = `https://graph.facebook.com/${this.apiVersion}/${this.phoneNumberId}/messages`;
    this.businessApiUrl = `https://graph.facebook.com/${this.apiVersion}`;
    
    console.log('🔧 WhatsApp Service Configuration:');
    console.log('📱 Phone Number ID:', this.phoneNumberId);
    console.log('🏢 Business Account ID:', this.businessAccountId);
    console.log('🔑 Access Token:', this.accessToken ? 'Set' : 'Not Set');
    console.log(`🌍 Default Country Code: +${this.defaultCountryCode}`);
    console.log(`📡 API Version: ${this.apiVersion}`);
    
    if (!this.accessToken || !this.phoneNumberId) {
      console.warn('⚠️ WhatsApp credentials not configured. Set WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID environment variables.');
    }
  }

  /**
   * Send a text message via WhatsApp Business API
   */
  async sendTextMessage(phoneNumber: string, message: string): Promise<WhatsAppResponse> {
    const messageData: WhatsAppMessage = {
      to: phoneNumber,
      type: 'text',
      text: {
        body: message
      }
    };

    return this.sendMessage(messageData);
  }

  /**
   * Generic method to send any WhatsApp message
   */
  private async sendMessage(messageData: WhatsAppMessage): Promise<WhatsAppResponse> {
    try {
      if (!this.accessToken || !this.phoneNumberId) {
        throw new Error('WhatsApp credentials not configured. Please set WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID environment variables.');
      }

      console.log('📤 Sending WhatsApp message to:', messageData.to);
      console.log('💬 Message content:', messageData.text?.body);

      const response: AxiosResponse<WhatsAppResponse> = await axios.post(
        this.baseUrl,
        {
          messaging_product: 'whatsapp',
          ...messageData
        },
        {
          headers: {
            'Authorization': `Bearer ${this.accessToken}`,
            'Content-Type': 'application/json'
          },
          timeout: 30000 // 30 second timeout
        }
      );

      console.log('✅ WhatsApp message sent successfully:', response.data);
      return response.data;

    } catch (error: any) {
      console.error('❌ Error sending WhatsApp message:', error.response?.data || error.message);
      
      if (error.response?.data) {
        const whatsappError: WhatsAppError = error.response.data;
        throw new Error(`WhatsApp API Error: ${whatsappError.error.message} (Code: ${whatsappError.error.code})`);
      }
      
      throw new Error(`Failed to send WhatsApp message: ${error.message}`);
    }
  }

  /**
   * Validate phone number format for WhatsApp
   */
  validatePhoneNumber(phoneNumber: string, countryCode?: string): string {
    // Remove all non-digit characters except +
    let cleaned = phoneNumber.replace(/[^\d+]/g, '');
    
    // If it starts with +, keep it, otherwise add country code
    if (!cleaned.startsWith('+')) {
      // Use provided country code or default
      const code = countryCode || this.defaultCountryCode;
      cleaned = '+' + code + cleaned;
    }
    
    // Remove + for WhatsApp API (it expects just the number)
    return cleaned.replace('+', '');
  }

  /**
   * Check if WhatsApp service is properly configured
   */
  isConfigured(): boolean {
    return !!(this.accessToken && this.phoneNumberId);
  }

  /**
   * Get service mode (always real now)
   */
  getServiceMode(): 'real' {
    return 'real';
  }

  // ==================== BUSINESS MANAGEMENT API METHODS ====================

  /**
   * Get WhatsApp Business Account information
   */
  async getBusinessAccountInfo(): Promise<any> {
    try {
      if (!this.accessToken || !this.businessAccountId) {
        throw new Error('WhatsApp Business credentials not configured. Please set WHATSAPP_ACCESS_TOKEN and WHATSAPP_BUSINESS_ACCOUNT_ID environment variables.');
      }

      console.log('📊 Fetching WhatsApp Business Account info...');

      const response: AxiosResponse = await axios.get(
        `${this.businessApiUrl}/${this.businessAccountId}`,
        {
          headers: {
            'Authorization': `Bearer ${this.accessToken}`,
            'Content-Type': 'application/json'
          },
          timeout: 30000
        }
      );

      console.log('✅ WhatsApp Business Account info retrieved:', response.data);
      return response.data;

    } catch (error: any) {
      console.error('❌ Error fetching WhatsApp Business Account info:', error.response?.data || error.message);
      
      if (error.response?.data) {
        const whatsappError: WhatsAppError = error.response.data;
        throw new Error(`WhatsApp Business API Error: ${whatsappError.error.message} (Code: ${whatsappError.error.code})`);
      }
      
      throw new Error(`Failed to fetch WhatsApp Business Account info: ${error.message}`);
    }
  }

  /**
   * Get message templates for the WhatsApp Business Account
   */
  async getMessageTemplates(): Promise<any> {
    try {
      if (!this.accessToken || !this.businessAccountId) {
        throw new Error('WhatsApp Business credentials not configured. Please set WHATSAPP_ACCESS_TOKEN and WHATSAPP_BUSINESS_ACCOUNT_ID environment variables.');
      }

      console.log('📋 Fetching message templates...');

      const response: AxiosResponse = await axios.get(
        `${this.businessApiUrl}/${this.businessAccountId}/message_templates`,
        {
          headers: {
            'Authorization': `Bearer ${this.accessToken}`,
            'Content-Type': 'application/json'
          },
          timeout: 30000
        }
      );

      console.log('✅ Message templates retrieved:', response.data);
      return response.data;

    } catch (error: any) {
      console.error('❌ Error fetching message templates:', error.response?.data || error.message);
      
      if (error.response?.data) {
        const whatsappError: WhatsAppError = error.response.data;
        throw new Error(`WhatsApp Business API Error: ${whatsappError.error.message} (Code: ${whatsappError.error.code})`);
      }
      
      throw new Error(`Failed to fetch message templates: ${error.message}`);
    }
  }

  /**
   * Get phone numbers associated with the WhatsApp Business Account
   */
  async getPhoneNumbers(): Promise<any> {
    try {
      if (!this.accessToken || !this.businessAccountId) {
        throw new Error('WhatsApp Business credentials not configured. Please set WHATSAPP_ACCESS_TOKEN and WHATSAPP_BUSINESS_ACCOUNT_ID environment variables.');
      }

      console.log('📱 Fetching phone numbers...');

      const response: AxiosResponse = await axios.get(
        `${this.businessApiUrl}/${this.businessAccountId}/phone_numbers`,
        {
          headers: {
            'Authorization': `Bearer ${this.accessToken}`,
            'Content-Type': 'application/json'
          },
          timeout: 30000
        }
      );

      console.log('✅ Phone numbers retrieved:', response.data);
      return response.data;

    } catch (error: any) {
      console.error('❌ Error fetching phone numbers:', error.response?.data || error.message);
      
      if (error.response?.data) {
        const whatsappError: WhatsAppError = error.response.data;
        throw new Error(`WhatsApp Business API Error: ${whatsappError.error.message} (Code: ${whatsappError.error.code})`);
      }
      
      throw new Error(`Failed to fetch phone numbers: ${error.message}`);
    }
  }

  /**
   * Send a template message via WhatsApp Business API
   */
  async sendTemplateMessage(phoneNumber: string, templateName: string, templateParams: string[] = []): Promise<WhatsAppResponse> {
    try {
      if (!this.accessToken || !this.phoneNumberId) {
        throw new Error('WhatsApp credentials not configured. Please set WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID environment variables.');
      }

      const messageData = {
        to: phoneNumber,
        type: 'template',
        template: {
          name: templateName,
          language: {
            code: 'en_US'
          },
          components: templateParams.length > 0 ? [
            {
              type: 'body',
              parameters: templateParams.map(param => ({
                type: 'text',
                text: param
              }))
            }
          ] : []
        }
      };

      console.log('📤 Sending WhatsApp template message to:', phoneNumber);
      console.log('📋 Template:', templateName);
      console.log('🔧 Parameters:', templateParams);

      const response: AxiosResponse<WhatsAppResponse> = await axios.post(
        this.baseUrl,
        {
          messaging_product: 'whatsapp',
          ...messageData
        },
        {
          headers: {
            'Authorization': `Bearer ${this.accessToken}`,
            'Content-Type': 'application/json'
          },
          timeout: 30000
        }
      );

      console.log('✅ WhatsApp template message sent successfully:', response.data);
      return response.data;

    } catch (error: any) {
      console.error('❌ Error sending WhatsApp template message:', error.response?.data || error.message);
      
      if (error.response?.data) {
        const whatsappError: WhatsAppError = error.response.data;
        throw new Error(`WhatsApp API Error: ${whatsappError.error.message} (Code: ${whatsappError.error.code})`);
      }
      
      throw new Error(`Failed to send WhatsApp template message: ${error.message}`);
    }
  }

  /**
   * Check if WhatsApp Business Management API is properly configured
   */
  isBusinessApiConfigured(): boolean {
    return !!(this.accessToken && this.businessAccountId);
  }

  
}

export const whatsappService = new WhatsAppService();

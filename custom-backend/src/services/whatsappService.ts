import axios from 'axios';
import type { WhatsAppMessage, WhatsAppResponse } from '../types/whatsapp.js';

type JsonValue = string | number | boolean | null | JsonObject | JsonValue[];
type JsonObject = { [key: string]: JsonValue };

export class WhatsAppService {
  get accessToken() { return process.env.WHATSAPP_ACCESS_TOKEN || process.env.VITE_WHATSAPP_ACCESS_TOKEN || ''; }
  get phoneNumberId() { return process.env.WHATSAPP_PHONE_NUMBER_ID || process.env.VITE_WHATSAPP_PHONE_NUMBER_ID || ''; }
  get businessAccountId() { return process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || ''; }
  get defaultCountryCode() { return process.env.DEFAULT_COUNTRY_CODE || process.env.VITE_DEFAULT_COUNTRY_CODE || '91'; }
  get apiVersion() { return process.env.WHATSAPP_API_VERSION || 'v22.0'; }

  get baseUrl() { return `https://graph.facebook.com/${this.apiVersion}/${this.phoneNumberId}/messages`; }
  get businessApiUrl() { return `https://graph.facebook.com/${this.apiVersion}`; }

  constructor() {
    console.log('🔧 WhatsApp Service initialized');
    if (!this.accessToken || !this.phoneNumberId) {
      console.warn('⚠️ WhatsApp credentials not fully configured in environment.');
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

      const response = await axios.post<WhatsAppResponse>(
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

    } catch (error: unknown) {
      const err = error as { response?: { data?: { error: { message: string; code: number } } }; message?: string };
      const responseData = err && typeof err === 'object' && 'response' in err ? err.response?.data : undefined;
      const message = err && typeof err === 'object' && 'message' in err && err.message ? err.message : 'Unknown error';
      console.error('Error sending WhatsApp message:', responseData || message);

      if (responseData) {
        throw new Error(`WhatsApp API Error: ${responseData.error.message} (Code: ${responseData.error.code})`);
      }

      throw new Error(`Failed to send WhatsApp message: ${message}`);
    }
  }

  /**
   * Validate phone number format for WhatsApp
   */
  validatePhoneNumber(phoneNumber: string, countryCode?: string): string {
    // Remove all non-digit characters except +
    let cleaned = phoneNumber.replace(/[^\d+]/g, '');
    const code = countryCode || this.defaultCountryCode;

    // If it starts with +, keep it
    if (!cleaned.startsWith('+')) {
      // Check if it already starts with the country code (to avoid double country code like 9191...)
      if (cleaned.startsWith(code)) {
         cleaned = '+' + cleaned;
      } else {
         cleaned = '+' + code + cleaned;
      }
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
  async getBusinessAccountInfo(): Promise<JsonObject> {
    try {
      if (!this.accessToken || !this.businessAccountId) {
        throw new Error('WhatsApp Business credentials not configured. Please set WHATSAPP_ACCESS_TOKEN and WHATSAPP_BUSINESS_ACCOUNT_ID environment variables.');
      }

      console.log('📊 Fetching WhatsApp Business Account info...');

      const response = await axios.get<JsonObject>(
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

    } catch (error: unknown) {
      const err = error as { response?: { data?: { error: { message: string; code: number } } }; message?: string };
      const responseData = err && typeof err === 'object' && 'response' in err ? err.response?.data : undefined;
      const message = err && typeof err === 'object' && 'message' in err && err.message ? err.message : 'Unknown error';
      console.error(' Error fetching WhatsApp Business Account info:', responseData || message);

      if (responseData) {
        throw new Error(`WhatsApp Business API Error: ${responseData.error.message} (Code: ${responseData.error.code})`);
      }

      throw new Error(`Failed to fetch WhatsApp Business Account info: ${message}`);
    }
  }

  /**
   * Get message templates for the WhatsApp Business Account
   */
  async getMessageTemplates(): Promise<JsonObject> {
    try {
      if (!this.accessToken || !this.businessAccountId) {
        throw new Error('WhatsApp Business credentials not configured. Please set WHATSAPP_ACCESS_TOKEN and WHATSAPP_BUSINESS_ACCOUNT_ID environment variables.');
      }

      console.log('📋 Fetching message templates...');

      const response = await axios.get<JsonObject>(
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

    } catch (error: unknown) {
      const err = error as { response?: { data?: { error: { message: string; code: number } } }; message?: string };
      const responseData = err && typeof err === 'object' && 'response' in err ? err.response?.data : undefined;
      const message = err && typeof err === 'object' && 'message' in err && err.message ? err.message : 'Unknown error';
      console.error(' Error fetching message templates:', responseData || message);

      if (responseData) {
        throw new Error(`WhatsApp Business API Error: ${responseData.error.message} (Code: ${responseData.error.code})`);
      }

      throw new Error(`Failed to fetch message templates: ${message}`);
    }
  }

  /**
   * Get phone numbers associated with the WhatsApp Business Account
   */
  async getPhoneNumbers(): Promise<JsonObject> {
    try {
      if (!this.accessToken || !this.businessAccountId) {
        throw new Error('WhatsApp Business credentials not configured. Please set WHATSAPP_ACCESS_TOKEN and WHATSAPP_BUSINESS_ACCOUNT_ID environment variables.');
      }

      console.log('📱 Fetching phone numbers...');

      const response = await axios.get<JsonObject>(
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

    } catch (error: unknown) {
      const err = error as { response?: { data?: { error: { message: string; code: number } } }; message?: string };
      const responseData = err && typeof err === 'object' && 'response' in err ? err.response?.data : undefined;
      const message = err && typeof err === 'object' && 'message' in err && err.message ? err.message : 'Unknown error';
      console.error(' Error fetching phone numbers:', responseData || message);

      if (responseData) {
        throw new Error(`WhatsApp Business API Error: ${responseData.error.message} (Code: ${responseData.error.code})`);
      }

      throw new Error(`Failed to fetch phone numbers: ${message}`);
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

      const response = await axios.post<WhatsAppResponse>(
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

    } catch (error: unknown) {
      const err = error as { response?: { data?: { error: { message: string; code: number } } }; message?: string };
      const responseData = err && typeof err === 'object' && 'response' in err ? err.response?.data : undefined;
      const message = err && typeof err === 'object' && 'message' in err && err.message ? err.message : 'Unknown error';
      console.error(' Error sending WhatsApp template message:', responseData || message);

      if (responseData) {
        throw new Error(`WhatsApp API Error: ${responseData.error.message} (Code: ${responseData.error.code})`);
      }

      throw new Error(`Failed to send WhatsApp template message: ${message}`);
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

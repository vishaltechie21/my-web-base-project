import dotenv from "dotenv";
dotenv.config(); 

import axios, { AxiosResponse } from 'axios';
import type { WhatsAppMessage, WhatsAppResponse, WhatsAppError } from '../types/whatsapp.js';

export class WhatsAppService {
  private accessToken: string;
  private phoneNumberId: string;
  private baseUrl: string;
  private defaultCountryCode: string;

  constructor() {
    this.accessToken = process.env.WHATSAPP_ACCESS_TOKEN || process.env.VITE_WHATSAPP_ACCESS_TOKEN || '';
    this.phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID || process.env.VITE_WHATSAPP_PHONE_NUMBER_ID || '';
    this.defaultCountryCode = process.env.DEFAULT_COUNTRY_CODE || process.env.VITE_DEFAULT_COUNTRY_CODE || '91';
    this.baseUrl = `https://graph.facebook.com/v22.0/${this.phoneNumberId}/messages`;
    
    console.log('🔧 WhatsApp Service Configuration:');
    console.log('📱 Phone Number ID:', this.phoneNumberId);
    console.log('🔑 Access Token:', this.accessToken ? 'Set' : 'Not Set');
    console.log(`🌍 Default Country Code: +${this.defaultCountryCode}`);
    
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

  
}

export const whatsappService = new WhatsAppService();

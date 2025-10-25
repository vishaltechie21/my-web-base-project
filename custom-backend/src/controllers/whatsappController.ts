import { Request, Response } from 'express';
import { whatsappService } from '../services/whatsappService.js';

export class WhatsAppController {

  // send message to the receipient whatsapp number
  
  async sendMessage(req: Request, res: Response): Promise<void> {
    try {
      console.log('📤 Received WhatsApp send request:', req.body);
      
      const { phoneNumber, message } = req.body;

      if (!phoneNumber || !message) {
        console.log('❌ Missing required fields:', { phoneNumber: !!phoneNumber, message: !!message });
        res.status(400).json({
          success: false,
          error: 'Phone number and message are required'
        });
        return;
      }

      console.log('🔧 Checking WhatsApp service configuration...');
      if (!whatsappService.isConfigured()) {
        console.log('❌ WhatsApp service not configured');
        res.status(500).json({
          success: false,
          error: 'WhatsApp service not configured. Please set WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID environment variables.'
        });
        return;
      }

      console.log('📱 Validating phone number:', phoneNumber);
      const validatedPhoneNumber = whatsappService.validatePhoneNumber(phoneNumber, '91');
      console.log('✅ Validated phone number:', validatedPhoneNumber);
      
      // Send as regular text message
      console.log('💬 Sending text message:', message);
      const response = await whatsappService.sendTextMessage(
        validatedPhoneNumber,
        message
      );

      console.log('✅ WhatsApp message sent successfully:', response);
      res.json({
        success: true,
        data: {
          messageId: response.messages[0]?.id,
          recipientId: response.contacts[0]?.wa_id,
          phoneNumber: validatedPhoneNumber,
          countryCode: '91'
        }
      });

    } catch (error: unknown) {
      console.error('❌ Error in sendMessage:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to send WhatsApp message'
      });
    }
  }

  /**
   * Send a template message via WhatsApp Business API
   */
  async sendTemplateMessage(req: Request, res: Response): Promise<void> {
    try {
      console.log('📤 Received WhatsApp template send request:', req.body);
      
      const { phoneNumber, templateName, templateParams = [] } = req.body;

      if (!phoneNumber || !templateName) {
        console.log('❌ Missing required fields:', { phoneNumber: !!phoneNumber, templateName: !!templateName });
        res.status(400).json({
          success: false,
          error: 'Phone number and template name are required'
        });
        return;
      }

      console.log('🔧 Checking WhatsApp service configuration...');
      if (!whatsappService.isConfigured()) {
        console.log('❌ WhatsApp service not configured');
        res.status(500).json({
          success: false,
          error: 'WhatsApp service not configured. Please set WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID environment variables.'
        });
        return;
      }

      console.log('📱 Validating phone number:', phoneNumber);
      const validatedPhoneNumber = whatsappService.validatePhoneNumber(phoneNumber, '91');
      console.log('✅ Validated phone number:', validatedPhoneNumber);
      
      // Send template message
      console.log('📋 Sending template message:', templateName);
      const response = await whatsappService.sendTemplateMessage(
        validatedPhoneNumber,
        templateName,
        templateParams
      );

      console.log('✅ WhatsApp template message sent successfully:', response);
      res.json({
        success: true,
        data: {
          messageId: response.messages[0]?.id,
          recipientId: response.contacts[0]?.wa_id,
          phoneNumber: validatedPhoneNumber,
          templateName: templateName,
          templateParams: templateParams
        }
      });

    } catch (error: unknown) {
      console.error('❌ Error in sendTemplateMessage:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to send WhatsApp template message'
      });
    }
  }

  /**
   * Get WhatsApp Business Account information
   */
  async getBusinessAccountInfo(req: Request, res: Response): Promise<void> {
    try {
      console.log('📊 Fetching WhatsApp Business Account info...');
      
      if (!whatsappService.isBusinessApiConfigured()) {
        res.status(500).json({
          success: false,
          error: 'WhatsApp Business API not configured. Please set WHATSAPP_ACCESS_TOKEN and WHATSAPP_BUSINESS_ACCOUNT_ID environment variables.'
        });
        return;
      }

      const accountInfo = await whatsappService.getBusinessAccountInfo();
      
      res.json({
        success: true,
        data: accountInfo
      });

    } catch (error: unknown) {
      console.error('❌ Error in getBusinessAccountInfo:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch WhatsApp Business Account info'
      });
    }
  }

  /**
   * Get message templates for the WhatsApp Business Account
   */
  async getMessageTemplates(req: Request, res: Response): Promise<void> {
    try {
      console.log('📋 Fetching message templates...');
      
      if (!whatsappService.isBusinessApiConfigured()) {
        res.status(500).json({
          success: false,
          error: 'WhatsApp Business API not configured. Please set WHATSAPP_ACCESS_TOKEN and WHATSAPP_BUSINESS_ACCOUNT_ID environment variables.'
        });
        return;
      }

      const templates = await whatsappService.getMessageTemplates();
      
      res.json({
        success: true,
        data: templates
      });

    } catch (error: unknown) {
      console.error('❌ Error in getMessageTemplates:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch message templates'
      });
    }
  }

  /**
   * Get phone numbers associated with the WhatsApp Business Account
   */
  async getPhoneNumbers(req: Request, res: Response): Promise<void> {
    try {
      console.log('📱 Fetching phone numbers...');
      
      if (!whatsappService.isBusinessApiConfigured()) {
        res.status(500).json({
          success: false,
          error: 'WhatsApp Business API not configured. Please set WHATSAPP_ACCESS_TOKEN and WHATSAPP_BUSINESS_ACCOUNT_ID environment variables.'
        });
        return;
      }

      const phoneNumbers = await whatsappService.getPhoneNumbers();
      
      res.json({
        success: true,
        data: phoneNumbers
      });

    } catch (error: unknown) {
      console.error('❌ Error in getPhoneNumbers:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch phone numbers'
      });
    }
  }

  /**
   * Get WhatsApp service status
   */
  async getStatus(req: Request, res: Response): Promise<void> {
    try {
      const isConfigured = whatsappService.isConfigured();
      const isBusinessApiConfigured = whatsappService.isBusinessApiConfigured();
      const serviceMode = whatsappService.getServiceMode();
      
      res.json({
        success: true,
        data: {
          configured: isConfigured,
          businessApiConfigured: isBusinessApiConfigured,
          serviceMode: serviceMode,
          message: isConfigured 
            ? 'WhatsApp service is ready with real API'
            : 'WhatsApp service not configured. Set WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID environment variables.'
        }
      });

    } catch (error: unknown) {
      console.error('Error in getStatus:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get WhatsApp service status'
      });
    }
  }
}

export const whatsappController = new WhatsAppController();

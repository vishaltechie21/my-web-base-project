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
   * Get WhatsApp service status
   */
  async getStatus(req: Request, res: Response): Promise<void> {
    try {
      const isConfigured = whatsappService.isConfigured();
      const serviceMode = whatsappService.getServiceMode();
      
      res.json({
        success: true,
        data: {
          configured: isConfigured,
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

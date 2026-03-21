import { Request, Response } from 'express';
import { whatsappService } from '../services/whatsappService.js';
import { supabase } from '../config/database.js';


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

      // Save to database and log to timeline
      try {
        // Find lead for timeline logging
        const last10 = validatedPhoneNumber.slice(-10);
        const { data: leads } = await supabase
          .from('leads')
          .select('id, organization_id, assigned_to')
          .or(`phone.ilike.%${last10}%,mobile.ilike.%${last10}%`)
          .limit(1);

        const lead = leads && leads.length > 0 ? leads[0] : null;

        // Fetch existing metadata to append to history
        const { data: existingData } = await supabase
          .from('whatsapp_data')
          .select('metadata')
          .eq('phone_number', validatedPhoneNumber)
          .single();

        const existingMetadata = existingData?.metadata || {};
        const existingMessages = Array.isArray(existingMetadata.messages) ? existingMetadata.messages : [];

        // Append new outgoing message
        const newMessage = {
          id: response.messages[0]?.id || `msg-${Date.now()}`,
          direction: 'outgoing',
          message: message,
          timestamp: new Date().toISOString(),
          status: 'sent',
          type: 'text'
        };
        
        const updatedMessages = [...existingMessages, newMessage];

        const { error: dbError } = await supabase
          .from('whatsapp_data')
          .upsert({
            phone_number: validatedPhoneNumber,
            is_chat_added: true,
            last_message_sent_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            organization_id: lead?.organization_id,
            metadata: {
              ...existingMetadata,
              last_message: message,
              last_message_at: new Date().toISOString(),
              direction: 'outgoing',
              message_id: response.messages[0]?.id,
              messages: updatedMessages // Store history
            }
          }, { onConflict: 'phone_number' });

        if (dbError) {
          console.error('⚠️ Failed to save WhatsApp data to DB:', dbError);
        } else {
          console.log('📝 Saved WhatsApp data (with history) to DB');
        }

        // 2. Log to timeline if lead found
        if (lead) {
          await supabase.from('timeline_events').insert({
            lead_id: lead.id,
            organization_id: lead.organization_id,
            agent_id: lead.assigned_to || lead.organization_id,
            event_type: 'whatsapp',
            event_subtype: 'whatsapp_sent',
            title: 'WhatsApp Message Sent',
            description: message,
            metadata: {
              platform: 'whatsapp',
              phone_number: validatedPhoneNumber,
              message_id: response.messages[0]?.id,
              direction: 'outgoing'
            },
            event_date: new Date().toISOString()
          });
          console.log('📝 Logged WhatsApp sent event to timeline');
        }

      } catch (dbErr) {
        console.error('⚠️ DB Error in sendMessage:', dbErr);
      }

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

      // Save to database and log to timeline
      try {
        // Find lead for timeline logging
        const last10 = validatedPhoneNumber.slice(-10);
        const { data: leads } = await supabase
          .from('leads')
          .select('id, organization_id, assigned_to')
          .or(`phone.ilike.%${last10}%,mobile.ilike.%${last10}%`)
          .limit(1);

        const lead = leads && leads.length > 0 ? leads[0] : null;

        // Fetch existing metadata to append to history
        const { data: existingData } = await supabase
          .from('whatsapp_data')
          .select('metadata')
          .eq('phone_number', validatedPhoneNumber)
          .single();

        const existingMetadata = existingData?.metadata || {};
        const existingMessages = Array.isArray(existingMetadata.messages) ? existingMetadata.messages : [];

        // Append new outgoing template message
        const newMessage = {
          id: response.messages[0]?.id || `tpl-${Date.now()}`,
          direction: 'outgoing',
          message: `Template: ${templateName}`,
          timestamp: new Date().toISOString(),
          status: 'sent',
          type: 'template',
          metadata: { template_name: templateName, template_params: templateParams }
        };
        
        const updatedMessages = [...existingMessages, newMessage];

        const { error: dbError } = await supabase
          .from('whatsapp_data')
          .upsert({
            phone_number: validatedPhoneNumber,
            approved_template_name: templateName,
            template_status: 'APPROVED', // Assuming if it sent, it's approved
            is_chat_added: true,
            last_message_sent_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            organization_id: lead?.organization_id,
            metadata: {
              ...existingMetadata,
              last_template: templateName,
              last_message_at: new Date().toISOString(),
              direction: 'outgoing',
              message_id: response.messages[0]?.id,
              template_params: templateParams,
              messages: updatedMessages // Store history
            }
          }, { onConflict: 'phone_number' });

        if (dbError) {
          console.error('⚠️ Failed to save WhatsApp template data to DB:', dbError);
        } else {
          console.log('📝 Saved WhatsApp template data (with history) to DB');
        }

        // 2. Log to timeline if lead found
        if (lead) {
          await supabase.from('timeline_events').insert({
            lead_id: lead.id,
            organization_id: lead.organization_id,
            agent_id: lead.assigned_to || lead.organization_id,
            event_type: 'whatsapp',
            event_subtype: 'whatsapp_sent',
            title: 'WhatsApp Template Sent',
            description: `Sent template: ${templateName}`,
            metadata: {
              platform: 'whatsapp',
              phone_number: validatedPhoneNumber,
              template_name: templateName,
              template_params: templateParams,
              message_id: response.messages[0]?.id,
              direction: 'outgoing'
            },
            event_date: new Date().toISOString()
          });
          console.log('📝 Logged WhatsApp template sent event to timeline');
        }

      } catch (dbErr) {
        console.error('⚠️ DB Error in sendTemplateMessage:', dbErr);
      }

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

  /**
   * Get all WhatsApp data (numbers, chat status, templates)
   */
  async getAllData(req: Request, res: Response): Promise<void> {
    try {
      console.log('📋 Fetching all WhatsApp data from database...');

      const { data, error } = await supabase
        .from('whatsapp_data')
        .select('*')
        .order('updated_at', { ascending: false });

      if (error) {
        throw error;
      }

      res.json({
        success: true,
        data: data
      });

    } catch (error: unknown) {
      console.error('❌ Error in getAllData:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch WhatsApp data'
      });
    }
  }
}


export const whatsappController = new WhatsAppController();

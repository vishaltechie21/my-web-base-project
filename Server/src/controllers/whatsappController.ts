import { Request, Response } from 'express';
import OpenAI from 'openai';
import { whatsappService } from '../services/whatsappService.js';
import { supabase } from '../config/database.js';
import { CustomRequest } from '../middleware/auth.js';

const openAiApiKey = process.env.OPEN_AI_API_KEY || process.env.OPENAI_API_KEY || '';
const openai = openAiApiKey ? new OpenAI({ apiKey: openAiApiKey }) : null;

const VISHRAY_AI_CONTEXT = `
Vishray Group official context:
- Website: https://www.vishraygroup.in/
- Vishray Group is a real estate company with 20+ years of experience.
- Focus: premium residential plots, commercial properties, farmhouses, and modern living/investment options near Noida International Airport / Jewar Airport.
- Key project references: Vishray, Anugrah Homes, Brij Vrinda, The Club Farm, Skyline Aero Homes.
- Positioning: plots near Jewar Airport / Noida International Airport, Yamuna Expressway connectivity, customer-first service, site visits, brochures, pricing/payment-plan assistance.
- Avoid inventing exact prices, approvals, discounts, or legal claims unless the user has supplied them in the conversation.
`;

export class WhatsAppController {

  // send message to the receipient whatsapp number

  async sendMessage(req: Request, res: Response): Promise<void> {
    try {

      const { phoneNumber, message, contactName } = req.body;

      if (!phoneNumber || !message) {
        res.status(400).json({
          success: false,
          error: 'Phone number and message are required'
        });
        return;
      }

      if (!whatsappService.isConfigured()) {
        res.status(503).json({
          success: false,
          errorCode: 'NOT_CONFIGURED',
          error: 'WhatsApp service not configured. Please set WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID environment variables.'
        });
        return;
      }

      const validatedPhoneNumber = whatsappService.validatePhoneNumber(phoneNumber, '91');
      const authReq = req as CustomRequest;

      // Send as regular text message
      const response = await whatsappService.sendTextMessage(
        validatedPhoneNumber,
        message
      );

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
        const resolvedOrgId = authReq.organizationId || (req.headers['x-organization-id'] as string | undefined) || lead?.organization_id;

        // Fetch existing metadata to append to history
        const { data: existingData } = await supabase
          .from('whatsapp_data')
          .select('metadata')
          .eq('phone_number', validatedPhoneNumber)
          .maybeSingle();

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
            organization_id: resolvedOrgId,
            metadata: {
              ...existingMetadata,
              ...(typeof contactName === 'string' && contactName.trim()
                ? { contact_name: contactName.trim() }
                : {}),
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

      const { phoneNumber, templateName, templateParams = [], contactName } = req.body;

      if (!phoneNumber || !templateName) {
        res.status(400).json({
          success: false,
          error: 'Phone number and template name are required'
        });
        return;
      }

      if (!whatsappService.isConfigured()) {
        res.status(503).json({
          success: false,
          errorCode: 'NOT_CONFIGURED',
          error: 'WhatsApp service not configured. Please set WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID environment variables.'
        });
        return;
      }

      const validatedPhoneNumber = whatsappService.validatePhoneNumber(phoneNumber, '91');
      const authReq = req as CustomRequest;

      // Send template message
      const response = await whatsappService.sendTemplateMessage(
        validatedPhoneNumber,
        templateName,
        templateParams
      );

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
        const resolvedOrgId = authReq.organizationId || (req.headers['x-organization-id'] as string | undefined) || lead?.organization_id;

        // Fetch existing metadata to append to history
        const { data: existingData } = await supabase
          .from('whatsapp_data')
          .select('metadata')
          .eq('phone_number', validatedPhoneNumber)
          .maybeSingle();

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
            organization_id: resolvedOrgId,
            metadata: {
              ...existingMetadata,
              ...(typeof contactName === 'string' && contactName.trim()
                ? { contact_name: contactName.trim() }
                : {}),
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

  async generateAiAssistantReply(req: Request, res: Response): Promise<void> {
    try {
      const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
      const history = Array.isArray(req.body?.history) ? req.body.history : [];

      if (!message) {
        res.status(400).json({
          success: false,
          error: 'Message is required'
        });
        return;
      }

      if (!openai) {
        res.status(500).json({
          success: false,
          error: 'OpenAI API key not configured. Set OPEN_AI_API_KEY or OPENAI_API_KEY in the backend environment.'
        });
        return;
      }

      const recentHistory = history
        .filter((item: { sender?: string; message?: string }) => (
          (item.sender === 'customer' || item.sender === 'bot') &&
          typeof item.message === 'string' &&
          item.message.trim().length > 0
        ))
        .slice(-8)
        .map((item: { sender: string; message: string }) => ({
          role: item.sender === 'customer' ? 'user' as const : 'assistant' as const,
          content: item.message.slice(0, 1200)
        }));

      const completion = await openai.chat.completions.create({
        model: process.env.WHATSAPP_AI_MODEL || 'gpt-4o-mini',
        temperature: 0.45,
        max_tokens: 260,
        messages: [
          {
            role: 'system',
            content: `${VISHRAY_AI_CONTEXT}
You are Vishray CRM Bot on WhatsApp. Reply warmly in concise Hinglish or English matching the customer's language. Help with project details, investment/location questions, brochures, price-list requests, and site-visit booking. Ask for name, phone number, preferred project, and preferred visit date only when relevant. Keep responses WhatsApp-friendly and under 120 words.`
          },
          ...recentHistory,
          { role: 'user', content: message }
        ]
      });

      const reply = completion.choices[0]?.message?.content?.trim();

      res.json({
        success: true,
        data: {
          reply: reply || 'Namaste! Vishray Group mein aapka swagat hai. Aap plots, farmhouses, pricing, projects ya site visit ke baare mein pooch sakte hain.'
        }
      });
    } catch (error: unknown) {
      console.error('Error generating WhatsApp AI assistant reply:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to generate AI assistant reply'
      });
    }
  }

  /**
   * Get WhatsApp Business Account information
   */
  async getBusinessAccountInfo(req: Request, res: Response): Promise<void> {
    try {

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

  // Workflows
  async getWorkflows(req: CustomRequest, res: Response): Promise<void> {
    try {
      const orgId = req.organizationId;
      if (!orgId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const { data, error } = await supabase
        .from('whatsapp_workflows')
        .select('*')
        .eq('organization_id', orgId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      res.json({ success: true, data });
    } catch (error: unknown) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch workflows'
      });
    }
  }

  async getWorkflowById(req: CustomRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { data, error } = await supabase
        .from('whatsapp_workflows')
        .select('*')
        .eq('id', id)
        .single();

      if (error) throw error;
      res.json({ success: true, data });
    } catch (error: unknown) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch workflow'
      });
    }
  }

  async createWorkflow(req: CustomRequest, res: Response): Promise<void> {
    try {
      const orgId = req.organizationId;
      if (!orgId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const workflow = req.body;
      const { data, error } = await supabase
        .from('whatsapp_workflows')
        .insert({ ...workflow, organization_id: orgId })
        .select()
        .single();

      if (error) throw error;
      res.json({ success: true, data });
    } catch (error: unknown) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to create workflow'
      });
    }
  }

  async updateWorkflow(req: CustomRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const updates = req.body;
      const { data, error } = await supabase
        .from('whatsapp_workflows')
        .update(updates)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      res.json({ success: true, data });
    } catch (error: unknown) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to update workflow'
      });
    }
  }

  async deleteWorkflow(req: CustomRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { error } = await supabase
        .from('whatsapp_workflows')
        .delete()
        .eq('id', id);

      if (error) throw error;
      res.json({ success: true });
    } catch (error: unknown) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to delete workflow'
      });
    }
  }

  // Steps
  async getWorkflowSteps(req: CustomRequest, res: Response): Promise<void> {
    try {
      const { workflowId } = req.params;
      const { data, error } = await supabase
        .from('whatsapp_workflow_steps')
        .select('*')
        .eq('workflow_id', workflowId)
        .order('step_order', { ascending: true });

      if (error) throw error;
      res.json({ success: true, data });
    } catch (error: unknown) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch workflow steps'
      });
    }
  }

  async saveWorkflowSteps(req: CustomRequest, res: Response): Promise<void> {
    try {
      const { workflowId } = req.params;
      const steps = req.body.steps || [];

      // Delete existing steps
      const { error: deleteError } = await supabase
        .from('whatsapp_workflow_steps')
        .delete()
        .eq('workflow_id', workflowId);

      if (deleteError) throw deleteError;

      if (steps.length === 0) {
        res.json({ success: true, data: [] });
        return;
      }

      const stepsToInsert = steps.map((s: any, index: number) => ({
        ...s,
        workflow_id: workflowId,
        step_order: index
      }));

      const { data, error } = await supabase
        .from('whatsapp_workflow_steps')
        .insert(stepsToInsert)
        .select();

      if (error) throw error;
      res.json({ success: true, data });
    } catch (error: unknown) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to save workflow steps'
      });
    }
  }

  /**
   * GET /api/whatsapp/conversations
   * Authenticated, org-scoped list of conversations enriched with CRM leads
   * and (best-effort) Hospital patients / suppliers so every module shares one inbox.
   */
  async getConversations(req: CustomRequest, res: Response): Promise<void> {
    try {
      const orgId = req.organizationId;
      let waQuery = supabase
        .from('whatsapp_data')
        .select('phone_number, updated_at, last_message_sent_at, metadata, organization_id')
        .order('updated_at', { ascending: false })
        .limit(200);

      if (orgId && req.userRole !== 'administrator') {
        waQuery = waQuery.eq('organization_id', orgId);
      }

      const { data: items, error } = await waQuery;
      if (error) throw error;

      const rows = items ?? [];
      if (rows.length === 0) {
        res.json({ success: true, data: [] });
        return;
      }

      const phoneByLast10 = new Map<string, string>();
      for (const row of rows) {
        const digits = String(row.phone_number ?? '').replace(/\D/g, '');
        if (digits.length >= 10) phoneByLast10.set(digits.slice(-10), row.phone_number);
      }
      const last10List = Array.from(phoneByLast10.keys());

      const matchMap = new Map<string, { lead_id?: string; name: string; source: 'crm' | 'hospital' | 'other' }>();

      if (last10List.length > 0) {
        try {
          let leadQuery = supabase
            .from('leads')
            .select('id, full_name, phone, mobile')
            .or(last10List.slice(0, 60).map((d) => `phone.ilike.%${d}%,mobile.ilike.%${d}%`).join(','));
          if (orgId && req.userRole !== 'administrator') {
            leadQuery = leadQuery.eq('organization_id', orgId);
          }
          const { data: leads } = await leadQuery;
          for (const lead of leads ?? []) {
            for (const raw of [lead.phone, lead.mobile]) {
              const digits = String(raw ?? '').replace(/\D/g, '');
              if (digits.length >= 10) {
                const key = digits.slice(-10);
                if (phoneByLast10.has(key) && lead.full_name) {
                  matchMap.set(key, { lead_id: lead.id, name: lead.full_name, source: 'crm' });
                }
              }
            }
          }
        } catch {
          // Non-fatal: CRM leads enrichment optional
        }

        try {
          let patientQuery = supabase
            .from('hms_patients')
            .select('id, full_name, mobile, whatsapp_number')
            .or(last10List.slice(0, 60).map((d) => `mobile.ilike.%${d}%,whatsapp_number.ilike.%${d}%`).join(','));
          if (orgId && req.userRole !== 'administrator') {
            patientQuery = patientQuery.eq('organization_id', orgId);
          }
          const { data: patients } = await patientQuery;
          for (const patient of patients ?? []) {
            for (const raw of [patient.whatsapp_number, patient.mobile]) {
              const digits = String(raw ?? '').replace(/\D/g, '');
              if (digits.length >= 10) {
                const key = digits.slice(-10);
                if (phoneByLast10.has(key) && !matchMap.has(key) && patient.full_name) {
                  matchMap.set(key, { name: patient.full_name, source: 'hospital' });
                }
              }
            }
          }
        } catch {
          // Non-fatal: Hospital module may not be migrated in every deployment
        }
      }

      const data = rows.map((row) => {
        const meta = (row.metadata && typeof row.metadata === 'object' ? row.metadata : {}) as Record<string, unknown>;
        const digits = String(row.phone_number ?? '').replace(/\D/g, '');
        const key = digits.length >= 10 ? digits.slice(-10) : '';
        const match = key ? matchMap.get(key) : undefined;
        const metaName = typeof meta['contact_name'] === 'string' && meta['contact_name'].trim() ? meta['contact_name'].trim() : undefined;
        const lastMsg = typeof meta['last_message'] === 'string' && meta['last_message']
          ? meta['last_message']
          : typeof meta['last_template'] === 'string' && meta['last_template']
            ? `Template: ${meta['last_template']}`
            : 'View chat history';

        return {
          lead_id: match?.lead_id || `contact-${row.phone_number}`,
          name: match?.name || metaName || `Unknown (${row.phone_number})`,
          phoneNumber: row.phone_number,
          lastMessage: lastMsg,
          lastMessageTime: (typeof meta['last_message_at'] === 'string' && meta['last_message_at']) || row.updated_at || row.last_message_sent_at || new Date().toISOString(),
          unreadCount: 0,
          source: match?.source || 'other',
        };
      });

      res.json({ success: true, data });
    } catch (error: unknown) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch conversations'
      });
    }
  }

  /**
   * GET /api/whatsapp/messages?phone=...
   * Authenticated, org-scoped message history for a single phone number.
   */
  async getMessages(req: CustomRequest, res: Response): Promise<void> {
    try {
      const rawPhone = typeof req.query['phone'] === 'string' ? req.query['phone'].trim() : '';
      const digits = rawPhone.replace(/\D/g, '');
      if (digits.length < 7) {
        res.status(400).json({ success: false, error: 'Valid phone number is required' });
        return;
      }

      const last10 = digits.slice(-10);
      const orgId = req.organizationId;

      let query = supabase
        .from('whatsapp_data')
        .select('phone_number, metadata, organization_id')
        .ilike('phone_number', `%${last10}%`)
        .limit(1);

      if (orgId && req.userRole !== 'administrator') {
        query = query.eq('organization_id', orgId);
      }

      const { data: row, error } = await query.maybeSingle();
      if (error) throw error;

      const meta = (row?.metadata && typeof row.metadata === 'object' ? row.metadata : {}) as Record<string, unknown>;
      const messages = Array.isArray(meta['messages']) ? meta['messages'] : [];

      res.json({ success: true, data: messages });
    } catch (error: unknown) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch messages'
      });
    }
  }
}

export const whatsappController = new WhatsAppController();

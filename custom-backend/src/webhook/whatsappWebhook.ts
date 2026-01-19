import { Request, Response } from 'express';
import { supabase } from '../config/database.js';

export class WhatsAppWebhook {
    /**
     * Webhook verification (GET /webhook/whatsapp)
     */
    static async verifyWebhook(req: Request, res: Response): Promise<void> {
        const VERIFY_TOKEN = process.env.FACEBOOK_VERIFY_TOKEN || 'test_webhook_token_123';

        const mode = req.query['hub.mode'];
        const token = req.query['hub.verify_token'];
        const challenge = req.query['hub.challenge'];

        console.log('WhatsApp webhook verification request:', { mode, token, challenge });

        if (mode === 'subscribe' && token === VERIFY_TOKEN) {
            console.log('✅ WhatsApp webhook verified successfully!');
            res.status(200).send(challenge);
        } else {
            console.log('❌ WhatsApp webhook verification failed');
            res.sendStatus(403);
        }
    }

    /**
     * Handle WhatsApp Webhook events
     */
    static async handleWebhook(req: Request, res: Response): Promise<void> {
        try {
            console.log('🔥 RAW WEBHOOK HIT (Before Body Parse check):', req.method, req.originalUrl);
            const body = req.body;

            console.log('=== WHATSAPP WEBHOOK RECEIVED ===');
            console.log('Timestamp:', new Date().toISOString());
            console.log('Body:', JSON.stringify(body, null, 2));

            // Immediate validation of expected structure
            if (!body || typeof body !== 'object') {
                console.log('⚠️ Warning: Received empty or invalid body');
                res.status(200).send('EVENT_RECEIVED');
                return;
            }

            if (body.object === 'whatsapp_business_account') {
                for (const entry of body.entry) {
                    console.log(`📝 Processing WABA entry: ${entry.id}`);
                    for (const change of entry.changes) {
                        console.log(`🔄 Processing change field: ${change.field}`);
                        if (change.field === 'messages') {
                            const value = change.value;

                            if (value.messages && value.messages.length > 0) {
                                // Extract contact information if available
                                const contacts = value.contacts || [];
                                
                                for (const message of value.messages) {
                                    // Find corresponding contact profile if available
                                    const contact = contacts.find((c: any) => c.wa_id === message.from);
                                    const senderName = contact?.profile?.name;
                                    
                                    await WhatsAppWebhook.processIncomingMessage(message, value, senderName);
                                }
                            } else if (value.statuses) {
                                // Handle message status updates (sent, delivered, read)
                                console.log('📊 Received WhatsApp message status update');
                            }
                        }
                    }
                }
            }

            res.status(200).send('EVENT_RECEIVED');
        } catch (error) {
            console.error('💥 WhatsApp Webhook error:', error);
            res.status(500).json({
                error: 'Internal server error',
                message: error instanceof Error ? error.message : 'Unknown error'
            });
        }
    }

    /**
     * Process individual incoming message
     */
    private static async processIncomingMessage(message: any, value: any, senderName?: string): Promise<void> {
        const from = message.from; // Sender phone number
        
        // Extract message content based on type
        let text: string | undefined;
        
        if (message.type === 'text') {
            text = message.text?.body;
        } else if (message.type === 'interactive') {
            const interactive = message.interactive;
            if (interactive.type === 'button_reply') {
                text = `[Button Click] ${interactive.button_reply.title} (${interactive.button_reply.id})`;
            } else if (interactive.type === 'list_reply') {
                text = `[List Selection] ${interactive.list_reply.title} (${interactive.list_reply.id})`;
            } else {
                text = `[Interactive Message] ${interactive.type}`;
            }
        } else if (message.type === 'button') {
            text = `[Button] ${message.button.text}`;
        } else if (message.type === 'image') {
            text = `[Image] ${message.image.caption || ''}`;
        } else {
            text = `[${message.type} message]`;
        }

        console.log(`📩 Processing WhatsApp message from ${from} (${senderName || 'Unknown'}): ${text || '[Empty]'}`);
        
        if (text === 'this is a text message') {
             console.log('⚠️ WARNING: Received standard test message from Meta Developer Console. This is NOT a real user message.');
        }

        // Normalize phone number for searching (Meta numbers in webhooks usually don't have +)
        // We'll search with both the raw number and a partially matched version
        const normalizedPhone = from;

        console.log(`🔍 Searching for lead with phone matching: ${normalizedPhone}`);

        // Try to find the lead in the system
        const { data: leads, error: findError } = await supabase
            .from('leads')
            .select('id, organization_id, assigned_to, full_name')
            .or(`phone.ilike.%${normalizedPhone}%,mobile.ilike.%${normalizedPhone}%`)
            .limit(1);

        if (findError) {
            console.error('❌ Error searching for lead:', findError);
        }

        const lead = leads && leads.length > 0 ? leads[0] : null;

        if (lead) {
            console.log(`✅ Found lead for message: ${lead.full_name} (${lead.id})`);

            // Log as timeline event
            const { error: timelineError } = await supabase
                .from('timeline_events')
                .insert({
                    lead_id: lead.id,
                    organization_id: lead.organization_id,
                    agent_id: lead.assigned_to || lead.organization_id, // Fallback to org id if no agent
                    event_type: 'email',
                    event_subtype: 'email_received',
                    title: 'WhatsApp Message Received',
                    description: text || `Received a ${message.type} message on WhatsApp`,
                    metadata: {
                        platform: 'whatsapp',
                        phone_number: from,
                        message_id: message.id,
                        timestamp: message.timestamp,
                        type: message.type,
                        raw_message: message
                    },
                    event_date: new Date().toISOString(),
                    priority: 'normal',
                    is_private: false
                });

            if (timelineError) {
                console.error('❌ Error logging to timeline:', timelineError);
            } else {
                console.log('📝 Successfully logged WhatsApp message to timeline');

                // Update lead's updated_at timestamp
                await supabase
                    .from('leads')
                    .update({ updated_at: new Date().toISOString() })
                    .eq('id', lead.id);
            }
        } else {
            console.log(`⚠️ No lead found for number ${from}.`);

            // Optional: Logic to create a new lead automatically from WhatsApp 
            // could be added here if the business wants to capture unknown senders.
            // For now, we'll just log it.
        }
    }
}


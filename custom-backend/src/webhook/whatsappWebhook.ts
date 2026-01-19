import { Request, Response } from 'express';
import { supabase } from '../config/database.js';
import { Server } from 'socket.io';

export class WhatsAppWebhook {
    private static io: Server | null = null;

    /**
     * Set Socket.IO instance
     */
    static setSocketIO(io: Server) {
        this.io = io;
    }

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
            const body = req.body;

            console.log('=== WHATSAPP WEBHOOK RECEIVED ===');
            console.log('Timestamp:', new Date().toISOString());
            console.log('Body:', JSON.stringify(body, null, 2));

            if (body.object === 'whatsapp_business_account') {
                for (const entry of body.entry) {
                    console.log(`📝 Processing WABA entry: ${entry.id}`);
                    for (const change of entry.changes) {
                        console.log(`🔄 Processing change field: ${change.field}`);
                        if (change.field === 'messages') {
                            const value = change.value;

                            if (value.messages && value.messages.length > 0) {
                                for (const message of value.messages) {
                                    await WhatsAppWebhook.processIncomingMessage(message, value);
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
    private static async processIncomingMessage(message: any, value: any): Promise<void> {
        const from = message.from; // Sender phone number
        const text = message.text?.body;

        console.log(`📩 Processing WhatsApp message from ${from}: ${text || '[Non-text message]'}`);

        // Normalize phone number for searching (Meta numbers in webhooks usually don't have +)
        // We'll search with the last 10 digits to ensure matching across formats (with/without country code)
        const normalizedPhone = from.length > 10 ? from.slice(-10) : from;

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

        // Save/Update conversation in whatsapp_data
        let whatsappDataId: string | null = null;
        try {
            const { data: waData, error: waError } = await supabase
                .from('whatsapp_data')
                .upsert({
                    phone_number: from, // Raw number from webhook (usually includes country code without +)
                    is_chat_added: true,
                    updated_at: new Date().toISOString(),
                    organization_id: lead?.organization_id,
                    metadata: {
                        last_message: text || `[${message.type}]`,
                        last_message_at: new Date().toISOString(),
                        direction: 'incoming',
                        message_id: message.id,
                        sender_name: message.from // or profile name if available
                    }
                }, { onConflict: 'phone_number' })
                .select()
                .single();
            
             if (waError) throw waError;
             whatsappDataId = waData?.id;
             console.log('📝 Updated whatsapp_data for incoming message');
             
             // Save to whatsapp_messages table
             if (whatsappDataId) {
                 await supabase.from('whatsapp_messages').insert({
                     whatsapp_data_id: whatsappDataId,
                     organization_id: lead?.organization_id,
                     lead_id: lead?.id,
                     phone_number: from,
                     message: text || `[${message.type}]`,
                     direction: 'incoming',
                     status: 'delivered',
                     message_type: message.type,
                     metadata: {
                         message_id: message.id,
                         timestamp: message.timestamp,
                         raw_message: message
                     }
                 });
                 console.log('📝 Saved full message to whatsapp_messages');
             }

        } catch (dbError) {
             console.error('⚠️ Failed to update whatsapp_data or whatsapp_messages:', dbError);
        }

        if (lead) {
            console.log(`✅ Found lead for message: ${lead.full_name} (${lead.id})`);

            // Log as timeline event
            const { error: timelineError } = await supabase
                .from('timeline_events')
                .insert({
                    lead_id: lead.id,
                    organization_id: lead.organization_id,
                    agent_id: lead.assigned_to || lead.organization_id, // Fallback to org id if no agent
                    event_type: 'whatsapp',
                    event_subtype: 'whatsapp_received',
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

                // Emit socket event for real-time updates
                if (WhatsAppWebhook.io) {
                    console.log('📡 Emitting whatsapp-message-received event');
                    WhatsAppWebhook.io.emit('whatsapp-message-received', {
                        lead_id: lead.id,
                        full_name: lead.full_name,
                        phone_number: from,
                        message: text || `[${message.type}]`,
                        timestamp: new Date().toISOString(),
                        organization_id: lead.organization_id
                    });
                }
            }
        } else {
            console.log(`⚠️ No lead found for number ${from}.`);

            // Optional: Logic to create a new lead automatically from WhatsApp 
            // could be added here if the business wants to capture unknown senders.
            // For now, we'll just log it.
        }
    }
}


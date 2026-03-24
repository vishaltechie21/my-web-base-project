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
                                    await WhatsAppWebhook.processIncomingMessage(message);
                                }
                            } else if (value.statuses) {
                                // Handle message status updates (sent, delivered, read)
                                console.log('📊 Received WhatsApp message status update');
                            }
                        } else if (change.field === 'account_update') {
                            const value = change.value;
                            console.log(`💼 WhatsApp Account Update: ${value.event}`);

                            if (value.event === 'PARTNER_ADDED') {
                                console.log(`🤝 Partner added to WABA: ${value.waba_id}`);
                                // We could store this WABA ID in the database for the corresponding organization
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

    private static async processIncomingMessage(message: unknown): Promise<void> {
        if (!message || typeof message !== 'object') return;

        const msg = message as {
            from: string;
            id: string;
            timestamp: string;
            type: string;
            text?: { body: string };
            [key: string]: unknown;
        };

        const from = msg.from; // Sender phone number
        const text = msg.text?.body;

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
        try {
            // 1. Fetch existing metadata to preserve history
            const { data: existingData } = await supabase
                .from('whatsapp_data')
                .select('metadata')
                .eq('phone_number', from)
                .single();

            const existingMetadata = (existingData?.metadata || {}) as { messages?: unknown[] };
            const existingMessages = Array.isArray(existingMetadata.messages) ? existingMetadata.messages : [];

            // 2. Append new message
            const newMessage = {
                id: msg.id,
                direction: 'incoming',
                message: text || `[${msg.type}]`,
                timestamp: new Date().toISOString(),
                status: 'delivered',
                type: msg.type,
                sender_name: msg.from
            };

            const updatedMessages = [...existingMessages, newMessage];

            // 3. Upsert with updated history
            await supabase
                .from('whatsapp_data')
                .upsert({
                    phone_number: from, // Raw number from webhook (usually includes country code without +)
                    is_chat_added: true,
                    updated_at: new Date().toISOString(),
                    organization_id: lead?.organization_id,
                    metadata: {
                        ...existingMetadata,
                        last_message: text || `[${msg.type}]`,
                        last_message_at: new Date().toISOString(),
                        direction: 'incoming',
                        message_id: msg.id,
                        sender_name: msg.from,
                        messages: updatedMessages // Store history in metadata
                    }
                }, { onConflict: 'phone_number' });

            console.log('📝 Updated whatsapp_data with new message history');

        } catch (dbError) {
            console.error('⚠️ Failed to update whatsapp_data:', dbError);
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
                    description: text || `Received a ${msg.type} message on WhatsApp`,
                    metadata: {
                        platform: 'whatsapp',
                        phone_number: from,
                        message_id: msg.id,
                        timestamp: msg.timestamp,
                        type: msg.type,
                        raw_message: msg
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
                        message: text || `[${msg.type}]`,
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


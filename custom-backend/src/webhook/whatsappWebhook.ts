import { Request, Response } from 'express';
import { supabase } from '../config/database.js';
import { Server as SocketIOServer } from 'socket.io';

export class WhatsAppWebhook {
    private static io: SocketIOServer | null = null;

    /**
     * Set Socket.IO instance
     */
    static setSocketIO(io: SocketIOServer): void {
        this.io = io;
        console.log('🔌 Socket.IO connected to WhatsAppWebhook');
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
        } else if (!mode) {
            // Provide feedback for manual browser hits
            res.status(200).json({
                status: 'operational',
                message: 'WhatsApp Webhook Endpoint is active.',
                verified: !!token && token === VERIFY_TOKEN,
                token_match: token ? (token === VERIFY_TOKEN ? 'YES' : 'NO') : 'MISSING',
                instructions: 'To verify in Meta, use this URL and the correct Verify Token.'
            });
        } else {
            console.log('❌ WhatsApp webhook verification failed: Token mismatch', { received: token, expected: VERIFY_TOKEN });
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

            // Support both object types just in case
            if (body.object === 'whatsapp_business_account' || body.object === 'whatsapp') {
                for (const entry of body.entry) {
                    for (const change of entry.changes) {
                        if (change.field === 'messages') {
                            const value = change.value;

                            if (value.messages && value.messages.length > 0) {
                                for (const message of value.messages) {
                                    await this.processIncomingMessage(message, value);
                                }
                            } else if (value.statuses) {
                                if (this.io && value.statuses.length > 0) {
                                    const statusObj = value.statuses[0];
                                    this.io.emit('whatsapp-status-update', {
                                        message_id: statusObj.id,
                                        status: statusObj.status,
                                        recipient_id: statusObj.recipient_id,
                                        timestamp: statusObj.timestamp
                                    });
                                }
                            }
                        }
                    }
                }
            }

            res.status(200).send('EVENT_RECEIVED');
        } catch (error) {
            console.error('💥 WhatsApp Webhook error:', error);
            res.status(200).send('EVENT_RECEIVED'); // Always 200 to avoid retries
        }
    }

    /**
     * Process individual incoming message
     */
    private static async processIncomingMessage(message: any, value: any): Promise<void> {
        const from = message.from; // Sender phone number
        const text = message.text?.body;
        const msgType = message.type;

        console.log(`📩 Processing WhatsApp message from ${from}: ${text || `[${msgType} message]`}`);

        // Normalize phone number: prioritize matching by last 10 digits
        const last10 = from.replace(/\D/g, '').slice(-10);

        console.log(`🔍 Searching for lead with phone matching last 10 digits: ${last10}`);

        // Try to find the lead in the system
        const { data: leads, error: findError } = await supabase
            .from('leads')
            .select('id, organization_id, assigned_to, full_name')
            .or(`phone.ilike.%${last10}%,mobile.ilike.%${last10}%`)
            .limit(1);

        if (findError) {
            console.error('❌ Error searching for lead:', findError);
        }

        const lead = leads && leads.length > 0 ? leads[0] : null;

        if (lead) {
            console.log(`✅ Found lead for message: ${lead.full_name} (${lead.id})`);

            // 1. Log as timeline event
            const eventData = {
                lead_id: lead.id,
                organization_id: lead.organization_id,
                agent_id: lead.assigned_to || lead.organization_id, // Fallback to org id if no agent
                event_type: 'email', // TODO: Change to 'whatsapp' once type is added
                event_subtype: 'email_received',
                title: 'WhatsApp Message Received',
                description: text || `Received a ${msgType} message on WhatsApp`,
                metadata: {
                    platform: 'whatsapp',
                    phone_number: from,
                    message_id: message.id,
                    timestamp: message.timestamp,
                    type: msgType,
                    raw_message: message
                },
                event_date: new Date().toISOString(),
                priority: 'normal',
                is_private: false
            };

            const { error: timelineError } = await supabase
                .from('timeline_events')
                .insert(eventData);

            if (timelineError) {
                console.error('❌ Error logging to timeline:', timelineError);
            } else {
                console.log('📝 Successfully logged WhatsApp message to timeline');

                // 2. Emit Socket.IO event for real-time UI update
                if (this.io) {
                    console.log(`⚡ Emitting real-time notification for lead ${lead.id}`);
                    this.io.emit('whatsapp-message-received', {
                        lead_id: lead.id,
                        phone_number: from,
                        message: text || `[${msgType} message]`,
                        message_type: msgType,
                        timestamp: new Date().toISOString(),
                        full_name: lead.full_name,
                        timeline_event: eventData
                    });
                }

                // 3. Update lead's updated_at timestamp
                await supabase
                    .from('leads')
                    .update({ updated_at: new Date().toISOString() })
                    .eq('id', lead.id);

                // 4. Update whatsapp_data table
                await supabase
                    .from('whatsapp_data')
                    .upsert({
                        phone_number: from,
                        is_chat_added: true,
                        organization_id: lead.organization_id,
                        last_message_sent_at: new Date().toISOString(),
                        updated_at: new Date().toISOString()
                    }, { onConflict: 'phone_number' });

            }

        } else {
            console.log(`⚠️ No lead found for number ${from}.`);

            // Forward unknown message to a general channel if needed
            if (this.io) {
                this.io.emit('whatsapp-unknown-message', {
                    phone_number: from,
                    message: text || `[${msgType} message]`,
                    timestamp: new Date().toISOString()
                });
            }
        }
    }
}


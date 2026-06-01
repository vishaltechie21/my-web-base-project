// IVRWale Service
// This service handles webhook processing, database logging, and synchronization for IVRWale integration

import { supabase } from '../config/database.js';
import axios from 'axios';

export interface IVRWaleWebhookPayload {
  uid: string; // Unique call identifier
  from_number: string; // Caller number (customer)
  to_number?: string; // Answering number/called number
  virtual_number?: string; // Virtual number / DID number
  agent_name?: string; // Answering agent name
  agent_number?: string; // Answering agent phone number
  call_status: number | string; // 1 = Answered, 0 = Missed
  duration: number | string; // Call duration in seconds
  billsec?: number | string; // Billing seconds
  play?: string; // Call recording WAV file URL
  call_start?: string; // Call start timestamp
  call_answer?: string; // Call answer timestamp
  call_end?: string; // Call end timestamp
  [key: string]: unknown; // Other raw metadata
}

export class IVRWaleService {
  /** Socket.IO instance for real-time events */
  private static io: { emit: (event: string, ...args: unknown[]) => void } | null = null;

  /**
   * Set Socket.IO instance for emitting real-time events
   */
  static setSocketIO(socketIO: unknown): void {
    this.io = socketIO as { emit: (event: string, ...args: unknown[]) => void };
  }

  /**
   * Process incoming webhook from IVRWale
   */
  static async processWebhook(payload: IVRWaleWebhookPayload, organizationId: string): Promise<void> {
    try {
      const callId = payload.uid;
      if (!callId) {
        console.error('❌ [IVRWaleService] Missing uid (call identifier) in webhook payload');
        return;
      }

      // 1. Clean phone numbers
      const clean = (v: string | null | undefined) => (v ? v.replace(/\D/g, '').slice(-10) : '');
      const customerPhone = payload.from_number;
      const cleanCustomerPhone = clean(customerPhone);
      const agentPhone = payload.agent_number || payload.to_number;
      const cleanAgentPhone = clean(agentPhone);

      // Ignore if phone number is invalid
      if (cleanCustomerPhone === '0' || cleanCustomerPhone === '') {
        console.warn('⚠️ [IVRWaleService] Ignored webhook call with invalid customer number:', customerPhone);
        return;
      }

      // Map status
      const rawStatus = String(payload.call_status);
      const isAnswered = rawStatus === '1' || rawStatus.toLowerCase() === 'answered';
      const callStatus = isAnswered ? 'answered' : 'missed';

      const duration = typeof payload.duration === 'number' ? payload.duration : parseInt(String(payload.duration), 10) || 0;
      const billsec = typeof payload.billsec === 'number' ? payload.billsec : parseInt(String(payload.billsec), 10) || 0;
      const recordingUrl = payload.play || null;

      // 2. Try to find the agent who handled this call in the users table
      let agentId: string | null = null;
      if (cleanAgentPhone) {
        const { data: matchedAgent, error: agentError } = await supabase
          .from('users')
          .select('id, name')
          .eq('organization_id', organizationId)
          .eq('role', 'agent')
          .or(`phone.eq.${cleanAgentPhone},phone.ilike.%${cleanAgentPhone}`)
          .limit(1)
          .maybeSingle();

        if (!agentError && matchedAgent) {
          agentId = matchedAgent.id;
        }
      }

      // Fallback: If agent is not found by phone, search by agent name
      if (!agentId && payload.agent_name) {
        const { data: matchedAgent, error: agentError } = await supabase
          .from('users')
          .select('id, name')
          .eq('organization_id', organizationId)
          .eq('role', 'agent')
          .ilike('name', `%${payload.agent_name}%`)
          .limit(1)
          .maybeSingle();

        if (!agentError && matchedAgent) {
          agentId = matchedAgent.id;
        }
      }

      // 3. Find existing call log in call_logs table
      const { data: existingCall, error: findError } = await supabase
        .from('call_logs')
        .select('*')
        .eq('smartflo_call_id', callId)
        .eq('calling_platform', 'ivrwale')
        .eq('organization_id', organizationId)
        .maybeSingle();

      if (findError && findError.code !== 'PGRST116') {
        console.error('❌ [IVRWaleService] Error checking existing call log:', findError);
      }

      // 4. Resolve Lead
      let leadId: string | null = existingCall?.lead_id || null;

      if (!leadId && cleanCustomerPhone) {
        // Search for existing lead in organization matching cleanCustomerPhone
        const { data: leads, error: leadError } = await supabase
          .from('leads')
          .select('id, full_name, assigned_to')
          .eq('organization_id', organizationId)
          .or(`mobile.eq.${cleanCustomerPhone},phone.eq.${cleanCustomerPhone},mobile.ilike.%${cleanCustomerPhone},phone.ilike.%${cleanCustomerPhone}`)
          .limit(1);

        if (!leadError && leads && leads.length > 0 && leads[0]) {
          leadId = leads[0].id;

          // Auto-assign lead to the agent who answered if lead is unassigned
          if (!leads[0].assigned_to && agentId && isAnswered) {
            await supabase
              .from('leads')
              .update({ assigned_to: agentId })
              .eq('id', leadId);
          }
        } else {
          // Lead NOT found: Auto-create lead as "Unknown Caller" activity
          const deterministicLeadId = `iw_${organizationId}_${cleanCustomerPhone}`;
          const newLeadData = {
            id: deterministicLeadId,
            organization_id: organizationId,
            phone: customerPhone,
            mobile: cleanCustomerPhone,
            first_name: 'Unknown',
            last_name: 'Caller',
            full_name: 'Unknown Caller',
            lead_source: 'Inbound Call',
            subsource: 'IVRWale',
            status: 'Contacted',
            description: `Auto-created from IVRWale inbound ${callStatus} call. DID: ${payload.virtual_number || payload.to_number || ''}`,
            assigned_to: agentId || null,
            priority: 'Normal' as const,
            private: false,
            email_opt_out: false,
            activity_time: new Date().toISOString()
          };

          const { data: createdLead, error: createError } = await supabase
            .from('leads')
            .upsert(newLeadData, { onConflict: 'id' })
            .select('id')
            .single();

          if (!createError && createdLead) {
            leadId = createdLead.id;
            console.log(`✅ [IVRWaleService] Created unknown caller lead: ${createdLead.id}`);

            // Create initial lead creation timeline event
            await supabase.from('timeline_events').insert({
              lead_id: createdLead.id,
              event_type: 'call',
              event_subtype: 'inbound_call',
              title: 'Unknown Caller Lead Created',
              description: `New lead created from inbound IVRWale call (${callStatus}).`,
              metadata: {
                created_via: 'ivrwale_inbound_call',
                call_id: callId,
                caller_number: customerPhone
              },
              priority: 'normal',
              agent_id: agentId || organizationId,
              organization_id: organizationId,
              event_date: new Date().toISOString()
            });
          } else if (createError) {
            console.error('❌ [IVRWaleService] Failed to create lead for unknown caller:', createError);
          }
        }
      }

      // 5. Construct Call Log entry
      const callLogData = {
        organization_id: organizationId,
        smartflo_call_id: callId, // Using smartflo_call_id for compatibility
        calling_platform: 'ivrwale',
        call_type: 'inbound',
        caller_number: customerPhone || null,
        called_number: payload.virtual_number || payload.to_number || null,
        call_status: callStatus,
        call_duration: duration,
        call_start_time: payload.call_start ? new Date(payload.call_start).toISOString() : new Date().toISOString(),
        call_end_time: payload.call_end ? new Date(payload.call_end).toISOString() : new Date().toISOString(),
        recording_url: recordingUrl,
        agent_id: agentId,
        lead_id: leadId,
        notes: payload.agent_name ? `Agent: ${payload.agent_name}` : 'IVRWale Call Log',
        webhook_metadata: payload
      };

      // Save to database
      if (existingCall) {
        await supabase
          .from('call_logs')
          .update(callLogData)
          .eq('id', existingCall.id);
      } else {
        await supabase
          .from('call_logs')
          .insert(callLogData);

        // Update lead metrics if matched
        if (leadId) {
          // Increment call count & update activity time
          const { data: leadData } = await supabase
            .from('leads')
            .select('call_count')
            .eq('id', leadId)
            .single();

          if (leadData) {
            await supabase
              .from('leads')
              .update({
                call_count: (leadData.call_count || 0) + 1,
                last_call_time: new Date().toISOString()
              })
              .eq('id', leadId);
          }

          // Create timeline log entry matching Lead Timeline Entry specs
          const durationStr = duration > 0 ? `${duration} Seconds` : '0 Seconds';
          const recText = recordingUrl ? 'Recording Available' : 'No Recording';
          await supabase.from('timeline_events').insert({
            lead_id: leadId,
            event_type: 'call',
            event_subtype: 'inbound_call',
            title: 'Incoming Call Received',
            description: `Customer: ${customerPhone} • Agent: ${payload.agent_name || 'Unassigned'} • Duration: ${durationStr} • Status: ${callStatus === 'answered' ? 'Answered' : 'Missed'} • ${recText}`,
            metadata: {
              created_via: 'ivrwale_webhook',
              call_id: callId,
              call_status: callStatus,
              call_duration: duration,
              recording_url: recordingUrl,
              agent_name: payload.agent_name || null,
              agent_number: payload.agent_number || null,
              virtual_number: payload.virtual_number || null
            },
            priority: 'normal',
            event_date: payload.call_start ? new Date(payload.call_start).toISOString() : new Date().toISOString(),
            agent_id: agentId || organizationId,
            organization_id: organizationId
          });
        }
      }

      // 6. Emit real-time updates via WebSockets for popups in UI
      if (this.io && leadId && agentId) {
        const socketEventName = callStatus === 'answered' ? 'call-completed' : 'call-status-update';
        this.io.emit(socketEventName, {
          leadId,
          agentId,
          organizationId,
          callId: callId,
          callStatus: callStatus === 'answered' ? 'completed' : callStatus,
          callDuration: duration,
          recordingUrl: recordingUrl,
          timestamp: new Date().toISOString()
        });
      }

    } catch (err) {
      console.error('💥 [IVRWaleService] Unexpected error processing webhook:', err);
    }
  }

  /**
   * Node-cron fallback synchronization: Fetch active configs, call IVRWale GET API, check for missed calls, and store them.
   */
  static async syncMissingCalls(organizationId: string, apiToken: string): Promise<void> {
    try {
      if (!apiToken) return;

      const url = `http://198.56.17.9/api/calls?token=${apiToken}`;
      const response = await axios.get(url, { timeout: 10000 });
      const apiCalls = response.data;

      // Expecting array of call log records
      if (apiCalls && Array.isArray(apiCalls) && apiCalls.length > 0) {
        console.log(`🔄 [IVRWaleService] Running Cron Fallback Sync for org ${organizationId}. Fetched ${apiCalls.length} calls.`);

        for (const call of apiCalls) {
          const callId = call.uid || call.call_id;
          if (!callId) continue;

          // Check if call exists already in database
          const { data: existingCall } = await supabase
            .from('call_logs')
            .select('id')
            .eq('smartflo_call_id', callId)
            .eq('calling_platform', 'ivrwale')
            .eq('organization_id', organizationId)
            .maybeSingle();

          if (!existingCall) {
            console.log(`   ➕ [IVRWaleService] Cron Sync detected missing call log ${callId}. Re-processing via webhook flow.`);
            // Normalize API format to webhook format if needed
            const normalizedPayload: IVRWaleWebhookPayload = {
              uid: callId,
              from_number: call.from_number || call.caller || '',
              to_number: call.to_number || call.called || '',
              virtual_number: call.virtual_number || call.did || '',
              agent_name: call.agent_name || '',
              agent_number: call.agent_number || '',
              call_status: call.call_status ?? call.status ?? 0,
              duration: call.duration ?? 0,
              billsec: call.billsec ?? 0,
              play: call.play || call.recording_url || '',
              call_start: call.call_start || call.start_time || '',
              call_answer: call.call_answer || call.answer_time || '',
              call_end: call.call_end || call.end_time || '',
              ...call
            };

            await this.processWebhook(normalizedPayload, organizationId);
          }
        }
      }
    } catch (err: unknown) {
      console.error(`💥 [IVRWaleService] Cron Fallback Sync failed for org ${organizationId}:`, err instanceof Error ? err.message : String(err));
    }
  }
}

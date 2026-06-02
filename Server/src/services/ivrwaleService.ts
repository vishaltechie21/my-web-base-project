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
  startwith:string;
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
      console.log(`🔌 [IVRWaleService] Processing Webhook payload for organization: ${organizationId}`, JSON.stringify(payload));

      // Map potential aliases for Call ID (converting uniqueid number to string safely)
      const callId = payload.uid || payload.call_id || payload.unique_id || payload.callid || (payload.uniqueid ? String(payload.uniqueid) : '');
      if (!callId) {
        console.error('❌ [IVRWaleService] Missing call identifier (uid/call_id/callid/uniqueid) in webhook payload:', payload);
        return;
      }

      // 1. Clean phone numbers
      const clean = (v: string | null | undefined) => (v ? v.replace(/\D/g, '').slice(-10) : '');
      
      // Map potential aliases for customer phone (including raw payload 'from')
      const customerPhone = payload.from_number || (payload.caller as string) || (payload.customer_number as string) || (payload.phone as string) || (payload.mobile as string) || (payload.from ? String(payload.from) : '');
      const cleanCustomerPhone = clean(customerPhone);
      
      // Map potential aliases for agent phone (including raw payload 'to')
      const agentPhone = payload.agent_number || payload.to_number || (payload.agent_phone as string) || (payload.extension_number as string) || (payload.to ? String(payload.to) : '');
      const cleanAgentPhone = clean(agentPhone);

      console.log(`📞 [IVRWaleService] Cleaned Numbers - Customer: ${cleanCustomerPhone} (raw: ${customerPhone}), Agent: ${cleanAgentPhone} (raw: ${agentPhone})`);

      // Ignore if phone number is invalid
      if (cleanCustomerPhone === '0' || cleanCustomerPhone === '') {
        console.warn('⚠️ [IVRWaleService] Ignored webhook call with invalid customer number:', customerPhone);
        return;
      }

      const answerTime = String(payload.call_answer || payload.answer_time || payload.answer || '');
      const isZeroAnswerTime = answerTime.includes('0000-00-00') || answerTime === '00' || !answerTime;

      // Map status aliases (including disposition and dial_status)
      const rawStatus = String(payload.call_status ?? payload.status ?? payload.disposition ?? payload.dial_status ?? '');
      const isAnswered = !isZeroAnswerTime && (rawStatus === '1' || rawStatus.toLowerCase() === 'answered' || rawStatus.toLowerCase() === 'success' || rawStatus.toLowerCase() === 'completed' || rawStatus.toLowerCase() === 'answer');
      const callStatus = isAnswered ? 'answered' : 'missed';

      // Map duration and billsec aliases (including duration_sec)
      const rawDuration = payload.duration ?? payload.call_duration ?? payload.duration_sec ?? (payload.talk_time as number);
      const duration = typeof rawDuration === 'number' ? rawDuration : parseInt(String(rawDuration || 0), 10) || 0;
      
      const rawBillsec = payload.billsec ?? payload.billing_seconds;
      const billsec = typeof rawBillsec === 'number' ? rawBillsec : parseInt(String(rawBillsec || 0), 10) || 0;
      
      // Map recording URL aliases and build full URL if relative
      let recordingUrl = (payload.play || payload.recording_url || payload.recording || null) as string | null;
      if (recordingUrl) {
        if (!recordingUrl.startsWith('http')) {
          // Build the full recording URL using IVRWale recording server base path
          recordingUrl = `http://49.50.106.182/recordings/answered/${recordingUrl}`;
        }
        // Replace spaces with %20 for URL encoding
        recordingUrl = recordingUrl.replace(/\s+/g, '%20');
      }

      console.log(`📞 [IVRWaleService] Parsed Call Details - ID: ${callId}, Status: ${callStatus} (raw: ${rawStatus}), Duration: ${duration}s, Recording: ${recordingUrl || 'None'}`);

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
          // Lead NOT found: Auto-create lead as "IVR" activity
          const deterministicLeadId = `iw_${organizationId}_${cleanCustomerPhone}`;
          const newLeadData = {
            id: deterministicLeadId,
            organization_id: organizationId,
            phone: customerPhone,
            mobile: cleanCustomerPhone,
            first_name: 'IVR',
            last_name: '',
            full_name: 'IVR',
            lead_source: 'IVRWale',
            subsource: 'Inbound Call',
            status: isZeroAnswerTime ? 'Not Contacted' : 'Contacted',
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
            console.log(`✅ [IVRWaleService] Created IVR lead: ${createdLead.id}`);

            // Create initial lead creation timeline event
            await supabase.from('timeline_events').insert({
              lead_id: createdLead.id,
              event_type: 'call',
              event_subtype: 'inbound_call',
              title: 'IVR Lead Created',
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
            console.error('❌ [IVRWaleService] Failed to create lead for IVR:', createError);
          }
        }
      }

      // 5. Construct Call Log entry
      const rawStart = (payload.call_start || payload.start_time || payload.start) as string | undefined;
      const rawEnd = (payload.call_end || payload.end_time || payload.end) as string | undefined;

      const parseDate = (d: string | undefined | null) => {
        if (!d) return new Date().toISOString();
        const dateObj = new Date(d);
        return isNaN(dateObj.getTime()) ? new Date().toISOString() : dateObj.toISOString();
      };

      const callLogData = {
        organization_id: organizationId,
        smartflo_call_id: callId, // Using smartflo_call_id for compatibility
        calling_platform: 'ivrwale',
        call_type: 'inbound',
        caller_number: customerPhone ? String(customerPhone) : null,
        called_number: payload.virtual_number || payload.to_number || (payload.to ? String(payload.to) : null),
        call_status: callStatus,
        call_duration: duration,
        call_start_time: parseDate(rawStart),
        call_end_time: parseDate(rawEnd),
        recording_url: recordingUrl,
        agent_id: agentId,
        lead_id: leadId,
        notes: payload.agent_name ? `Agent: ${payload.agent_name}` : 'IVRWale Call Log',
        webhook_metadata: payload
      };

      console.log('📝 [IVRWaleService] Database Call Log Data:', JSON.stringify(callLogData));

      // Save to database
      if (existingCall) {
        console.log(`📝 [IVRWaleService] Updating existing call log ID: ${existingCall.id}`);
        const { error: updateError } = await supabase
          .from('call_logs')
          .update(callLogData)
          .eq('id', existingCall.id);
        
        if (updateError) {
          console.error('❌ [IVRWaleService] Error updating call log in database:', updateError);
        } else {
          console.log('✅ [IVRWaleService] Call log updated successfully');
        }
      } else {
        console.log('📝 [IVRWaleService] Inserting new call log');
        const { error: insertError } = await supabase
          .from('call_logs')
          .insert({
            ...callLogData,
            created_at: new Date().toISOString()
          });
        
        if (insertError) {
          console.error('❌ [IVRWaleService] Error inserting call log into database:', insertError);
        } else {
          console.log('✅ [IVRWaleService] Call log inserted successfully');
        }

        // Update lead metrics if matched
        if (leadId) {
          // Increment call count & update activity time
          const { data: leadData, error: fetchLeadError } = await supabase
            .from('leads')
            .select('call_count')
            .eq('id', leadId)
            .single();

          if (fetchLeadError) {
            console.error('❌ [IVRWaleService] Error fetching lead call count:', fetchLeadError);
          }

          if (leadData) {
            const { error: updateLeadError } = await supabase
              .from('leads')
              .update({
                call_count: (leadData.call_count || 0) + 1,
                last_call_time: new Date().toISOString()
              })
              .eq('id', leadId);
            
            if (updateLeadError) {
              console.error('❌ [IVRWaleService] Error updating lead call count:', updateLeadError);
            } else {
              console.log('✅ [IVRWaleService] Lead call count updated successfully');
            }
          }

          // Create timeline log entry matching Lead Timeline Entry specs
          const durationStr = duration > 0 ? `${duration} Seconds` : '0 Seconds';
          const recText = recordingUrl ? 'Recording Available' : 'No Recording';
          
          const { error: timelineError } = await supabase.from('timeline_events').insert({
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
            event_date: parseDate(rawStart),
            agent_id: agentId || organizationId,
            organization_id: organizationId
          });

          if (timelineError) {
            console.error('❌ [IVRWaleService] Error inserting timeline event:', timelineError);
          } else {
            console.log('✅ [IVRWaleService] Timeline event created successfully');
          }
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

  static async syncMissingCalls(organizationId: string, apiToken: string): Promise<void> {
    try {
      if (!apiToken) return;

      const url = `http://198.56.17.9/api/calls?token=${apiToken}`;
      const response = await axios.get(url, { timeout: 10000 });
      const apiResponse = response.data;

      // Extract array of call log records from response.data if present, else fallback
      const apiCalls = apiResponse && Array.isArray(apiResponse.data)
        ? apiResponse.data
        : (Array.isArray(apiResponse) ? apiResponse : null);

      if (apiCalls && apiCalls.length > 0) {
        console.log(`🔄 [IVRWaleService] Running Cron Fallback Sync for org ${organizationId}. Fetched ${apiCalls.length} calls.`);

        for (const call of apiCalls) {
          const callId = call.uid || call.call_id;
          if (!callId) continue;

          // Skip calls older than 30 minutes to prevent historical lead generation
          const startStr = call.call_start || call.start_time || call.start;
          if (startStr) {
            const startTime = new Date(startStr).getTime();
            if (!isNaN(startTime)) {
              const thirtyMinsAgo = Date.now() - 30 * 60 * 1000;
              if (startTime < thirtyMinsAgo) {
                console.log(`   ⏭️ [IVRWaleService] Cron Sync skipping historical call ${callId} started at ${startStr} (older than 30 mins)`);
                continue;
              }
            }
          }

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
            // Normalize API format to webhook format
            const normalizedPayload: IVRWaleWebhookPayload = {
              uid: callId,
              from_number: call.from_number || call.caller || '',
              to_number: call.to_number || call.called || '',
              virtual_number: call.virtual_number || call.did || '',
              agent_name: call.agent_name || call.user || '',
              agent_number: call.agent_number || '',
              call_status: call.call_status ?? call.status ?? 0,
              duration: call.duration ?? 0,
              billsec: call.billsec ?? 0,
              play: call.play || call.recording_url || '',
              call_start: call.call_start || call.start_time || call.start || '',
              call_answer: call.call_answer || call.answer_time || call.answer || '',
              call_end: call.call_end || call.end_time || call.end || '',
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

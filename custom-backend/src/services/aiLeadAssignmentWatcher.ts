import { supabase } from '../config/database.js';
import { aiCallingService } from './aiCallingService.js';

const processedAssignments = new Map<string, number>();
const ASSIGNMENT_TTL_MS = 15 * 60 * 1000;

function pruneProcessedAssignments(): void {
  const now = Date.now();
  for (const [key, timestamp] of processedAssignments.entries()) {
    if (now - timestamp > ASSIGNMENT_TTL_MS) {
      processedAssignments.delete(key);
    }
  }
}

async function maybeTriggerAICall(leadId: string, assignedAgentId: string): Promise<void> {
  pruneProcessedAssignments();

  const dedupeKey = `${leadId}:${assignedAgentId}`;
  if (processedAssignments.has(dedupeKey)) {
    return;
  }

  const { data: lead } = await supabase
    .from('leads')
    .select('id, full_name, first_name, last_name, phone, mobile, assigned_to, organization_id, status, description')
    .eq('id', leadId)
    .maybeSingle();

  if (!lead?.assigned_to || lead.assigned_to !== assignedAgentId) {
    return;
  }

  const { data: agent } = await supabase
    .from('users')
    .select('id, name, role, agent_type, profile_type, organization_id')
    .eq('id', assignedAgentId)
    .eq('role', 'agent')
    .maybeSingle();

  const resolvedAgentType = agent?.agent_type || (agent?.profile_type === 'ai_agent' ? 'ai' : null);
  if (resolvedAgentType !== 'ai') {
    return;
  }

  const phoneNumber = lead.phone || lead.mobile;
  if (!phoneNumber) {
    console.warn(`[AI Assignment Watcher] Skipping auto-call for lead ${leadId}: no phone/mobile.`);
    return;
  }

  const organizationId = agent?.organization_id || lead.organization_id;
  if (!organizationId) {
    console.warn(`[AI Assignment Watcher] Skipping auto-call for lead ${leadId}: organization missing.`);
    return;
  }

  const { data: organization } = await supabase
    .from('users')
    .select('organization_token')
    .eq('id', organizationId)
    .eq('role', 'organization')
    .maybeSingle();

  if (!organization?.organization_token) {
    console.warn(`[AI Assignment Watcher] Skipping auto-call for lead ${leadId}: organization token missing.`);
    return;
  }

  processedAssignments.set(dedupeKey, Date.now());

  const leadName = lead.full_name || `${lead.first_name || ''} ${lead.last_name || ''}`.trim() || 'Lead';

  try {
    const result = await aiCallingService.initiateCall({
      organizationToken: organization.organization_token,
      leadId: lead.id,
      phoneNumber,
      agentId: assignedAgentId,
      leadName,
      leadData: {
        full_name: lead.full_name,
        first_name: lead.first_name,
        last_name: lead.last_name,
        phone: lead.phone,
        mobile: lead.mobile,
        status: lead.status,
        description: lead.description,
      },
    });

    if (!result.success) {
      console.warn(`[AI Assignment Watcher] Auto-call failed for lead ${leadId}: ${result.message}`);
      processedAssignments.delete(dedupeKey);
    } else {
      console.log(`[AI Assignment Watcher] Auto-call started for lead ${leadId} with AI agent ${assignedAgentId}.`);
    }
  } catch (error) {
    console.error('[AI Assignment Watcher] Error starting auto-call:', error);
    processedAssignments.delete(dedupeKey);
  }
}

export const aiLeadAssignmentWatcher = {
  start(): void {
    supabase
      .channel('ai-lead-assignment-watcher')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'leads' },
        (payload) => {
          const newRow = (payload.new || {}) as { id?: string; assigned_to?: string | null };
          if (!newRow.id || !newRow.assigned_to) {
            return;
          }

          void maybeTriggerAICall(newRow.id, newRow.assigned_to);
        }
      )
      .subscribe((status) => {
        console.log(`[AI Assignment Watcher] Subscription status: ${status}`);
      });
  },
};

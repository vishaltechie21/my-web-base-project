// CallerDesk API Types
// This file defines TypeScript interfaces for CallerDesk API integration

export interface CallerDeskConfig {
  api_key: string;
  api_secret: string;
  integration_key: string;
  login_id?: string;
  account_id: string;
  phone_number: string;
  is_active: boolean;
}

export interface CallerDeskCall {
  call_id: string;
  from_number: string;
  to_number: string;
  start_time: string;
  answer_time: string | null;
  end_time: string | null;
  duration: number;
  status: string;
  direction: 'inbound' | 'outbound';
  agent_id: string | null;
  agent_name: string | null;
  agent_number: string | null;
  recording_url: string | null;
}

export interface CallerDeskWebhookPayload {
  // Standardized fields (can be mapped from below)
  call_id?: string;
  from_number?: string;
  to_number?: string;
  start_time?: string;
  answer_time?: string | null;
  end_time?: string | null;
  duration?: number | string;
  status?: string;
  direction?: string;
  agent_id?: string | null;
  agent_name?: string | null;
  agent_number?: string | null;
  recording_url?: string | null;
  event_type?: string;
  dial_whom_number?: string | undefined;

  // Official PascalCase fields from Doc
  CallSid?: string;
  SourceNumber?: string;
  DestinationNumber?: string;
  DialWhomNumber?: string;
  Direction?: string;
  Status?: string;
  CallDuration?: number | string;
  StartTime?: string;
  EndTime?: string;
  CallRecordingUrl?: string;
  receiver_name?: string;
  LegA_Picked_time?: string;
  hangup_cause?: string;
  agent_email?: string;
}

export interface CallInitiationRequest {
  organizationToken: string;
  leadId?: string;
  phoneNumber: string;
  agentId: string;
  agentNumber?: string;
  customerNumber?: string;
  callFromDid?: string;
  campaignId?: string;
  campaignName?: string;
  memberId?: string;
  bypassAvailability?: boolean;
}

export interface CallInitiationResponse {
  success: boolean;
  callId: string;
  message: string;
  error?: string;
}

export interface CallLog {
  id: string;
  organization_id: string;
  lead_id: string | null;
  agent_id: string | null;
  smartflo_call_id: string; // Used for both platforms, contains platform-specific call ID
  calling_platform: 'tata_tele' | 'callerdesk';
  call_type: 'inbound' | 'outbound';
  caller_number: string | null;
  called_number: string | null;
  call_status: 'initiated' | 'ringing' | 'answered' | 'completed' | 'failed' | 'busy' | 'no_answer' | 'missed';
  call_duration: number;
  call_start_time: string | null;
  call_end_time: string | null;
  recording_url: string | null;
  call_outcome: 'interested' | 'not_interested' | 'callback_requested' | 'wrong_number' | 'no_response' | 'other' | null;
  notes: string | null;
  created_at: string;
}

export interface AgentAvailability {
  agent_id: string;
  agent_name: string;
  agent_phone: string | null;
  is_available: boolean;
  last_seen: string;
  current_call_id: string | null;
}

export interface CallerDeskGroup {
  group_id: string;
  group_name: string;
  desk_phone: string;
  is_active: string;
  strategy: string;
}

export interface CallerDeskMember {
  member_id: string;
  member_name: string;
  member_num: string;
  working_status: string;
}

export interface CallerDeskGroupDetails extends CallerDeskGroup {
  members: CallerDeskMember[];
}

export interface CallRoutingRequest {
  organizationToken: string;
  incomingNumber: string;
  callerNumber: string;
}

export interface CallRoutingResponse {
  success: boolean;
  agentId: string | null;
  agentName: string | null;
  agentNumber: string | null;
  message: string;
  error?: string;
}


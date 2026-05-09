// Tata Tele Smartflo API Types
// This file defines TypeScript interfaces for Tata Tele Smartflo API integration

export interface TataTeleConfig {
  smartflo_api_key: string;
  smartflo_api_secret: string;
  smartflo_account_id: string;
  smartflo_phone_number: string;
  is_active: boolean;
}

export interface TataTeleCall {
  uuid: string;
  call_to_number: string;
  caller_id_number: string;
  start_stamp: string;
  answer_stamp: string | null;
  end_stamp: string | null;
  hangup_cause: string;
  billsec: number;
  digits_dialed: string;
  direction: 'inbound' | 'outbound';
  duration: number;
  answered_agent: string | null;
  answered_agent_name: string | null;
  answered_agent_number: string | null;
  missed_agent: string | null;
  call_flow: string;
  broadcast_lead_fields: string | null;
  recording_url: string | null;
  call_status: string;
  call_id: string;
  outbound_sec: number;
  agent_ring_time: number;
  agent_transfer_ring_time: number;
  billing_circle: string;
  call_connected: boolean;
  aws_call_recording_identifier: string | null;
  customer_number_with_prefix: string;
  campaign_name: string | null;
  campaign_id: string | null;
  customer_ring_time: number;
  reason_key: string | null;
}

export interface TataTeleWebhookPayload {
  uuid: string;
  ref_id?: string; // Alternative call identifier used by Click-to-Call API
  call_to_number: string;
  caller_id_number: string;
  start_stamp: string;
  answer_stamp: string | null;
  end_stamp: string | null;
  hangup_cause: string;
  billsec: number;
  digits_dialed: string;
  direction: 'inbound' | 'outbound';
  duration: number;
  answered_agent: { // Corrected type for answered_agent
    id: string;
    name: string;
    number: string;
    agent_number: string;
    time: number;
  } | null;
  answered_agent_name: string | null;
  answered_agent_number: string | null;
  missed_agent: string | null;
  call_flow: string;
  broadcast_lead_fields: string | null;
  recording_url: string | null;
  recording_name?: string | null; // Recording file name
  call_status: string;
  call_id: string;
  outbound_sec: number;
  agent_ring_time: number;
  agent_transfer_ring_time: number;
  billing_circle: string;
  call_connected: boolean;
  aws_call_recording_identifier: string | null;
  customer_number_with_prefix?: string; // Handle both variations
  'customer_no_with_prefix '?: string; // Handle typo with space in webhook config
  campaign_name: string | null;
  campaign_id: string | null;
  customer_ring_time: number;
  reason_key: string | null;
}

export interface CallInitiationRequest {
  organizationToken: string;
  leadId?: string;
  phoneNumber: string;
  agentId: string;
  campaignId?: string;
  campaignName?: string;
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
  smartflo_call_id: string;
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

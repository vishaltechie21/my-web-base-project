import { API_BASE_URL } from '../api';

export interface TataTeleCallLog {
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
  rating?: number | null;
  description?: string | null;
  created_at: string;
  calling_platform?: 'tata_tele' | 'callerdesk' | null;
  // Tata Tele agent fields
  tata_agent_id: string | null;
  tata_agent_name: string | null;
  tata_agent_number: string | null;
  // Related data
  leads?: {
    id: string;
    full_name: string;
    phone: string;
    email: string;
  };
  users?: {
    id: string;
    name: string;
    phone: string;
  };
}

export interface TataTeleAgent {
  agent_id: string;
  agent_name: string;
  agent_phone: string | null;
  is_available: boolean;
  last_seen: string;
  current_call_id: string | null;
}

export interface InitiateCallRequest {
  organizationToken: string;
  leadId?: string;
  phoneNumber: string;
  agentId: string;
  campaignId?: string;
  campaignName?: string;
}

export interface InitiateCallResponse {
  success: boolean;
  callId: string;
  message: string;
  error?: string;
}

export interface UpdateCallOutcomeRequest {
  outcome: TataTeleCallLog['call_outcome'];
  notes?: string;
}

export interface AgentAvailabilityUpdate {
  agentId: string;
  isAvailable: boolean;
}

class TataTeleAPI {
  private baseUrl: string;

  constructor() {
    this.baseUrl = API_BASE_URL;
  }

  private async fetchWithAuth(endpoint: string, options?: RequestInit): Promise<Response> {
    const response = await fetch(`${this.baseUrl}${endpoint}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.message || 'API request failed');
    }
    return response;
  }

  /**
   * Initiates an outbound call
   */
  async initiateCall(request: InitiateCallRequest): Promise<InitiateCallResponse> {
    try {
      console.log('📞 [TataTeleAPI] initiateCall called with:', {
        organizationToken: request.organizationToken ? '***' : 'missing',
        phoneNumber: request.phoneNumber ? '***' : 'missing',
        agentId: request.agentId ? '***' : 'missing',
        leadId: request.leadId || 'none',
        campaignId: request.campaignId || 'none',
        campaignName: request.campaignName || 'none'
      });

      const response = await this.fetchWithAuth('/api/tata-tele/initiate-call', {
        method: 'POST',
        body: JSON.stringify(request),
      });

      console.log('📥 [TataTeleAPI] Received response:', {
        status: response.status,
        statusText: response.statusText,
        ok: response.ok
      });

      const data = await response.json();
      console.log('📄 [TataTeleAPI] Response data:', data);
      return data;
    } catch (error) {
      console.error('💥 [TataTeleAPI] Initiate call error:', error);
      return {
        success: false,
        callId: '',
        message: 'Failed to initiate call'
      };
    }
  }

  /**
   * Fetches call logs for a given organization
   */
  async getCallLogs(organizationToken: string, limit: number = 50): Promise<TataTeleCallLog[]> {
    const encodedToken = encodeURIComponent(organizationToken);
    const response = await this.fetchWithAuth(`/api/tata-tele/call-logs/${encodedToken}?limit=${limit}`);
    const data = await response.json();
    return data.data || [];
  }

  /**
   * Updates the outcome of a specific call
   */
  async updateCallOutcome(callId: string, update: UpdateCallOutcomeRequest): Promise<boolean> {
    const response = await this.fetchWithAuth(`/api/tata-tele/call-outcome/${callId}`, {
      method: 'PUT',
      body: JSON.stringify(update),
    });
    return response.ok;
  }

  /**
   * Fetches available agents for an organization
   */
  async getAvailableAgents(organizationToken: string): Promise<TataTeleAgent[]> {
    try {
      console.log(`🔍 [TataTeleAPI] Fetching available agents for token: ${organizationToken}`);
      const encodedToken = encodeURIComponent(organizationToken);
      const response = await this.fetchWithAuth(`/api/tata-tele/available-agents/${encodedToken}`);
      const data = await response.json();
      console.log(`📥 [TataTeleAPI] Available agents response:`, data);
      return data.data || [];
    } catch (error) {
      console.error('❌ [TataTeleAPI] Error fetching available agents:', error);
      return [];
    }
  }

  /**
   * Updates an agent's availability status
   */
  async updateAgentAvailability(organizationToken: string, update: AgentAvailabilityUpdate): Promise<boolean> {
    const encodedToken = encodeURIComponent(organizationToken);
    const response = await this.fetchWithAuth(`/api/tata-tele/agent-availability/${encodedToken}`, {
      method: 'PUT',
      body: JSON.stringify(update),
    });
    return response.ok;
  }

  /**
   * Utility function to get call status color
   */
  getCallStatusColor(status: TataTeleCallLog['call_status']): string {
    switch (status) {
      case 'completed':
        return 'bg-success-light text-success-dark';
      case 'answered':
        return 'bg-success-light text-success-dark';
      case 'initiated':
        return 'bg-info-light text-info-dark';
      case 'ringing':
        return 'bg-warning-light text-warning-dark';
      case 'missed':
        return 'bg-error-light text-error-dark';
      case 'no_answer':
        return 'bg-error-light text-error-dark';
      case 'failed':
        return 'bg-error-light text-error-dark';
      case 'busy':
        return 'bg-warning-light text-warning-dark';
      default:
        return 'bg-neutral-100 text-neutral-600';
    }
  }

  /**
   * Utility function to get call outcome color
   */
  getCallOutcomeColor(outcome: TataTeleCallLog['call_outcome']): string {
    switch (outcome) {
      case 'interested':
        return 'bg-success-light text-success-dark';
      case 'not_interested':
        return 'bg-error-light text-error-dark';
      case 'callback_requested':
        return 'bg-info-light text-info-dark';
      case 'wrong_number':
        return 'bg-warning-light text-warning-dark';
      case 'no_response':
        return 'bg-neutral-100 text-neutral-600';
      case 'other':
        return 'bg-neutral-100 text-neutral-600';
      default:
        return 'bg-neutral-100 text-neutral-600';
    }
  }

  /**
   * Utility function to format call duration
   */
  formatCallDuration(duration: number): string {
    if (duration === 0) return '0s';

    const minutes = Math.floor(duration / 60);
    const seconds = duration % 60;

    if (minutes > 0) {
      return `${minutes}m ${seconds}s`;
    }
    return `${seconds}s`;
  }

  async testConnection(params: {
    organizationToken: string;
    apiKey: string;
    apiSecret: string;
    accountId: string;
    phoneNumber: string;
  }): Promise<{ success: boolean; message: string }> {
    try {
      const response = await this.fetchWithAuth('/api/tata-tele/test-connection', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          organizationToken: params.organizationToken,
          apiKey: params.apiKey,
          apiSecret: params.apiSecret,
          accountId: params.accountId
        })
      });

      const data = await response.json();
      return data;
    } catch (error) {
      console.error('Test connection error:', error);
      return {
        success: false,
        message: 'Failed to test connection'
      };
    }
  }
}

export const tataTeleAPI = new TataTeleAPI();

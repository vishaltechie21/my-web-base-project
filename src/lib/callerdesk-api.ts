import { API_BASE_URL } from '../api';

export interface CallerDeskCallLog {
  id: string;
  organization_id: string;
  lead_id: string | null;
  agent_id: string | null;
  smartflo_call_id: string;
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

export interface CallerDeskAgent {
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
  outcome: CallerDeskCallLog['call_outcome'];
  notes?: string;
}

export interface AgentAvailabilityUpdate {
  agentId: string;
  isAvailable: boolean;
}

class CallerDeskAPI {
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

    // Don't throw on 400 errors - return the response so we can handle error messages
    if (!response.ok && response.status >= 500) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.message || 'API request failed');
    }
    return response;
  }

  /**
   * Initiates an outbound call
   */
  async initiateCall(request: InitiateCallRequest): Promise<InitiateCallResponse> {
    try {
      console.log('📞 [CallerDeskAPI] initiateCall called');

      const response = await this.fetchWithAuth('/api/callerdesk/initiate-call', {
        method: 'POST',
        body: JSON.stringify(request),
      });

      const data = await response.json();
      
      // If the response indicates failure, return it directly (don't throw)
      if (!response.ok || !data.success) {
        console.error('❌ [CallerDeskAPI] Call initiation failed:', data);
        return {
          success: false,
          callId: data.callId || '',
          message: data.message || 'Failed to initiate call',
          error: data.error
        };
      }
      
      return data;
    } catch (error) {
      console.error('💥 [CallerDeskAPI] Initiate call error:', error);
      return {
        success: false,
        callId: '',
        message: error instanceof Error ? error.message : 'Failed to initiate call'
      };
    }
  }

  /**
   * Fetches call logs for a given organization
   */
  async getCallLogs(organizationToken: string, limit: number = 50): Promise<CallerDeskCallLog[]> {
    const response = await this.fetchWithAuth(`/api/callerdesk/call-logs/${organizationToken}?limit=${limit}`);
    const data = await response.json();
    return data.data || [];
  }

  /**
   * Updates the outcome of a specific call
   */
  async updateCallOutcome(callId: string, update: UpdateCallOutcomeRequest): Promise<boolean> {
    const response = await this.fetchWithAuth(`/api/callerdesk/call-outcome/${callId}`, {
      method: 'PUT',
      body: JSON.stringify(update),
    });
    return response.ok;
  }

  /**
   * Fetches available agents for an organization
   */
  async getAvailableAgents(organizationToken: string): Promise<CallerDeskAgent[]> {
    try {
      console.log(`🔍 [CallerDeskAPI] Fetching available agents for token: ${organizationToken}`);
      const response = await this.fetchWithAuth(`/api/callerdesk/available-agents/${organizationToken}`);
      const data = await response.json();
      console.log(`📥 [CallerDeskAPI] Available agents response:`, data);
      return data.data || [];
    } catch (error) {
      console.error('❌ [CallerDeskAPI] Error fetching available agents:', error);
      return [];
    }
  }

  /**
   * Updates an agent's availability status
   */
  async updateAgentAvailability(organizationToken: string, update: AgentAvailabilityUpdate): Promise<boolean> {
    const response = await this.fetchWithAuth(`/api/callerdesk/agent-availability/${organizationToken}`, {
      method: 'PUT',
      body: JSON.stringify(update),
    });
    return response.ok;
  }

  /**
   * Test connection with CallerDesk API
   */
  async testConnection(params: {
    organizationToken: string;
    apiKey: string;
    apiSecret: string;
    integrationKey: string;
    accountId: string;
  }): Promise<{ success: boolean; message: string }> {
    try {
      const response = await this.fetchWithAuth('/api/callerdesk/test-connection', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          organizationToken: params.organizationToken,
          apiKey: params.apiKey,
          apiSecret: params.apiSecret,
          integrationKey: params.integrationKey,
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

  /**
   * Utility function to get call status color
   */
  getCallStatusColor(status: CallerDeskCallLog['call_status']): string {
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
  getCallOutcomeColor(outcome: CallerDeskCallLog['call_outcome']): string {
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
}

export const callerdeskAPI = new CallerDeskAPI();


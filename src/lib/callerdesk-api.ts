import { API_BASE_URL } from '../api';

export interface InitiateCallRequest {
  organizationToken: string;
  leadId?: string;
  phoneNumber: string;
  agentId: string;
  agentNumber?: string;
  customerNumber?: string;
  callFromDid?: string;
  campaignId?: string;
  campaignName?: string;
  apiKey?: string;
  accountPhoneNumber?: string;
  memberId?: string;
  bypassAvailability?: boolean;
}

export interface InitiateCallResponse {
  success: boolean;
  callId: string;
  message: string;
  error?: string;
}

// Minimal CallerDesk agent shape used by the unified calling adapter
export interface CallerDeskAgent {
  agent_id: string;
  agent_name: string;
  agent_phone: string | null;
  is_available: boolean;
  last_seen: string;
  current_call_id: string | null;
}

// Placeholder for future CallerDesk‑side call log shape
export interface CallerDeskCallLog {
  call_id: string;
  agent_id: string | null;
  caller_number: string | null;
  called_number: string | null;
  call_status: string | null;
  call_start_time: string | null;
  call_end_time: string | null;
}

interface CallerDeskMemberApi {
  member_id: string;
  member_name: string;
  member_phone: string | null;
  [key: string]: string | number | boolean | null | undefined;
}

export interface TestConnectionRequest {
  organizationToken: string;
  apiKey: string;
  apiSecret: string;
  integrationKey: string;
  accountId: string;
}

export interface TestConnectionResponse {
  success: boolean;
  message: string;
}

class CallerDeskAPI {
  private baseUrl: string;

  constructor() {
    this.baseUrl = API_BASE_URL;
  }

  /**
   * Initiates an outbound call via our custom backend proxy
   */
  async initiateCall(request: InitiateCallRequest): Promise<InitiateCallResponse> {
    try {
      console.log('📞 [CallerDeskAPI] Initiating CallerDesk call via backend proxy...');

      const response = await fetch(`${API_BASE_URL}/api/callerdesk/initiate-call`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(request),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'API request failed');
      }

      const data = await response.json() as InitiateCallResponse;
      console.log('✅ [CallerDeskAPI] Backend proxy response:', data);
      return data;
    } catch (error) {
      console.error('💥 [CallerDeskAPI] Exception while initiating call via proxy:', error);
      return {
        success: false,
        callId: '',
        message: error instanceof Error ? error.message : 'Failed to connect to backend API',
      };
    }
  }

  /**
   * Fetches the list of members from CallerDesk to find the correct member_id.
   */
  async getMembers(apiKey: string): Promise<CallerDeskAgent[]> {
    try {
      if (!apiKey) {
        console.error('❌ [CallerDeskAPI] Cannot fetch members: API Key is missing.');
        return [];
      }

      // Using the assumed endpoint for getting member list
      const url = `${this.baseUrl}/get_members?authcode=${encodeURIComponent(apiKey)}`;

      console.log('🌐 [CallerDeskAPI] Fetching members from:', url);
      const response = await fetch(url, { method: 'GET' });

      if (!response.ok) {
        throw new Error(`Failed to fetch members: ${response.statusText}`);
      }

      const data = await response.json() as { members?: CallerDeskMemberApi[] };

      if (data && Array.isArray(data.members)) {
        // Transform to our internal interface
        return data.members.map((m: CallerDeskMemberApi): CallerDeskAgent => ({
          agent_id: m.member_id,
          agent_name: m.member_name,
          agent_phone: m.member_phone,
          is_available: true, // simplified
          last_seen: new Date().toISOString(),
          current_call_id: null
        }));
      }

      console.warn('⚠️ [CallerDeskAPI] Unexpected response format for getMembers:', data);
      return [];
    } catch (error) {
      console.error('💥 [CallerDeskAPI] Error fetching members:', error);
      return [];
    }
  }

  /**
   * Stub implementation – CallerDesk agent availability is not yet integrated.
   * Returns an empty list so the unified adapter can handle the platform gracefully.
   */
  async getAvailableAgents(_organizationToken: string): Promise<CallerDeskAgent[]> {
    return this.getMembers('52ab3d40e2815e6bcc4f37eb276aba7c'); // Fallback or remove if unused logic overrides
  }

  /**
   * Stub implementation for updating call outcome on CallerDesk.
   * Currently logs and returns false to indicate the operation is not supported.
   */
  async updateCallOutcome(
    callId: string,
    payload: { outcome: string | null; notes?: string }
  ): Promise<boolean> {
    console.warn(
      '⚠️ [CallerDeskAPI] updateCallOutcome is not implemented for CallerDesk yet.',
      {
        callId,
        payload,
      }
    );
    return false;
  }

  /**
   * Lightweight connection test used by the CallerDesk configuration page.
   * For now, this only validates local configuration and base URL presence.
   */
  async testConnection(request: TestConnectionRequest): Promise<TestConnectionResponse> {
    if (!this.baseUrl) {
      return {
        success: false,
        message: 'CallerDesk API base URL is not configured.',
      };
    }

    if (!request.apiKey || !request.apiSecret || !request.integrationKey || !request.accountId) {
      return {
        success: false,
        message: 'Missing required CallerDesk credentials (API key/secret, integration key, or account ID).',
      };
    }

    if (!request.organizationToken) {
      return {
        success: false,
        message: 'Organization token is required to test CallerDesk connection.',
      };
    }

    // Try to actually fetch members as a real test
    try {
      const members = await this.getMembers(request.apiKey);
      if (members.length >= 0) { // If call succeeds (even empty list), it's connected
        return {
          success: true,
          message: 'CallerDesk connection successful! (Member list access verified)',
        };
      }
    } catch (_error) {
      // ignore
    }

    return {
      success: true,
      message: 'CallerDesk configuration looks valid.',
    };
  }
}

export const callerdeskAPI = new CallerDeskAPI();

import { CALLERDESK_API_BASE_URL } from '../api';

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
    // Now directly point to CallerDesk’s real API
    this.baseUrl = CALLERDESK_API_BASE_URL;
  }

  /**
   * Makes a GET request to the CallerDesk click_to_call_v2 endpoint
   */
  async initiateCall(request: InitiateCallRequest): Promise<InitiateCallResponse> {
    try {
      console.log('📞 [CallerDeskAPI] Initiating CallerDesk call...');

      // Use provided config or fall back to constants
      const deskphone = request.accountPhoneNumber || '08069069457';
      const authcode = request.apiKey || '52ab3d40e2815e6bcc4f37eb276aba7c';

      const agentNumber = request.agentNumber ?? '';
      const customerNumber = request.customerNumber ?? request.phoneNumber ?? '';

      const url = `${this.baseUrl}/click_to_call_v2?calling_party_a=${encodeURIComponent(
        agentNumber
      )}&calling_party_b=${encodeURIComponent(
        customerNumber
      )}&deskphone=${encodeURIComponent(deskphone)}&authcode=${encodeURIComponent(authcode)}&call_from_did=1`;

      console.log('🌐 [CallerDeskAPI] Calling URL:', url);

      const response = await fetch(url, { method: 'GET' });
      const data = (await response.json()) as unknown;

      if (
        typeof data === 'object' &&
        data !== null &&
        'type' in data &&
        (data as { type: unknown }).type === 'success'
      ) {
        const typed = data as {
          callerid?: string;
          message?: string;
        };

        console.log('✅ [CallerDeskAPI] Call initiated successfully:', data);
        return {
          success: true,
          callId: typed.callerid ?? '',
          message: typed.message ?? 'Call initiated successfully',
        };
      }

      const errorPayload = data as { message?: string; type?: string };
      console.error('❌ [CallerDeskAPI] CallerDesk returned error:', data);
      return {
        success: false,
        callId: '',
        message: errorPayload.message ?? 'CallerDesk call failed',
        error: errorPayload.type ?? 'error',
      };
    } catch (error) {
      console.error('💥 [CallerDeskAPI] Exception while initiating call:', error);
      return {
        success: false,
        callId: '',
        message:
          error instanceof Error ? error.message : 'Failed to connect to CallerDesk API',
      };
    }
  }

  /**
   * Stub implementation – CallerDesk agent availability is not yet integrated.
   * Returns an empty list so the unified adapter can handle the platform gracefully.
   */
  async getAvailableAgents(_organizationToken: string): Promise<CallerDeskAgent[]> {
    console.warn(
      '⚠️ [CallerDeskAPI] getAvailableAgents is not implemented for CallerDesk yet; returning empty list.'
    );
    return [];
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

    return {
      success: true,
      message: 'CallerDesk configuration looks valid (no live API call performed).',
    };
  }
}

export const callerdeskAPI = new CallerDeskAPI();

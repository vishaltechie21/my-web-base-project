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
}

export interface InitiateCallResponse {
  success: boolean;
  callId: string;
  message: string;
  error?: string;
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

      // ✅ Replace these constants with your working CallerDesk credentials
      const deskphone = '08069069457';
      const authcode = '52ab3d40e2815e6bcc4f37eb276aba7c';

      const agentNumber = request.agentNumber ?? '';
      const customerNumber = request.customerNumber ?? '';

      // ✅ Build the working URL exactly like Postman
      const url = `${this.baseUrl}/click_to_call_v2?calling_party_a=${encodeURIComponent(
        agentNumber
      )}&calling_party_b=${encodeURIComponent(
        customerNumber
      )}&deskphone=${deskphone}&authcode=${authcode}&call_from_did=1`;

      console.log('🌐 [CallerDeskAPI] Calling URL:', url);

      const response = await fetch(url, { method: 'GET' });
      const data = await response.json();

      if (data.type === 'success') {
        console.log('✅ [CallerDeskAPI] Call initiated successfully:', data);
        return {
          success: true,
          callId: data.callerid || '',
          message: data.message || 'Call initiated successfully',
        };
      } else {
        console.error('❌ [CallerDeskAPI] CallerDesk returned error:', data);
        return {
          success: false,
          callId: '',
          message: data.message || 'CallerDesk call failed',
          error: data.type || 'error',
        };
      }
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
}

export const callerdeskAPI = new CallerDeskAPI();

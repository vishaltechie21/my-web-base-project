import { API_BASE_URL } from '../api';

export interface AICallLeadData {
  full_name?: string;
  email?: string;
  phone?: string;
  status?: string;
  description?: string;
  // Allow additional scalar fields for future AI context without using `any`
  [key: string]: string | number | boolean | null | undefined;
}

export interface AICallInitiateRequest {
  organizationToken: string;
  leadId?: string;
  phoneNumber: string;
  agentId: string;
  leadName?: string;
  leadData?: AICallLeadData;
  provider?: 'callerdesk' | 'vobiz';
}

export interface AICallInitiateResponse {
  success: boolean;
  callSid: string;
  message: string;
  error?: string;
}

export interface AICallStatus {
  callSid: string;
  status: 'initiated' | 'ringing' | 'answered' | 'completed' | 'failed' | 'busy' | 'no-answer';
  duration?: number;
  recordingUrl?: string;
}

class AICallingAPI {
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
      // #region agent log
      fetch('http://127.0.0.1:7245/ingest/5a952894-6276-4043-87c0-a79087b1940d',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'ai-calling-api.ts:49',message:'Response not OK - error handling',data:{status:response.status,statusText:response.statusText,contentType:response.headers.get('content-type')},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'G'})}).catch(()=>{});
      // #endregion
      
      let errorMessage = 'API request failed';
      try {
        const errorData = await response.json();
        errorMessage = errorData.error || errorData.message || errorMessage;
        
        // #region agent log
        fetch('http://127.0.0.1:7245/ingest/5a952894-6276-4043-87c0-a79087b1940d',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'ai-calling-api.ts:54',message:'Error data parsed from response',data:{errorData,errorMessage},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'G'})}).catch(()=>{});
        // #endregion
      } catch (e) {
        // If response is not JSON, use status text
        errorMessage = response.statusText || errorMessage;
        
        // #region agent log
        fetch('http://127.0.0.1:7245/ingest/5a952894-6276-4043-87c0-a79087b1940d',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'ai-calling-api.ts:59',message:'Failed to parse error JSON',data:{parseError:String(e),errorMessage},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'G'})}).catch(()=>{});
        // #endregion
      }
      throw new Error(errorMessage);
    }
    return response;
  }

  /**
   * Initiates an AI-powered outbound call
   */
  async initiateCall(request: AICallInitiateRequest): Promise<AICallInitiateResponse> {
    try {
      console.log('📞 [AICallingAPI] initiateCall called with:', {
        organizationToken: request.organizationToken ? '***' : 'missing',
        phoneNumber: request.phoneNumber ? '***' : 'missing',
        agentId: request.agentId ? '***' : 'missing',
        leadId: request.leadId || 'none',
        leadName: request.leadName || 'none'
      });

      // #region agent log
      fetch('http://127.0.0.1:7245/ingest/5a952894-6276-4043-87c0-a79087b1940d',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'ai-calling-api.ts:76',message:'Before fetch request',data:{endpoint:'/api/ai-calling/initiate',requestBody:{hasOrgToken:!!request.organizationToken,hasPhone:!!request.phoneNumber,hasAgentId:!!request.agentId,hasLeadId:!!request.leadId}},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'F'})}).catch(()=>{});
      // #endregion
      
      const response = await this.fetchWithAuth('/api/ai-calling/initiate', {
        method: 'POST',
        body: JSON.stringify(request),
      });

      // #region agent log
      fetch('http://127.0.0.1:7245/ingest/5a952894-6276-4043-87c0-a79087b1940d',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'ai-calling-api.ts:81',message:'After fetch - response received',data:{status:response.status,statusText:response.statusText,ok:response.ok},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'F'})}).catch(()=>{});
      // #endregion

      const data = await response.json() as AICallInitiateResponse;
      
      // #region agent log
      fetch('http://127.0.0.1:7245/ingest/5a952894-6276-4043-87c0-a79087b1940d',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'ai-calling-api.ts:85',message:'Response JSON parsed',data:{success:data.success,error:data.error,message:data.message},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'F'})}).catch(()=>{});
      // #endregion
      
      console.log('📄 [AICallingAPI] Response data:', data);
      return data;
    } catch (error) {
      console.error('💥 [AICallingAPI] Initiate call error:', error);
      return {
        success: false,
        callSid: '',
        message: 'Failed to initiate AI call'
      };
    }
  }

  /**
   * Gets call status
   */
  async getCallStatus(callSid: string): Promise<AICallStatus | null> {
    try {
      const response = await this.fetchWithAuth(`/api/ai-calling/status/${callSid}`);
      const data = await response.json() as { data?: AICallStatus | null };
      return data.data ?? null;
    } catch (error) {
      console.error('Error fetching call status:', error);
      return null;
    }
  }

  async endCall(callSid: string): Promise<{ success: boolean; message?: string }> {
    try {
      const response = await this.fetchWithAuth(`/api/ai-calling/end/${callSid}`, {
        method: 'POST',
      });
      const data = await response.json() as { success: boolean; message?: string };
      return data;
    } catch (error) {
      console.error('Error ending AI call:', error);
      return { success: false, message: 'Failed to end AI call' };
    }
  }
}

export const aiCallingAPI = new AICallingAPI();

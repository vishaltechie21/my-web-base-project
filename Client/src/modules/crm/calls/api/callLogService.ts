import { API_BASE_URL, getAuthHeaders } from '@core/http/api';

export interface CallLog {
  id: string;
  organization_id: string;
  lead_id: string | null;
  agent_id: string | null;
  smartflo_call_id: string;
  call_type: 'inbound' | 'outbound';
  caller_number: string;
  called_number: string | null;
  call_status: string;
  call_duration: number | null;
  call_start_time: string | null;
  call_end_time: string | null;
  call_outcome: string | null;
  notes: string | null;
  tata_agent_name: string | null;
  created_at: string | null;
  recording_url?: string | null;
  users?: {
    name: string;
    phone?: string | null;
  } | null;
  leads?: {
    phone: string | null;
  } | null;
}

export class CallLogService {
  static async listCallLogs(filters: Record<string, unknown> = {}): Promise<{ data: CallLog[], count: number }> {
    const qs = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        if (Array.isArray(value)) {
          value.forEach(v => qs.append(key, v));
        } else {
          qs.append(key, String(value));
        }
      }
    });

    const response = await fetch(`${API_BASE_URL}/api/call-logs?${qs}`, {
      headers: getAuthHeaders(),
    });

    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Failed to fetch call logs');
    return result;
  }

  static async getCallLogStats(organizationId: string, platform?: string, status?: string): Promise<number> {
    const qs = new URLSearchParams({ organizationId });
    if (platform) qs.append('callingPlatform', platform);
    if (status) qs.append('callStatus', status);

    const response = await fetch(`${API_BASE_URL}/api/call-logs/stats?${qs}`, {
      headers: getAuthHeaders(),
    });

    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Failed to fetch call log stats');
    return result.count || 0;
  }
}

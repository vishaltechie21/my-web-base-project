export type CrmRole = 'administrator' | 'organization' | 'hr' | 'manager' | 'agent' | 'other';

export interface CrmUserProfile {
  id: string;
  name: string;
  email: string;
  role: CrmRole;
  phone?: string | null;
  mobile?: string | null;
  organization_id: string | null;
  current_call_id?: string | null;
}

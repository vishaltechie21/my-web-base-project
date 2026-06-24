export type CrmRole = 'administrator' | 'organization' | 'hr' | 'manager' | 'agent' | 'channel_partner' | 'independent_agent' | 'other';

export interface CrmUserProfile {
  id: string;
  name: string;
  email: string;
  role: CrmRole;
  agent_type?: 'human' | 'ai' | null;
  profile_type?: string | null;
  phone?: string | null;
  organization_id: string | null;
  current_call_id?: string | null;
  is_available_for_calls?: boolean;
  tata_extension?: string | null;
  callerdesk_extension?: string | null;
  // HRMS fields
  employee_id?: string | null;
  date_of_joining?: string | null;
  department?: string | null;
  designation?: string | null;
  employment_type?: string | null;
  employment_status?: string | null;
  reporting_manager_id?: string | null;
  hr_manager_id?: string | null;
  parent_id?: string | null;
  is_supervisor?: boolean;
  has_team_visibility?: boolean;
  descendant_ids?: string[];
  visible_team_ids?: string[];
  hrms_team_only?: boolean | null;
  system_role?: 'administrator' | 'organization' | 'user' | null;
}

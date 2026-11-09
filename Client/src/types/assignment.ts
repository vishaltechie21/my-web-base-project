export type AssignmentMethod = 'round_robin' | 'load_based' | 'performance_based' | 'location_based';

export type AssignmentTarget = 'lead' | 'job_application';

// Assignment rule interface
export interface AssignmentRule {
  id: string;
  rule_name: string;
  description: string;
  is_default: boolean;
  is_active: boolean;
  assignment_method: AssignmentMethod;
  assignment_target?: AssignmentTarget;
  project_id?: string | null;
  assignment_rule_agents: Array<{
    id: string;
    agent_id: string;
    is_active: boolean;
    assignment_order: number;
    users: {
      id: string;
      name: string;
      email: string;
      role: string;
      status: string;
    };
  }>;
}

// Assignment algorithm option interface
export interface AssignmentAlgorithmOption {
  value: AssignmentMethod;
  label: string;
  description: string;
  implemented: boolean;
}

// Agent interface for assignment service
export interface AssignmentAgent {
  agent_id: string;
  name: string;
  assignment_order?: number;
}

// Lead interface for assignment (minimal required fields)
export interface AssignmentLead {
  id: string;
  organization_id: string;
  status?: string;
  project_interested?: string;
  assigned_to?: string;
  // Add other fields as needed for assignment logic
  [key: string]: unknown;
}

// Manager interface
export interface Manager {
  id: string;
  name: string;
  email: string;
  role: 'manager';
  status: string;
  agentCount?: number;
  agents?: Agent[];
}

import type { CrmRole } from '@shared/types/user';

// Agent interface (for manager-agent relationships)
export interface Agent {
  id: string;
  name: string;
  email: string;
  role: CrmRole;
  status: string;
  parent_id?: string | null; // Manager ID
}

export interface RecruitmentHrUser {
  id: string;
  name: string;
  email: string;
  role: 'hr';
  status: string;
}

// Manager selection interface for UI
export interface ManagerSelection {
  managerId: string;
  managerName: string;
  agentCount: number;
  agents: Agent[];
  selected: boolean;
}

// Rule creation data interface
export interface RuleCreationData {
  rule_name: string;
  description: string;
  assignment_method: AssignmentMethod;
  selectedManagers: string[];
  selectedIndividualAgents: string[];
  finalAgentIds: string[]; // Expanded agent IDs
}

// Manager group interface for rule display
export interface ManagerGroup {
  managerId: string;
  managerName: string;
  agentCount: number;
  agents: Agent[];
}

// Enhanced assignment rule interface for display
export interface AssignmentRuleWithGroups extends AssignmentRule {
  managerGroups: ManagerGroup[];
  individualAgents: Agent[];
}

export interface ManagerAgentPerformance {
  totalAgents: number;
  totalLeads: number;
  activeLeads: number;
  convertedLeads: number;
  conversionRate: string;
}

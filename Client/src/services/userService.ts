import { API_BASE_URL, getAuthHeaders } from '../api';

interface CreateOrganizationRequest {
  name: string;
  email: string;
  password?: string;
  permissions?: string[];
  features?: string[];
  profileImage?: string;
}

interface CreateManagerRequest {
  name: string;
  email: string;
  password?: string;
  phone: string;
  organizationId: string;
  initialAgents: InitialAgentRequest[];
  profileImage?: string;
}

interface InitialAgentRequest {
  name: string;
  email: string;
  password: string;
  phone: string;
  profileImage?: string | null;
}

interface CreateAgentRequest {
  name: string;
  email: string;
  password?: string;
  phone?: string;
  managerId: string;
  organizationId: string;
  profileImage?: string;
  can_call?: boolean;
  callerdesk_member_id?: string | null;
  callerdesk_extension?: string | null;
  agent_type?: 'human' | 'ai';
}

interface UserCreationResponse {
  success: boolean;
  organization?: {
    id: string;
    name: string;
    email: string;
    role: string;
    status: string;
  };
  manager?: {
    id: string;
    name: string;
    email: string;
    role: string;
    status: string;
  };
  agent?: {
    id: string;
    name: string;
    email: string;
    role: string;
    status: string;
  };
  agents?: Array<{
    id: string;
    name: string;
    email: string;
    role: string;
    status: string;
    tempPassword?: string;
  }>;
  data?: unknown;
  tempPassword?: string;
  message?: string;
  error?: string;
}

export class UserService {
  /**
   * Get auth headers with user session
   */
  private static getAuthHeaders(): HeadersInit {
    const authHeaders = getAuthHeaders();
    const savedSession = localStorage.getItem('user_session');
    let userId = '';
    let userRole = '';

    if (savedSession) {
      try {
        const session = JSON.parse(savedSession);
        userId = session.user_id || '';
        userRole = session.role || '';
      } catch (e) {
        console.error('Error parsing session:', e)
      }
    }

    return {
      ...authHeaders,
      'X-User-Id': userId,
      'X-User-Role': userRole,
    };
  }

  /**
   * Create a new organization via backend API
   */
  static async createOrganization(data: CreateOrganizationRequest): Promise<UserCreationResponse> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/users/organizations`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify(data),
      });

      const result: UserCreationResponse = await response.json();

      if (!response.ok) {
        throw new Error(result.error || `Failed to create organization: ${response.statusText}`);
      }

      return result;
    } catch (error) {
      console.error('Error creating organization:', error);
      throw error;
    }
  }

  /**
   * Create a new manager via backend API
   */
  static async createManager(data: CreateManagerRequest): Promise<UserCreationResponse> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/users/managers`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify(data),
      });

      const result: UserCreationResponse = await response.json();

      if (!response.ok) {
        throw new Error(result.error || `Failed to create manager: ${response.statusText}`);
      }

      return result;
    } catch (error) {
      console.error('Error creating manager:', error);
      throw error;
    }
  }

  /**
   * Create a new agent via backend API
   */
  static async createAgent(data: CreateAgentRequest): Promise<UserCreationResponse> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/users/agents`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify(data),
      });

      const result: UserCreationResponse = await response.json();

      if (!response.ok) {
        throw new Error(result.error || `Failed to create agent: ${response.statusText}`);
      }

      return result;
    } catch (error) {
      console.error('Error creating agent:', error);
      throw error;
    }
  }

  /**
   * Check if email is available (not in users or clients)
   */
  static async checkEmailAvailability(email: string): Promise<{ available: boolean; reason?: string }> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/users/check-email?email=${encodeURIComponent(email)}`, {
        method: 'GET',
        headers: this.getAuthHeaders(),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || `Failed to check email availability: ${response.statusText}`);
      }

      return result;
    } catch (error) {
      console.error('Error checking email availability:', error);
      throw error;
    }
  }

  /**
   * List all users for current organization scope
   */
  static async listUsers(): Promise<Array<{ id: string; name: string; email: string; organization_id: string }>> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/users`, {
        method: 'GET',
        headers: this.getAuthHeaders(),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || `Failed to list users: ${response.statusText}`);
      }

      return result;
    } catch (error) {
      console.error('Error listing users:', error);
      throw error;
    }
  }
}


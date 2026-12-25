import { API_BASE_URL, getAuthHeaders, readStoredSessionRaw } from '@core/http/api';
import type { CrmUserProfile } from '@shared/types/user';
import type {
  CreateHierarchyVisibilityGrantInput,
  HierarchyVisibilityGrant,
} from '@shared/types/hierarchyVisibility';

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

export interface CreateUserRequest {
  name: string;
  email: string;
  phone?: string;
  password?: string;
  role: 'hr' | 'manager' | 'agent' | 'other';
  organization_id?: string;
  reporting_manager_id?: string | null;
  hr_manager_id?: string | null;
  designation?: string | null;
  permissions?: string[];
  features?: string[];
  hrms_team_only?: boolean;
}

export interface UserCreationResponse {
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
  private static currentUserProfilePromise: Promise<CrmUserProfile> | null = null;
  private static currentUserProfileCache: { data: CrmUserProfile; timestamp: number } | null = null;
  private static readonly PROFILE_CACHE_TTL_MS = 60000;

  static clearCurrentUserProfileCache(): void {
    this.currentUserProfileCache = null;
    this.currentUserProfilePromise = null;
  }

  private static getAuthHeaders(): HeadersInit {
    const authHeaders = getAuthHeaders();
    const savedSession = readStoredSessionRaw();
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
   * List all users with optional filters
   */
  static async listUsers(filters?: { 
    role?: string | string[]; 
    status?: string; 
    organization_id?: string;
    reporting_manager_id?: string;
    permission?: string;
    allOrgUsers?: boolean;
  }): Promise<CrmUserProfile[]> {
    try {
      const queryParams = new URLSearchParams();
      if (filters) {
        if (filters.role) {
          if (Array.isArray(filters.role)) {
            filters.role.forEach(r => queryParams.append('role', r));
          } else {
            queryParams.append('role', filters.role);
          }
        }
        if (filters.status) queryParams.append('status', filters.status);
        if (filters.organization_id) queryParams.append('organization_id', filters.organization_id);
        if (filters.reporting_manager_id) queryParams.append('reporting_manager_id', filters.reporting_manager_id);
        if (filters.permission) queryParams.append('permission', filters.permission);
        if (filters.allOrgUsers) queryParams.append('allOrgUsers', 'true');
      }

      const url = `${API_BASE_URL}/api/users${queryParams.toString() ? `?${queryParams.toString()}` : ''}`;
      const headers = this.getAuthHeaders();
      if (filters?.organization_id) {
        (headers as Record<string, string>)['X-Organization-Id'] = filters.organization_id;
      }
      const response = await fetch(url, {
        method: 'GET',
        headers,
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || `Failed to list users: ${response.statusText}`);
      }

      return result.data || result;
    } catch (error) {
      console.error('Error listing users:', error);
      throw error;
    }
  }

  private static myTeamCache: { data: CrmUserProfile[]; timestamp: number } | null = null;
  private static myTeamPromise: Promise<CrmUserProfile[]> | null = null;
  private static readonly MY_TEAM_CACHE_TTL_MS = 45000;

  static clearMyTeamCache(): void {
    this.myTeamCache = null;
    this.myTeamPromise = null;
  }

  /**
   * Returns the full transitive team of the authenticated user —
   * all descendants at any depth, regardless of system role.
   * Uses the dedicated /api/users/my-team endpoint backed by reporting_closure.
   */
  static async listMyTeam(forceFresh = false): Promise<CrmUserProfile[]> {
    if (!forceFresh && this.myTeamCache) {
      if (Date.now() - this.myTeamCache.timestamp < this.MY_TEAM_CACHE_TTL_MS) {
        return this.myTeamCache.data;
      }
    }

    if (this.myTeamPromise) {
      return this.myTeamPromise;
    }

    this.myTeamPromise = (async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/api/users/my-team`, {
          method: 'GET',
          headers: this.getAuthHeaders(),
        });
        const result = await response.json();
        if (!response.ok) {
          throw new Error(result.error || `Failed to load team: ${response.statusText}`);
        }
        const team = result.data || [];
        this.myTeamCache = {
          data: team,
          timestamp: Date.now(),
        };
        return team;
      } catch (error) {
        console.error('Error listing my team:', error);
        throw error;
      } finally {
        this.myTeamPromise = null;
      }
    })();

    return this.myTeamPromise;
  }

  /**
   * Update employee profile
   */
  static async updateEmployeeProfile(id: string, data: Partial<CrmUserProfile>): Promise<CrmUserProfile> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/users/profile/${id}`, {
        method: 'PUT',
        headers: this.getAuthHeaders(),
        body: JSON.stringify(data),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || `Failed to update profile: ${response.statusText}`);
      }

      return result.data || result;
    } catch (error) {
      console.error('Error updating profile:', error);
      throw error;
    }
  }

  /**
   * Transfer users to a new manager/parent via backend API
   */
  static async transferUsers(userIds: string[], newManagerId: string | null): Promise<{ success: boolean; error?: string }> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/users/transfer`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ userIds, newManagerId }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || `Failed to transfer users: ${response.statusText}`);
      }

      return result;
    } catch (error) {
      console.error('Error transferring users:', error);
      throw error;
    }
  }

  /**
   * Get user by ID
   */
  static async getUserById(id: string): Promise<CrmUserProfile> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/users/${id}`, {
        method: 'GET',
        headers: this.getAuthHeaders(),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || `Failed to fetch user: ${response.statusText}`);
      }

      return result.data || result;
    } catch (error) {
      console.error('Error fetching user:', error);
      throw error;
    }
  }

  /** Authenticated user's own profile — does not require users.view permission. Deduplicates in-flight requests and caches for 60s. */
  static async getCurrentUserProfile(forceFresh = false): Promise<CrmUserProfile> {
    if (!forceFresh && this.currentUserProfileCache) {
      const isFresh = Date.now() - this.currentUserProfileCache.timestamp < this.PROFILE_CACHE_TTL_MS;
      if (isFresh) {
        return this.currentUserProfileCache.data;
      }
    }

    if (this.currentUserProfilePromise) {
      return this.currentUserProfilePromise;
    }

    this.currentUserProfilePromise = (async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/api/users/me`, {
          method: 'GET',
          headers: this.getAuthHeaders(),
        });

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.error || `Failed to fetch profile: ${response.statusText}`);
        }

        const profileData = result.data || result;
        this.currentUserProfileCache = {
          data: profileData,
          timestamp: Date.now(),
        };
        return profileData;
      } catch (error) {
        console.error('Error fetching current user profile:', error);
        throw error;
      } finally {
        this.currentUserProfilePromise = null;
      }
    })();

    return this.currentUserProfilePromise;
  }

  /**
   * Create a new user with any role, manager assignments, designations, features and permissions overrides.
   */
  static async createUser(data: CreateUserRequest): Promise<UserCreationResponse> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/users`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify(data),
      });

      const result: UserCreationResponse = await response.json();

      if (!response.ok) {
        throw new Error(result.error || `Failed to create user: ${response.statusText}`);
      }

      return result;
    } catch (error) {
      console.error('Error in createUser service:', error);
      throw error;
    }
  }

  /**
   * Get all unique designations for the organization.
   */
  static async getDesignations(): Promise<string[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/users/designations`, {
        method: 'GET',
        headers: this.getAuthHeaders(),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || `Failed to fetch designations: ${response.statusText}`);
      }

      return result.data || result;
    } catch (error) {
      console.error('Error fetching designations:', error);
      return [];
    }
  }

  /**
   * List hierarchy visibility grants for the current organization.
   */
  static async listHierarchyVisibilityGrants(orgId?: string): Promise<HierarchyVisibilityGrant[]> {
    try {
      const headers = this.getAuthHeaders();
      if (orgId) {
        (headers as Record<string, string>)['X-Organization-Id'] = orgId;
      }
      const response = await fetch(`${API_BASE_URL}/api/users/hierarchy-visibility`, {
        method: 'GET',
        headers,
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || `Failed to list visibility grants: ${response.statusText}`);
      }

      return result.data || [];
    } catch (error) {
      console.error('Error listing hierarchy visibility grants:', error);
      throw error;
    }
  }

  /**
   * Grant a user visibility into another user's team (optionally full subtree).
   */
  static async createHierarchyVisibilityGrant(
    input: CreateHierarchyVisibilityGrantInput,
    orgId?: string
  ): Promise<HierarchyVisibilityGrant> {
    try {
      const headers = this.getAuthHeaders();
      if (orgId) {
        (headers as Record<string, string>)['X-Organization-Id'] = orgId;
      }
      const response = await fetch(`${API_BASE_URL}/api/users/hierarchy-visibility`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          viewerId: input.viewerId,
          anchorId: input.anchorId,
          includeSubtree: input.includeSubtree ?? true,
          notes: input.notes ?? null,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || `Failed to create visibility grant: ${response.statusText}`);
      }

      return result.data;
    } catch (error) {
      console.error('Error creating hierarchy visibility grant:', error);
      throw error;
    }
  }

  /**
   * Revoke a hierarchy visibility grant.
   */
  static async deleteHierarchyVisibilityGrant(grantId: string, orgId?: string): Promise<void> {
    try {
      const headers = this.getAuthHeaders();
      if (orgId) {
        (headers as Record<string, string>)['X-Organization-Id'] = orgId;
      }
      const response = await fetch(`${API_BASE_URL}/api/users/hierarchy-visibility/${grantId}`, {
        method: 'DELETE',
        headers,
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || `Failed to delete visibility grant: ${response.statusText}`);
      }
    } catch (error) {
      console.error('Error deleting hierarchy visibility grant:', error);
      throw error;
    }
  }

  /**
   * Deactivate user and transfer their leads and reporting structure to a recipient.
   */
  static async deleteAndTransferUser(id: string, transferToId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/users/${id}/delete-and-transfer`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ transferToId }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || `Failed to delete user: ${response.statusText}`);
      }

      return result;
    } catch (error) {
      console.error('Error deleting user:', error);
      throw error;
    }
  }

  /**
   * Permanently delete a user/agent/manager and clean up call logs/documents on backend.
   */
  static async deleteUser(id: string): Promise<{ success: boolean; error?: string }> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/users/${id}`, {
        method: 'DELETE',
        headers: this.getAuthHeaders(),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || `Failed to delete user: ${response.statusText}`);
      }

      return result;
    } catch (error) {
      console.error('Error deleting user:', error);
      throw error;
    }
  }
}

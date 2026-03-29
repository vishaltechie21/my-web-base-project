export type UserRole = 'administrator' | 'organization' | 'manager' | 'agent' | 'channel_partner';

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  organizationId?: string | null;
  permissions: string[];
}

export interface AuthResponse {
  success: boolean;
  token: string;
  user: UserProfile;
}

export interface ErrorResponse {
  success: boolean;
  error: string;
}

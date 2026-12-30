export type SystemRole = 'administrator' | 'organization' | 'user';

export type AccountClass = 'internal' | 'channel_partner' | 'independent_agent';

export type PermissionScope = 'own' | 'team' | 'organization' | 'global';

export type PermissionEffect = 'allow' | 'deny';

export type OrgAuthMode = 'legacy_only' | 'shadow' | 'dual' | 'new_only';

export interface AuthContext {
  userId: string;
  userRole: string;
  systemRole: SystemRole | null;
  accountClass: AccountClass;
  organizationId: string | null;
  designationId: string | null;
  managerId: string | null;
  legacyRole: string;
  permissions: string[];
  features: string[];
  /** Switched off for the whole organization by the administrator. */
  blockedPermissions?: string[] | null;
  isApproved: boolean | null;
}

export interface ResourceRef {
  type: string;
  id: string;
  organizationId?: string | null;
  assignedTo?: string | null;
}

export interface EffectivePermission {
  key: string;
  legacyKey: string | null;
  allowed: boolean;
  scope: PermissionScope | null;
  effect: PermissionEffect;
}

export interface ParityMismatch {
  userId: string;
  legacyPermission: string;
  legacyResult: boolean;
  newResult: boolean;
  permissionKey?: string;
}

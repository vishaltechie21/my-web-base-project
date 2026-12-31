/** Staff logins of a module: `/api/<module>/staff`. */
import { createApiClient, toQueryString } from './apiClient';

export interface StaffRole {
  key: string;
  label: string;
  /** What the person can do, in one short line. */
  description?: string;
}

export interface StaffMember {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  status: string;
  role: string;
  role_label: string;
  created_at: string | null;
}

export interface StaffQuery {
  page?: number;
  limit?: number;
  search?: string;
  role?: string;
  status?: string;
}

export interface CreateStaffPayload {
  name: string;
  email: string;
  phone: string;
  password: string;
  role: string;
}

export interface UpdateStaffPayload {
  name?: string;
  phone?: string;
  role?: string;
  status?: 'active' | 'inactive';
}

export function createStaffApi(module: 'hospital' | 'factory') {
  const { request, requestEnvelope, send } = createApiClient(module);
  return {
    module,
    roles: () => request<StaffRole[]>('/staff/roles'),
    list: async (query: StaffQuery) => {
      const { data = [], total = 0 } = await requestEnvelope<StaffMember[]>(`/staff${toQueryString(query)}`);
      return { data, total };
    },
    /** `extra` is what one module adds to a login, such as the profile of a doctor. */
    create: (body: CreateStaffPayload, extra: object = {}) => send<StaffMember>('POST', '/staff', { ...body, ...extra }),
    update: (id: string, body: UpdateStaffPayload) => send<StaffMember>('PUT', `/staff/${id}`, body),
    resetPassword: (id: string, password: string) => send<{ id: string }>('POST', `/staff/${id}/password`, { password }),
  };
}

export type StaffApi = ReturnType<typeof createStaffApi>;

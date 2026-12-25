/** Hospital staff logins. Uses the transport helpers of `hospitalApi.ts`. */
import { get, getPaged, post, put, toQueryString } from './hospitalApi';
import type { HmsDoctor } from '@hospital/types';

export interface HospitalStaffRole {
  key: string;
  label: string;
}

export interface HospitalStaffMember {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  status: string;
  role: string;
  role_label: string;
  created_at: string | null;
}

export interface HospitalStaffQuery {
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
  /** Clinical profile, for the doctor role only. */
  doctor?: Partial<HmsDoctor>;
}

export interface UpdateStaffPayload {
  name?: string;
  phone?: string;
  role?: string;
  status?: 'active' | 'inactive';
}

export const hospitalStaffApi = {
  roles: () => get<HospitalStaffRole[]>('/staff/roles'),
  list: (query?: HospitalStaffQuery) =>
    getPaged<HospitalStaffMember>(`/staff${toQueryString(query as Record<string, unknown>)}`),
  create: (body: CreateStaffPayload) => post<HospitalStaffMember>('/staff', body),
  update: (id: string, body: UpdateStaffPayload) => put<HospitalStaffMember>(`/staff/${id}`, body),
  resetPassword: (id: string, password: string) =>
    post<{ id: string }>(`/staff/${id}/password`, { password }),
};

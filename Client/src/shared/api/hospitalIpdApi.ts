/**
 * Hospital Management — IPD (in-patient department) API client.
 *
 * A sibling of `hospitalApi.ts` rather than part of it: the IPD module is
 * self-contained, and splitting it keeps that already-long file from growing
 * another third. The transport helpers — auth headers, the { success, data }
 * envelope, the dual-shape pagination reader — are imported from there, so
 * there is exactly one of each in the app.
 */
import { del, get, getPaged, post, put, toQueryString } from './hospitalApi';
import type {
  HmsAdmission,
  HmsAdmissionListQuery,
  HmsBed,
  HmsBedListQuery,
  HmsIpdSummary,
  HmsWard,
  HmsWardListQuery,
} from '@hospital/ipd/types';

const IPD = '/ipd';

export const hospitalWardApi = {
  list: (query?: HmsWardListQuery) =>
    getPaged<HmsWard>(`${IPD}/wards${toQueryString(query as Record<string, unknown>)}`),
  getById: (id: string) => get<HmsWard>(`${IPD}/wards/${id}`),
  create: (body: Partial<HmsWard>) => post<HmsWard>(`${IPD}/wards`, body),
  update: (id: string, body: Partial<HmsWard>) => put<HmsWard>(`${IPD}/wards/${id}`, body),
  /** Soft delete. The server answers 409 while any bed in the ward is occupied. */
  remove: (id: string) => del<{ id: string }>(`${IPD}/wards/${id}`),
};

export const hospitalBedApi = {
  list: (query?: HmsBedListQuery) =>
    getPaged<HmsBed>(`${IPD}/beds${toQueryString(query as Record<string, unknown>)}`),
  getById: (id: string) => get<HmsBed>(`${IPD}/beds/${id}`),
  create: (body: Partial<HmsBed>) => post<HmsBed>(`${IPD}/beds`, body),
  update: (id: string, body: Partial<HmsBed>) => put<HmsBed>(`${IPD}/beds/${id}`, body),
  /** Soft delete. The server answers 409 while the bed is occupied. */
  remove: (id: string) => del<{ id: string }>(`${IPD}/beds/${id}`),
};

export const hospitalAdmissionApi = {
  list: (query?: HmsAdmissionListQuery) =>
    getPaged<HmsAdmission>(`${IPD}/admissions${toQueryString(query as Record<string, unknown>)}`),
  /** Includes the bed-move history. */
  getById: (id: string) => get<HmsAdmission>(`${IPD}/admissions/${id}`),
  create: (body: Partial<HmsAdmission>) => post<HmsAdmission>(`${IPD}/admissions`, body),

  // Admissions are not edited or deleted: they are moved and closed. These
  // are deliberately absent from the CRUD shape so no screen offers them.
  assignBed: (id: string, bedId: string) =>
    post<HmsAdmission>(`${IPD}/admissions/${id}/assign-bed`, { bed_id: bedId }),
  transfer: (id: string, body: { to_bed_id: string; reason?: string }) =>
    post<HmsAdmission>(`${IPD}/admissions/${id}/transfer`, body),
  discharge: (
    id: string,
    body: { discharged_at?: string; status?: string; discharge_notes?: string; diagnosis?: string }
  ) => post<HmsAdmission>(`${IPD}/admissions/${id}/discharge`, body),
};

export const hospitalIpdApi = {
  summary: () => get<HmsIpdSummary>(`${IPD}/summary`),
};

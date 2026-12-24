import { API_BASE_URL, getAuthHeaders } from '@core/http/api';
import type {
  HmsAppointment,
  HmsDashboardStats,
  HmsDepartment,
  HmsDoctor,
  HmsDoctorAvailability,
  HmsInventoryBatch,
  HmsInventoryItem,
  HmsInvoice,
  HmsLabOrder,
  HmsLabTest,
  HmsListQuery,
  HmsPaginatedResult,
  HmsPatient,
  HmsPatientContact,
  HmsPayment,
  HmsPrescription,
  HmsRevenueSummary,
  HmsSlot,
  HmsStockMovement,
} from '@hospital/types';

const BASE = `${API_BASE_URL}/api/hospital`;

interface ApiEnvelope<T> {
  success: boolean;
  data?: T;
  error?: string;
}

function toQueryString(query?: HmsListQuery): string {
  if (!query) return '';
  const params = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      params.append(key, String(value));
    }
  });
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

/**
 * Single place where hospital API calls are made, so auth headers, the
 * { success, data, error } envelope and error surfacing stay consistent.
 */
async function request<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const response = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { ...getAuthHeaders(), ...(init.headers || {}) },
  });

  let payload: ApiEnvelope<T> | null = null;
  try {
    payload = (await response.json()) as ApiEnvelope<T>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success) {
    const message =
      payload?.error || `Request failed (${response.status} ${response.statusText})`;
    throw new Error(message);
  }

  return payload.data as T;
}

const get = <T>(path: string) => request<T>(path);
const post = <T>(path: string, body?: unknown) =>
  request<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });
const put = <T>(path: string, body?: unknown) =>
  request<T>(path, { method: 'PUT', body: body === undefined ? undefined : JSON.stringify(body) });
const del = <T>(path: string) => request<T>(path, { method: 'DELETE' });

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------
export const hospitalDashboardApi = {
  stats: () => get<HmsDashboardStats>('/dashboard/stats'),
};

// ---------------------------------------------------------------------------
// Patients
// ---------------------------------------------------------------------------
export interface PatientHistory {
  appointments: HmsAppointment[];
  prescriptions: HmsPrescription[];
  lab_orders: HmsLabOrder[];
  invoices: HmsInvoice[];
}

export const hospitalPatientApi = {
  list: (query?: HmsListQuery) =>
    get<HmsPaginatedResult<HmsPatient>>(`/patients${toQueryString(query)}`),
  getById: (id: string) => get<HmsPatient>(`/patients/${id}`),
  create: (body: Partial<HmsPatient>) => post<HmsPatient>('/patients', body),
  update: (id: string, body: Partial<HmsPatient>) => put<HmsPatient>(`/patients/${id}`, body),
  remove: (id: string) => del<{ id: string }>(`/patients/${id}`),
  history: (id: string) => get<PatientHistory>(`/patients/${id}/history`),
  addContact: (id: string, body: Partial<HmsPatientContact>) =>
    post<HmsPatientContact>(`/patients/${id}/contacts`, body),
  updateContact: (contactId: string, body: Partial<HmsPatientContact>) =>
    put<HmsPatientContact>(`/patients/contacts/${contactId}`, body),
  removeContact: (contactId: string) => del<{ id: string }>(`/patients/contacts/${contactId}`),
};

// ---------------------------------------------------------------------------
// Appointments
// ---------------------------------------------------------------------------
export type AppointmentStatusAction = 'check_in' | 'start' | 'complete' | 'no_show';

export const hospitalAppointmentApi = {
  list: (query?: HmsListQuery) =>
    get<HmsPaginatedResult<HmsAppointment>>(`/appointments${toQueryString(query)}`),
  today: (query?: HmsListQuery) =>
    get<HmsPaginatedResult<HmsAppointment>>(`/appointments/today${toQueryString(query)}`),
  getById: (id: string) => get<HmsAppointment>(`/appointments/${id}`),
  create: (body: Partial<HmsAppointment>) => post<HmsAppointment>('/appointments', body),
  update: (id: string, body: Partial<HmsAppointment>) =>
    put<HmsAppointment>(`/appointments/${id}`, body),
  setStatus: (id: string, action: AppointmentStatusAction) =>
    post<HmsAppointment>(`/appointments/${id}/status`, { action }),
  reschedule: (id: string, body: { scheduled_at: string; reason?: string }) =>
    post<HmsAppointment>(`/appointments/${id}/reschedule`, body),
  cancel: (id: string, cancellation_reason?: string) =>
    post<HmsAppointment>(`/appointments/${id}/cancel`, { cancellation_reason }),
};

// ---------------------------------------------------------------------------
// Doctors + departments
// ---------------------------------------------------------------------------
export const hospitalDoctorApi = {
  list: (query?: HmsListQuery) =>
    get<HmsPaginatedResult<HmsDoctor>>(`/doctors${toQueryString(query)}`),
  getById: (id: string) => get<HmsDoctor>(`/doctors/${id}`),
  create: (body: Partial<HmsDoctor>) => post<HmsDoctor>('/doctors', body),
  update: (id: string, body: Partial<HmsDoctor>) => put<HmsDoctor>(`/doctors/${id}`, body),
  remove: (id: string) => del<{ id: string }>(`/doctors/${id}`),
  availability: (id: string, query?: HmsListQuery) =>
    get<HmsDoctorAvailability[]>(`/doctors/${id}/availability${toQueryString(query)}`),
  addAvailability: (id: string, body: Partial<HmsDoctorAvailability>) =>
    post<HmsDoctorAvailability>(`/doctors/${id}/availability`, body),
  updateAvailability: (availId: string, body: Partial<HmsDoctorAvailability>) =>
    put<HmsDoctorAvailability>(`/doctors/availability/${availId}`, body),
  removeAvailability: (availId: string) =>
    del<{ id: string }>(`/doctors/availability/${availId}`),
  slots: (id: string, date: string) => get<HmsSlot[]>(`/doctors/${id}/slots?date=${date}`),
};

export const hospitalDepartmentApi = {
  list: (query?: HmsListQuery) =>
    get<HmsPaginatedResult<HmsDepartment>>(`/departments${toQueryString(query)}`),
  getById: (id: string) => get<HmsDepartment>(`/departments/${id}`),
  create: (body: Partial<HmsDepartment>) => post<HmsDepartment>('/departments', body),
  update: (id: string, body: Partial<HmsDepartment>) =>
    put<HmsDepartment>(`/departments/${id}`, body),
  remove: (id: string) => del<{ id: string }>(`/departments/${id}`),
};

// ---------------------------------------------------------------------------
// Prescriptions
// ---------------------------------------------------------------------------
export const hospitalPrescriptionApi = {
  list: (query?: HmsListQuery) =>
    get<HmsPaginatedResult<HmsPrescription>>(`/prescriptions${toQueryString(query)}`),
  getById: (id: string) => get<HmsPrescription>(`/prescriptions/${id}`),
  create: (body: Partial<HmsPrescription>) => post<HmsPrescription>('/prescriptions', body),
  update: (id: string, body: Partial<HmsPrescription>) =>
    put<HmsPrescription>(`/prescriptions/${id}`, body),
  setStatus: (id: string, status: string) =>
    post<HmsPrescription>(`/prescriptions/${id}/status`, { status }),
  followUps: (query?: HmsListQuery) =>
    get<HmsPaginatedResult<HmsPrescription>>(`/prescriptions/follow-ups${toQueryString(query)}`),
};

// ---------------------------------------------------------------------------
// Laboratory
// ---------------------------------------------------------------------------
export const hospitalLabApi = {
  listTests: (query?: HmsListQuery) =>
    get<HmsPaginatedResult<HmsLabTest>>(`/lab/tests${toQueryString(query)}`),
  createTest: (body: Partial<HmsLabTest>) => post<HmsLabTest>('/lab/tests', body),
  updateTest: (id: string, body: Partial<HmsLabTest>) => put<HmsLabTest>(`/lab/tests/${id}`, body),
  removeTest: (id: string) => del<{ id: string }>(`/lab/tests/${id}`),

  listOrders: (query?: HmsListQuery) =>
    get<HmsPaginatedResult<HmsLabOrder>>(`/lab/orders${toQueryString(query)}`),
  worklist: (query?: HmsListQuery) =>
    get<HmsPaginatedResult<HmsLabOrder>>(`/lab/orders/worklist${toQueryString(query)}`),
  getOrder: (id: string) => get<HmsLabOrder>(`/lab/orders/${id}`),
  createOrder: (body: Partial<HmsLabOrder>) => post<HmsLabOrder>('/lab/orders', body),
  setOrderStatus: (id: string, status: string) =>
    post<HmsLabOrder>(`/lab/orders/${id}/status`, { status }),
  enterResult: (itemId: string, body: Record<string, unknown>) =>
    put<HmsLabOrder>(`/lab/orders/items/${itemId}/result`, body),
};

// ---------------------------------------------------------------------------
// Pharmacy
// ---------------------------------------------------------------------------
export interface DispenseRequest {
  patient_id?: string;
  prescription_id?: string;
  items: Array<{ item_id: string; quantity: number }>;
}

export const hospitalPharmacyApi = {
  listItems: (query?: HmsListQuery) =>
    get<HmsPaginatedResult<HmsInventoryItem>>(`/pharmacy/items${toQueryString(query)}`),
  getItem: (id: string) => get<HmsInventoryItem>(`/pharmacy/items/${id}`),
  createItem: (body: Partial<HmsInventoryItem>) =>
    post<HmsInventoryItem>('/pharmacy/items', body),
  updateItem: (id: string, body: Partial<HmsInventoryItem>) =>
    put<HmsInventoryItem>(`/pharmacy/items/${id}`, body),
  removeItem: (id: string) => del<{ id: string }>(`/pharmacy/items/${id}`),
  lowStock: (query?: HmsListQuery) =>
    get<HmsPaginatedResult<HmsInventoryItem>>(`/pharmacy/items/low-stock${toQueryString(query)}`),
  expiring: (days = 90) =>
    get<HmsPaginatedResult<HmsInventoryBatch>>(`/pharmacy/batches/expiring?days=${days}`),
  receiveStock: (body: Partial<HmsInventoryBatch>) =>
    post<HmsInventoryBatch>('/pharmacy/batches', body),
  dispense: (body: DispenseRequest) => post<HmsStockMovement[]>('/pharmacy/dispense', body),
  adjustStock: (body: Record<string, unknown>) =>
    post<HmsStockMovement>('/pharmacy/stock-adjust', body),
  movements: (query?: HmsListQuery) =>
    get<HmsPaginatedResult<HmsStockMovement>>(`/pharmacy/movements${toQueryString(query)}`),
};

// ---------------------------------------------------------------------------
// Billing
// ---------------------------------------------------------------------------
export const hospitalBillingApi = {
  listInvoices: (query?: HmsListQuery) =>
    get<HmsPaginatedResult<HmsInvoice>>(`/billing/invoices${toQueryString(query)}`),
  outstanding: (query?: HmsListQuery) =>
    get<HmsPaginatedResult<HmsInvoice>>(`/billing/invoices/outstanding${toQueryString(query)}`),
  getInvoice: (id: string) => get<HmsInvoice>(`/billing/invoices/${id}`),
  createInvoice: (body: Partial<HmsInvoice>) => post<HmsInvoice>('/billing/invoices', body),
  updateInvoice: (id: string, body: Partial<HmsInvoice>) =>
    put<HmsInvoice>(`/billing/invoices/${id}`, body),
  cancelInvoice: (id: string, cancelled_reason?: string) =>
    post<HmsInvoice>(`/billing/invoices/${id}/cancel`, { cancelled_reason }),
  addPayment: (id: string, body: Partial<HmsPayment>) =>
    post<HmsPayment>(`/billing/invoices/${id}/payments`, body),
  refund: (id: string, body: Partial<HmsPayment>) =>
    post<HmsPayment>(`/billing/invoices/${id}/refund`, body),
  summary: (query?: HmsListQuery) =>
    get<HmsRevenueSummary>(`/billing/summary${toQueryString(query)}`),
};

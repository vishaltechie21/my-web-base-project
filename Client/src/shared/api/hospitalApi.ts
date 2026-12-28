import { API_BASE_URL, getAuthHeaders } from '@core/http/api';
import { fetchWithRetry } from '@core/http/fetchWithRetry';
import type {
  HmsAppointment,
  HmsCounterItem,
  HmsCounterSale,
  HmsDashboardStats,
  HmsDepartment,
  HmsDispenseResult,
  HmsDoctor,
  HmsDoctorAvailability,
  HmsDrugRegisterRow,
  HmsInventoryBatch,
  HmsInventoryItem,
  HmsPrescribableMedicine,
  HmsInvoice,
  HmsLabOrder,
  HmsLabParameter,
  HmsLabPriority,
  HmsLabSignatory,
  HmsLabTest,
  HmsLabWorklistSummary,
  HmsLabCriticalMethod,
  HmsListQuery,
  HmsPaginatedResult,
  HmsPatient,
  HmsPatientContact,
  HmsPayment,
  HmsPrescription,
  HmsRevenueSummary,
  HmsPurchase,
  HmsSalesReport,
  HmsSupplier,
  HmsSupplierLedger,
  HmsSlot,
  HmsStockMovement,
} from '@hospital/types';

const BASE = `${API_BASE_URL}/api/hospital`;

interface ApiEnvelope<T> {
  success: boolean;
  data?: T;
  error?: string;
  // Pagination rides alongside `data`, not inside it — that is the shape the
  // hospital controllers send. Optional because only list endpoints set them.
  total?: number;
  page?: number;
  limit?: number;
  totalPages?: number;
}

// Exported so sibling hospital API modules (IPD and anything added later)
// reuse this one query-string builder instead of each writing its own. The
// union keeps every existing HmsListQuery call site compiling: a TypeScript
// interface has no implicit index signature, so it is not assignable to
// Record<string, unknown> on its own.
export function toQueryString(query?: HmsListQuery | Record<string, unknown>): string {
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
 *
 * Returns the WHOLE envelope. List endpoints send their pagination as
 * siblings of `data` (see any hospital controller's res.json), so a helper
 * that returned `payload.data` alone silently dropped `total`, `page` and
 * `totalPages` — and because the old one cast the array to
 * HmsPaginatedResult<T>, the compiler never saw the mismatch. Every hospital
 * list screen rendered 0 rows out of a perfectly good response.
 */
async function requestEnvelope<T>(
  path: string,
  init: RequestInit = {},
): Promise<ApiEnvelope<T>> {
  const response = await fetchWithRetry(`${BASE}${path}`, {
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

  return payload;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  return (await requestEnvelope<T>(path, init)).data as T;
}

/**
 * A list endpoint, assembled back into the shape the screens expect.
 *
 * This tolerates BOTH envelope shapes this module's controllers use:
 *
 *   sibling: { success, data: [...], total, page, limit, totalPages }
 *   nested:  { success, data: { data: [...], total, page, limit, totalPages } }
 *
 * Patients sends the first; prescriptions, doctors, pharmacy, lab, billing and
 * appointments send the second. Reading only one shape breaks the other half of
 * the module, and it does not fail quietly: a nested payload read as a sibling
 * hands the screen an object where it expects an array, which crashes on
 * `.map` into the error boundary rather than showing an empty table. So detect
 * the shape rather than assume it, and a controller written either way works.
 *
 * Anything the server leaves out is derived rather than defaulted to zero: a
 * missing `total` with rows present would otherwise render an empty table.
 */
export async function getPaged<T>(path: string): Promise<HmsPaginatedResult<T>> {
  type PageFields = {
    data?: unknown;
    total?: number;
    page?: number;
    limit?: number;
    totalPages?: number;
  };

  const payload = await requestEnvelope<unknown>(path);
  const body = payload.data;

  const isNested =
    !Array.isArray(body) &&
    typeof body === 'object' &&
    body !== null &&
    Array.isArray((body as PageFields).data);

  const source: PageFields = isNested ? (body as PageFields) : (payload as PageFields);

  const data = (Array.isArray(source.data) ? source.data : []) as T[];
  const total = source.total ?? data.length;
  const limit = source.limit || data.length || 1;

  return {
    data,
    total,
    page: source.page ?? 1,
    limit,
    totalPages: source.totalPages ?? Math.max(1, Math.ceil(total / limit)),
  };
}

export const get = <T>(path: string) => request<T>(path);
export const post = <T>(path: string, body?: unknown) =>
  request<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });
export const put = <T>(path: string, body?: unknown) =>
  request<T>(path, { method: 'PUT', body: body === undefined ? undefined : JSON.stringify(body) });
export const del = <T>(path: string) => request<T>(path, { method: 'DELETE' });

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
    getPaged<HmsPatient>(`/patients${toQueryString(query)}`),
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
    getPaged<HmsAppointment>(`/appointments${toQueryString(query)}`),
  today: (query?: HmsListQuery) =>
    getPaged<HmsAppointment>(`/appointments/today${toQueryString(query)}`),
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
    getPaged<HmsDoctor>(`/doctors${toQueryString(query)}`),
  getById: (id: string) => get<HmsDoctor>(`/doctors/${id}`),
  /** The signed-in user's own clinical profile, or null if they are not a doctor. */
  me: () => get<HmsDoctor | null>('/doctors/me'),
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
    getPaged<HmsDepartment>(`/departments${toQueryString(query)}`),
  getById: (id: string) => get<HmsDepartment>(`/departments/${id}`),
  create: (body: Partial<HmsDepartment>) => post<HmsDepartment>('/departments', body),
  update: (id: string, body: Partial<HmsDepartment>) =>
    put<HmsDepartment>(`/departments/${id}`, body),
  remove: (id: string) => del<{ id: string }>(`/departments/${id}`),
};

// ---------------------------------------------------------------------------
// Prescriptions
// ---------------------------------------------------------------------------
export interface UsedTerm {
  name: string;
  uses: number;
}

export const hospitalPrescriptionApi = {
  /** Words already written in this hospital's prescriptions, most used first. */
  usedTerms: () =>
    get<Record<'diagnosis' | 'condition' | 'symptoms', UsedTerm[]>>('/prescriptions/terms'),
  list: (query?: HmsListQuery) =>
    getPaged<HmsPrescription>(`/prescriptions${toQueryString(query)}`),
  getById: (id: string) => get<HmsPrescription>(`/prescriptions/${id}`),
  create: (body: Partial<HmsPrescription>) => post<HmsPrescription>('/prescriptions', body),
  update: (id: string, body: Partial<HmsPrescription>) =>
    put<HmsPrescription>(`/prescriptions/${id}`, body),
  setStatus: (id: string, status: string) =>
    post<HmsPrescription>(`/prescriptions/${id}/status`, { status }),
  followUps: (query?: HmsListQuery) =>
    getPaged<HmsPrescription>(`/prescriptions/follow-ups${toQueryString(query)}`),
};

// ---------------------------------------------------------------------------
// Laboratory
// ---------------------------------------------------------------------------
export interface NewLabOrder {
  /** Made once per order, so a retry after a lost reply gives back the same order. */
  client_ref?: string;
  patient_id: string;
  doctor_id?: string | null;
  appointment_id?: string | null;
  prescription_id?: string | null;
  priority?: HmsLabPriority;
  notes?: string | null;
  discount_percent?: number;
  test_ids: string[];
}

/** A test from the ready list. A package lists its tests by name. */
export type ReadyLabTest = Pick<HmsLabTest, 'name' | 'code' | 'category' | 'turnaround_hours'> &
  Partial<Pick<HmsLabTest, 'sample_type' | 'method' | 'description'>> & {
    parameters?: Array<Omit<HmsLabParameter, 'id'>>;
    tests?: string[];
  };

export const hospitalLabApi = {
  /** The whole catalogue, without the values of each test. */
  listTests: () => getPaged<HmsLabTest>('/lab/tests?limit=1000'),
  getTest: (id: string) => get<HmsLabTest>(`/lab/tests/${id}`),
  createTest: (body: Partial<HmsLabTest>) => post<HmsLabTest>('/lab/tests', body),
  updateTest: (id: string, body: Partial<HmsLabTest>) => put<HmsLabTest>(`/lab/tests/${id}`, body),
  addReadyTests: (tests: ReadyLabTest[]) => post<{ added: number }>('/lab/tests/ready', { tests }),

  listOrders: (query?: HmsListQuery) =>
    getPaged<HmsLabOrder>(`/lab/orders${toQueryString(query)}`),
  worklist: () => get<HmsLabOrder[]>('/lab/orders/worklist'),
  summary: () => get<HmsLabWorklistSummary>('/lab/summary'),
  getOrder: (id: string) => get<HmsLabOrder>(`/lab/orders/${id}`),
  createOrder: (body: NewLabOrder) => post<HmsLabOrder>('/lab/orders', body),
  collectSample: (id: string, collected_at?: string) =>
    post<HmsLabOrder>(`/lab/orders/${id}/sample`, { collected_at }),
  rejectSample: (id: string, reason: string) =>
    post<HmsLabOrder>(`/lab/orders/${id}/sample/reject`, { reason }),
  cancelOrder: (id: string, reason: string) => post<HmsLabOrder>(`/lab/orders/${id}/cancel`, { reason }),

  saveResults: (
    id: string,
    items: Array<{ id: string; values: Record<string, string>; notes: string }>,
    reason?: string,
  ) => put<HmsLabOrder>(`/lab/orders/${id}/results`, { items, ...(reason ? { reason } : {}) }),
  addCriticalLog: (
    id: string,
    body: {
      lab_order_item_id?: string | null;
      parameter_name: string;
      value: string;
      flag: 'LL' | 'HH';
      informed_to: string;
      method: HmsLabCriticalMethod;
      informed_at?: string;
      notes?: string;
    },
  ) => post<HmsLabOrder>(`/lab/orders/${id}/critical-logs`, body),
  approve: (id: string) => post<HmsLabOrder>(`/lab/orders/${id}/approve`, {}),
  reopen: (id: string, reason: string) => post<HmsLabOrder>(`/lab/orders/${id}/reopen`, { reason }),
  getSignatory: () =>
    get<{ saved: HmsLabSignatory | null; suggested: HmsLabSignatory }>('/lab/signatory'),
  saveSignatory: (body: HmsLabSignatory) => put<HmsLabSignatory>('/lab/signatory', body),
};

// ---------------------------------------------------------------------------
// Pharmacy
// ---------------------------------------------------------------------------
export interface DispenseRequest {
  patient_id?: string;
  prescription_id?: string;
  items: Array<{ item_id: string; quantity: number }>;
}

/** Matches the most rows the server returns at once for stock lists. */
const STOCK_PAGE = 1000;

/** Reads a whole list. The first page says how many more there are. */
async function everyPage<T>(load: (page: number) => Promise<HmsPaginatedResult<T>>): Promise<T[]> {
  const first = await load(1);
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, (first.totalPages ?? 1) - 1) }, (_, index) => load(index + 2)),
  );
  return [first, ...rest].flatMap((result) => result.data ?? []);
}

export const hospitalPharmacyApi = {
  listMedicines: () => get<HmsPrescribableMedicine[]>('/pharmacy/medicines'),
  listItems: (query?: HmsListQuery) =>
    getPaged<HmsInventoryItem>(`/pharmacy/items${toQueryString(query)}`),
  /** Every item in the master, for pickers. */
  allItems: () =>
    everyPage((page) => hospitalPharmacyApi.listItems({ page, limit: STOCK_PAGE, sortBy: 'name', sortOrder: 'asc' })),
  getItem: (id: string) => get<HmsInventoryItem>(`/pharmacy/items/${id}`),
  createItem: (body: Partial<HmsInventoryItem>) =>
    post<HmsInventoryItem>('/pharmacy/items', body),
  updateItem: (id: string, body: Partial<HmsInventoryItem>) =>
    put<HmsInventoryItem>(`/pharmacy/items/${id}`, body),
  removeItem: (id: string) => del<{ id: string }>(`/pharmacy/items/${id}`),
  lowStock: (query?: HmsListQuery) =>
    getPaged<HmsInventoryItem>(`/pharmacy/items/low-stock${toQueryString(query)}`),
  expiring: (days = 90) =>
    getPaged<HmsInventoryBatch>(`/pharmacy/batches/expiring?days=${days}&limit=${STOCK_PAGE}`),
  receiveStock: (body: Partial<HmsInventoryBatch> & { quantity?: number; confirm_below_cost?: boolean }) =>
    post<HmsInventoryBatch>('/pharmacy/batches', body),
  dispense: (body: DispenseRequest) => post<HmsDispenseResult>('/pharmacy/dispense', body),
  adjustStock: (body: Record<string, unknown>) =>
    post<HmsStockMovement>('/pharmacy/stock-adjust', body),
  movements: (query?: HmsListQuery) =>
    getPaged<HmsStockMovement>(`/pharmacy/movements${toQueryString(query)}`),

  counterCatalog: () => get<HmsCounterItem[]>('/pharmacy/counter/catalog'),
  sell: (body: HmsCounterSale) => post<HmsInvoice>('/pharmacy/counter/sales', body),
  counterSales: (query?: HmsListQuery) =>
    get<HmsPaginatedResult<HmsInvoice>>(`/pharmacy/counter/sales${toQueryString(query)}`),
  counterSale: (id: string) => get<HmsInvoice>(`/pharmacy/counter/sales/${id}`),
  voidSale: (id: string, reason: string) =>
    post<HmsInvoice>(`/pharmacy/counter/sales/${id}/void`, { reason }),
  suppliers: () => get<HmsSupplier[]>('/pharmacy/suppliers'),
  createSupplier: (body: Record<string, unknown>) => post<HmsSupplier>('/pharmacy/suppliers', body),
  updateSupplier: (id: string, body: Record<string, unknown>) =>
    put<HmsSupplier>(`/pharmacy/suppliers/${id}`, body),
  supplierLedger: (id: string) => get<HmsSupplierLedger>(`/pharmacy/suppliers/${id}/ledger`),
  paySupplier: (id: string, body: Record<string, unknown>) =>
    post<unknown>(`/pharmacy/suppliers/${id}/payments`, body),
  purchases: (query?: HmsListQuery) =>
    get<HmsPaginatedResult<HmsPurchase>>(`/pharmacy/purchases${toQueryString(query)}`),
  purchase: (id: string) => get<HmsPurchase>(`/pharmacy/purchases/${id}`),
  savePurchase: (body: Record<string, unknown>) => post<HmsPurchase>('/pharmacy/purchases', body),
  drugRegister: (query: { from: string; to: string; schedule: string }) =>
    get<HmsDrugRegisterRow[]>(`/pharmacy/drug-register${toQueryString(query)}`),
};

// ---------------------------------------------------------------------------
// Billing
// ---------------------------------------------------------------------------
export const hospitalBillingApi = {
  listInvoices: (query?: HmsListQuery) =>
    getPaged<HmsInvoice>(`/billing/invoices${toQueryString(query)}`),
  /** Every unpaid bill, oldest first. */
  outstanding: () =>
    everyPage((page) => getPaged<HmsInvoice>(`/billing/invoices/outstanding${toQueryString({ page, limit: STOCK_PAGE })}`)),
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
  salesReport: (query: { from: string; to: string }) =>
    get<HmsSalesReport>(`/billing/reports/sales${toQueryString(query)}`),
};

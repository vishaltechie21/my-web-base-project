/**
 * Hospital Management (HMS) client types.
 *
 * Mirrors Server/src/types/hospital.ts. This project keeps client and server
 * types side by side (see Client/src/shared/types vs Server/src/types) rather
 * than sharing a package, so these two files must be changed together.
 */

export type HmsGender = 'male' | 'female' | 'other' | 'unknown';

export type HmsAppointmentStatus =
  | 'scheduled'
  | 'confirmed'
  | 'checked_in'
  | 'in_consultation'
  | 'completed'
  | 'cancelled'
  | 'no_show';

export type HmsAvailabilityType = 'recurring' | 'slot' | 'leave';
export type HmsAvailabilityStatus = 'available' | 'booked' | 'blocked' | 'cancelled';
export type HmsPrescriptionStatus = 'draft' | 'active' | 'completed' | 'cancelled';
export type HmsLabOrderStatus =
  | 'ordered'
  | 'sample_collected'
  | 'in_progress'
  | 'completed'
  | 'cancelled';
export type HmsPaymentStatus = 'unpaid' | 'partial' | 'paid' | 'refunded' | 'cancelled';
export type HmsStockStatus = 'in_stock' | 'low_stock' | 'out_of_stock' | 'expired';
export type HmsMovementType =
  | 'purchase'
  | 'dispense'
  | 'return'
  | 'adjustment'
  | 'expiry_writeoff'
  | 'transfer';
export type HmsConsultationMode = 'opd' | 'online' | 'both';
export type HmsAppointmentType =
  | 'consultation'
  | 'follow_up'
  | 'emergency'
  | 'procedure'
  | 'teleconsult';
export type HmsInventoryCategory =
  | 'medicine'
  | 'equipment'
  | 'supplies'
  | 'consumables'
  | 'other';
export type HmsEncounterType = 'opd' | 'ipd' | 'lab' | 'pharmacy' | 'procedure' | 'other';
export type HmsInvoiceItemType =
  | 'consultation'
  | 'procedure'
  | 'lab_test'
  | 'medicine'
  | 'room'
  | 'service'
  | 'other';
export type HmsPaymentMethod =
  | 'cash'
  | 'card'
  | 'upi'
  | 'netbanking'
  | 'cheque'
  | 'insurance'
  | 'wallet'
  | 'other';
export type HmsLabPriority = 'routine' | 'urgent' | 'stat';

export interface HmsDepartment {
  id: string;
  organization_id: string;
  name: string;
  code: string | null;
  description: string | null;
  phone: string | null;
  location: string | null;
  head_doctor_id: string | null;
  consultation_fee: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  doctor_count?: number;
}

export interface HmsQualification {
  degree: string;
  institution?: string;
  year?: number;
}

export interface HmsDoctor {
  id: string;
  organization_id: string;
  user_id: string;
  department_id: string | null;
  registration_no: string | null;
  specialization: string | null;
  qualifications: HmsQualification[];
  experience_years: number | null;
  consultation_fee: number;
  follow_up_fee: number;
  follow_up_window_days: number;
  default_slot_minutes: number;
  languages: string[];
  bio: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  /** Joined from the shared users table -- doctors are users. */
  user?: { id: string; name: string | null; email: string | null; phone: string | null; profile_image: string | null } | null;
  department?: { id: string; name: string } | null;
}

export interface HmsPatient {
  id: string;
  organization_id: string;
  uhid: string;
  user_id: string | null;
  full_name: string;
  date_of_birth: string | null;
  age_years: number | null;
  gender: HmsGender;
  blood_group: string | null;
  mobile: string;
  alternate_mobile: string | null;
  whatsapp_number: string | null;
  email: string | null;
  address_line: string | null;
  city: string | null;
  district: string | null;
  state: string | null;
  country: string | null;
  postal_code: string | null;
  marital_status: string | null;
  occupation: string | null;
  height_cm: number | null;
  weight_kg: number | null;
  allergies: string | null;
  chronic_conditions: string | null;
  current_medications: string | null;
  previous_surgeries: string | null;
  family_medical_history: string | null;
  insurance_provider: string | null;
  insurance_policy_number: string | null;
  referred_by: string | null;
  registered_by: string | null;
  profile_image_url: string | null;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  /** Derived from date_of_birth at read time -- age is deliberately not stored. */
  computed_age?: number | null;
  contacts?: HmsPatientContact[];
}

export interface HmsPatientContact {
  id: string;
  organization_id: string;
  patient_id: string;
  name: string;
  phone: string;
  relation: string;
  is_primary: boolean;
  address: string | null;
  created_at: string;
  updated_at: string;
}

export interface HmsDoctorAvailability {
  id: string;
  organization_id: string;
  doctor_id: string;
  record_type: HmsAvailabilityType;
  day_of_week: number | null;
  start_date: string | null;
  end_date: string | null;
  start_time: string | null;
  end_time: string | null;
  slot_minutes: number | null;
  consultation_mode: HmsConsultationMode;
  location: string | null;
  status: HmsAvailabilityStatus;
  max_patients: number;
  booked_count: number;
  reason: string | null;
  parent_schedule_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface HmsSlot {
  start_at: string;
  end_at: string;
  slot_minutes: number;
  is_available: boolean;
  consultation_mode: HmsConsultationMode;
  availability_id: string | null;
}

export interface HmsAppointment {
  id: string;
  organization_id: string;
  appointment_no: string;
  patient_id: string;
  doctor_id: string | null;
  department_id: string | null;
  scheduled_at: string;
  duration_minutes: number;
  appointment_type: HmsAppointmentType;
  consultation_mode: 'opd' | 'online';
  status: HmsAppointmentStatus;
  reason: string | null;
  symptoms: string | null;
  weight_kg: number | null;
  blood_pressure: string | null;
  temperature_c: number | null;
  pulse_bpm: number | null;
  consultation_fee: number;
  checked_in_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  cancellation_reason: string | null;
  reschedule_of: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  patient_name?: string | null;
  patient_uhid?: string | null;
  patient_mobile?: string | null;
  doctor_name?: string | null;
  department_name?: string | null;
}

export interface HmsPrescriptionItem {
  id: string;
  organization_id: string;
  prescription_id: string;
  line_no: number;
  inventory_item_id: string | null;
  drug_name: string;
  strength: string | null;
  form: string | null;
  dosage: string | null;
  frequency: string | null;
  route: string | null;
  duration_days: number | null;
  quantity: number | null;
  instructions: string | null;
  is_dispensed: boolean;
  dispensed_quantity?: number;
  remaining_quantity?: number;
  created_at: string;
}

export interface HmsPrescription {
  id: string;
  organization_id: string;
  prescription_no: string;
  patient_id: string;
  doctor_id: string | null;
  appointment_id: string | null;
  prescribed_on: string;
  diagnosis: string | null;
  condition_name: string | null;
  symptoms: string | null;
  advice: string | null;
  instructions: string | null;
  follow_up_days: number | null;
  follow_up_date: string | null;
  status: HmsPrescriptionStatus;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  items?: HmsPrescriptionItem[];
  patient_name?: string | null;
  patient_uhid?: string | null;
  patient_mobile?: string | null;
  patient_allergies?: string | null;
  patient_chronic_conditions?: string | null;
  patient_current_medications?: string | null;
  doctor_name?: string | null;
  doctor_registration_no?: string | null;
  doctor_specialization?: string | null;
  allergy_alerts?: string[];
  is_partially_dispensed?: boolean;
  /** Tests chosen but not ordered yet, as on a draft. */
  lab_test_ids?: string[];
  /** Lab orders raised from this prescription. */
  lab_orders?: Array<{ id: string; order_no: string; status: HmsLabOrderStatus; tests: string[] }>;
  /** Why the chosen tests could not be ordered; the prescription itself is saved. */
  lab_order_error?: string;
}

/** A normal range, for everyone or for one sex and age group. */
export interface HmsLabRange {
  sex?: 'male' | 'female';
  /** Ages are whole units, both ends included: 1 to 12 years. */
  age_unit?: 'days' | 'months' | 'years';
  age_from?: number;
  age_to?: number;
  low?: number;
  high?: number;
  critical_low?: number;
  critical_high?: number;
  /** Printed instead of the numbers, e.g. "Desirable: below 200". */
  text?: string;
}

/** One value a test reports, as set up in the catalogue. */
export interface HmsLabParameter {
  id: string;
  name: string;
  /** Short name used in formulas, e.g. HB. */
  code?: string;
  /** Heading it is printed under. */
  section?: string;
  type: 'number' | 'text' | 'choice';
  unit?: string;
  decimals?: number;
  method?: string;
  formula?: string;
  choices?: string[];
  /** For words: the normal answer. Anything else is marked abnormal. */
  normal?: string;
  ranges: HmsLabRange[];
}

/** A value to fill in, with the one range that fits this patient. */
export interface HmsLabField extends Omit<HmsLabParameter, 'ranges'> {
  limits: HmsLabRange | null;
  /** The range as printed. */
  range?: string;
}

/** Low, high, critically low or high, or abnormal for words. */
export type HmsLabFlag = 'L' | 'H' | 'LL' | 'HH' | 'A';

/** A saved value. It keeps its own unit and range, so old reports never change. */
export interface HmsLabResult {
  id: string;
  name: string;
  section?: string;
  value: string;
  unit?: string;
  range?: string;
  method?: string;
  flag?: HmsLabFlag;
}

export interface HmsLabTest {
  id: string;
  organization_id: string;
  name: string;
  code: string | null;
  category: string | null;
  sample_type: string | null;
  method: string | null;
  description: string | null;
  price: number;
  turnaround_hours: number;
  /** Sent only with a single test, never with the list. */
  parameters?: HmsLabParameter[];
  /** Filled for a package: the tests in it. */
  package_test_ids: string[];
  /** From the ready list; it cannot be ordered until its ranges are checked. */
  needs_review: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export type HmsLabSampleStatus = 'pending' | 'collected' | 'rejected';
export type HmsLabCriticalMethod = 'phone' | 'in_person' | 'whatsapp' | 'sms' | 'other';
export type HmsLabHistoryAction =
  | 'sample_collected'
  | 'sample_rejected'
  | 'results_saved'
  | 'approved'
  | 'reopened'
  | 'cancelled';

export interface HmsLabCriticalLog {
  id: string;
  lab_order_id: string;
  lab_order_item_id: string | null;
  parameter_name: string;
  value: string;
  flag: 'LL' | 'HH';
  informed_to: string;
  method: HmsLabCriticalMethod;
  informed_at: string;
  notes: string | null;
  recorded_by: string | null;
  recorded_by_name?: string | null;
  created_at: string;
}

export interface HmsLabHistoryChange {
  test_name: string;
  field: string;
  from: string | null;
  to: string | null;
}

export interface HmsLabResultHistoryEntry {
  id: string;
  lab_order_id: string;
  lab_order_item_id: string | null;
  action: HmsLabHistoryAction;
  reason: string | null;
  changes: HmsLabHistoryChange[];
  changed_by: string | null;
  changed_by_name?: string | null;
  changed_at: string;
}

export interface HmsLabWorklistSummary {
  today_orders: number;
  pending_reports: number;
  today_collection: number;
  unpaid_bills_count: number;
  unpaid_bills_amount: number;
}

export interface HmsLabOrder {
  id: string;
  organization_id: string;
  order_no: string;
  patient_id: string;
  doctor_id: string | null;
  appointment_id: string | null;
  prescription_id: string | null;
  /** `completed` means approved: the report is locked. */
  status: HmsLabOrderStatus;
  priority: HmsLabPriority;
  ordered_at: string;
  sample_collected_at: string | null;
  sample_status?: HmsLabSampleStatus;
  sample_rejected_at?: string | null;
  sample_rejected_by?: string | null;
  sample_rejection_reason?: string | null;
  results_ready_at: string | null;
  completed_at: string | null;
  report_version: number;
  revision_reason: string | null;
  cancelled_reason: string | null;
  report_token: string;
  total_amount: number;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  items?: HmsLabOrderItem[];
  patient_name?: string | null;
  patient_uhid?: string | null;
  patient_mobile?: string | null;
  patient_gender?: HmsGender | null;
  /** "32 Y", "5 M" or "12 D". */
  patient_age?: string | null;
  doctor_name?: string | null;
  bill?: HmsLabBill | null;
  versions?: HmsLabReportVersion[];
  critical_logs?: HmsLabCriticalLog[];
  history?: HmsLabResultHistoryEntry[];
}

export interface HmsLabOrderItem {
  id: string;
  organization_id: string;
  lab_order_id: string;
  lab_test_id: string | null;
  line_no: number;
  test_name: string;
  package_name: string | null;
  sample_type: string | null;
  method: string | null;
  price: number;
  status: HmsLabOrderStatus;
  results: HmsLabResult[];
  is_abnormal: boolean | null;
  result_notes: string | null;
  resulted_at: string | null;
  resulted_by: string | null;
  created_at: string;
  updated_at: string;
  /** Only while the order is open: what to fill in, and the last approved result. */
  fields?: HmsLabField[];
  previous?: { results: HmsLabResult[]; reported_at: string } | null;
  /** What the lab should know about this test, from its setup. */
  lab_note?: string | null;
}

export interface HmsLabBill {
  id: string;
  invoice_no: string;
  grand_total: number;
  amount_paid: number;
  amount_due: number;
  payment_status: HmsPaymentStatus;
}

export interface HmsLabSignatory {
  name: string;
  qualification: string;
  registration_no: string;
  /** A small picture, as a data URL. */
  signature: string | null;
}

/** One approved version of a report, exactly as it was approved. */
export interface HmsLabReportVersion {
  version_no: number;
  items: Array<
    Pick<HmsLabOrderItem, 'id' | 'test_name' | 'results'> &
      Partial<Pick<HmsLabOrderItem, 'package_name' | 'sample_type' | 'method' | 'result_notes'>>
  >;
  reason: string | null;
  approver_name: string | null;
  approver_qualification: string | null;
  approver_registration_no: string | null;
  approved_at: string;
  signature?: string | null;
}

/** What the QR code on a report shows. */
export interface HmsPublicLabReport {
  hospital: string;
  report_no: string;
  patient: string;
  is_being_revised: boolean;
  version_no: number;
  approved_at: string;
  approver_name: string | null;
  approver_qualification: string | null;
}

/** Which prescription and record-keeping rules a medicine falls under. */
export type HmsDrugSchedule = 'none' | 'H' | 'H1' | 'X';

export interface HmsInventoryItem {
  id: string;
  organization_id: string;
  name: string;
  sku: string | null;
  category: HmsInventoryCategory;
  composition: string | null;
  manufacturer: string | null;
  unit: string;
  units_per_strip: number | null;
  strips_per_box: number | null;
  reorder_level: number;
  hsn_code: string | null;
  gst_rate: number;
  /** Missing until old migration 103 has been run. */
  barcode?: string | null;
  rack_location?: string | null;
  schedule_type?: HmsDrugSchedule;
  is_prescription_required: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  total_quantity?: number;
  batch_count?: number;
  nearest_expiry?: string | null;
  stock_status?: HmsStockStatus;
}

/** The few columns a prescriber needs; no pharmacy access required. */
export type HmsPrescribableMedicine = Pick<
  HmsInventoryItem,
  'id' | 'name' | 'unit' | 'reorder_level'
> & { total_quantity: number };

export interface HmsInventoryBatch {
  id: string;
  organization_id: string;
  item_id: string;
  batch_number: string;
  expiry_date: string | null;
  quantity_on_hand: number;
  cost_price: number;
  mrp: number;
  supplier: string | null;
  received_on: string | null;
  status: HmsStockStatus;
  created_at: string;
  updated_at: string;
  item_name?: string | null;
  /** The number printed on this batch's own barcode stickers. */
  label_no?: number;
  supplier_id?: string | null;
}

export interface HmsStockMovement {
  id: string;
  organization_id: string;
  item_id: string;
  batch_id: string | null;
  batch_number?: string | null;
  movement_type: HmsMovementType;
  quantity: number;
  unit_price: number;
  reference_type: string | null;
  reference_id: string | null;
  patient_id: string | null;
  notes: string | null;
  performed_by: string | null;
  performed_by_name?: string | null;
  patient_name?: string | null;
  reference_label?: string | null;
  created_at: string;
  item_name?: string | null;
}

export interface HmsDispenseAllocation {
  item_id: string;
  item_name: string;
  batch_id: string;
  batch_number: string;
  expiry_date: string | null;
  quantity: number;
  unit_price: number;
  line_value: number;
  movement_id: string;
}

export interface HmsDispenseResult {
  patient_id: string | null;
  prescription_id: string | null;
  allocations: HmsDispenseAllocation[];
  total_quantity: number;
  total_value: number;
  prescription_items_marked: number;
  is_partially_dispensed?: boolean;
  invoice_id?: string | null;
  invoice_no?: string | null;
}

export interface HmsInvoiceItem {
  id: string;
  organization_id: string;
  invoice_id: string;
  line_no: number;
  item_type: HmsInvoiceItemType;
  source_id: string | null;
  description: string;
  quantity: number;
  unit_price: number;
  discount_amount: number;
  gst_rate: number;
  tax_amount: number;
  line_total: number;
  created_at: string;
}

export interface HmsPayment {
  id: string;
  organization_id: string;
  invoice_id: string;
  patient_id: string | null;
  receipt_no: string;
  amount: number;
  payment_method: HmsPaymentMethod;
  reference_no: string | null;
  paid_at: string;
  is_refund: boolean;
  notes: string | null;
  collected_by: string | null;
  created_at: string;
}

export interface HmsInvoice {
  id: string;
  organization_id: string;
  invoice_no: string;
  /** Empty for a counter bill to someone who is not a registered patient. */
  patient_id: string | null;
  customer_name?: string | null;
  customer_mobile?: string | null;
  customer_address?: string | null;
  prescriber_name?: string | null;
  doctor_id: string | null;
  appointment_id: string | null;
  prescription_id: string | null;
  lab_order_id: string | null;
  encounter_type: HmsEncounterType;
  invoice_date: string;
  due_date: string | null;
  subtotal: number;
  discount_percent: number;
  discount_amount: number;
  tax_amount: number;
  round_off: number;
  grand_total: number;
  amount_paid: number;
  /** Generated column -- read only, never send it back. */
  amount_due: number;
  payment_status: HmsPaymentStatus;
  notes: string | null;
  pdf_url: string | null;
  cancelled_at: string | null;
  cancelled_reason: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  items?: HmsInvoiceItem[];
  payments?: HmsPayment[];
  patient_name?: string | null;
  patient_uhid?: string | null;
  patient_mobile?: string | null;
  doctor_name?: string | null;
}

// ---------------------------------------------------------------------------
// Pharmacy counter
// ---------------------------------------------------------------------------

export interface HmsCounterBatch {
  id: string;
  batch_number: string;
  expiry_date: string | null;
  quantity: number;
  mrp: number;
  label_no: number;
}

/** One medicine as the counter needs it: codes, shelf and every batch in stock. */
export type HmsCounterItem = Pick<
  HmsInventoryItem,
  | 'id'
  | 'name'
  | 'composition'
  | 'manufacturer'
  | 'sku'
  | 'is_prescription_required'
  | 'unit'
  | 'units_per_strip'
  | 'gst_rate'
  | 'reorder_level'
> & {
  barcode: string | null;
  rack_location: string | null;
  schedule_type: HmsDrugSchedule;
  /** First to expire first. Expired batches are included. */
  batches: HmsCounterBatch[];
};

export interface HmsCounterSale {
  /** Made once per bill, so sending it twice never sells twice. */
  client_ref: string;
  patient_id?: string;
  doctor_id?: string;
  prescription_id?: string;
  customer_name?: string;
  customer_mobile?: string;
  customer_address?: string;
  prescriber_name?: string;
  discount_percent?: number;
  items: Array<{ item_id: string; batch_id?: string; quantity: number; discount_percent?: number }>;
  payments: Array<{ method: HmsPaymentMethod; amount: number; reference_no?: string }>;
}

export interface HmsSupplier {
  id: string;
  name: string;
  phone: string | null;
  gstin: string | null;
  drug_license_no: string | null;
  address: string | null;
  credit_days: number;
  opening_balance: number;
  is_active: boolean;
  purchased: number;
  returned: number;
  paid: number;
  /** What is still owed to them. */
  balance: number;
  last_bill_date: string | null;
}

export interface HmsPurchaseItem {
  id: string;
  /** Per dispensing unit, like the stock. */
  quantity: number;
  free_quantity: number;
  rate: number;
  mrp: number;
  discount_percent: number;
  gst_rate: number;
  taxable_amount: number;
  tax_amount: number;
  item: { name: string; unit: string; units_per_strip: number | null } | null;
  batch: {
    id: string;
    batch_number: string;
    expiry_date: string | null;
    label_no: number;
    quantity_on_hand: number;
    cost_price: number;
  } | null;
}

export interface HmsPurchase {
  id: string;
  /** A return is a debit note: goods sent back. */
  kind: 'purchase' | 'return';
  purchase_no: string;
  supplier_id: string;
  bill_no: string | null;
  bill_date: string;
  is_interstate: boolean;
  taxable_amount: number;
  tax_amount: number;
  round_off: number;
  grand_total: number;
  notes: string | null;
  created_at: string;
  supplier?: { id: string; name: string; phone: string | null } | null;
  items?: HmsPurchaseItem[];
}

export interface HmsSupplierLedger {
  bills: Array<Pick<HmsPurchase, 'id' | 'kind' | 'purchase_no' | 'bill_no' | 'bill_date' | 'grand_total' | 'created_at'>>;
  payments: Array<{
    id: string;
    amount: number;
    payment_method: string;
    reference_no: string | null;
    paid_on: string;
    notes: string | null;
    created_at: string;
  }>;
}

/** Figures arrive as numbers; Postgres adds them up. */
export interface HmsSalesReport {
  totals: { bills: number; billed: number; discount: number; tax: number; due: number };
  collected: number;
  daily: Array<{ day: string; billed: number; bills: number; collected: number }>;
  closing: Array<{ staff: string; payment_method: HmsPaymentMethod; receipts: number; collected: number; refunded: number }>;
  types: Array<{ item_type: HmsInvoiceItemType; bills: number; amount: number }>;
  doctors: Array<{
    doctor_id: string;
    doctor_name: string;
    bills: number;
    billed: number;
    consultation: number;
    lab: number;
    medicine: number;
    prescriptions: number;
    filled: number;
  }>;
  medicines: Array<{ item_id: string; name: string; unit: string; quantity: number; sales: number; cost: number; profit: number }>;
  pharmacy: { sales: number; cost: number };
  gst: Array<{ gst_rate: number; hsn_code: string; quantity: number; taxable: number; tax: number }>;
  purchases: { taxable: number; tax: number; igst: number };
}

export interface HmsDrugRegisterRow {
  id: string;
  sold_at: string;
  invoice_no: string | null;
  cancelled: boolean;
  customer_name: string | null;
  customer_address: string | null;
  customer_mobile: string | null;
  prescriber_name: string | null;
  prescriber_registration: string | null;
  item_name: string;
  batch_number: string | null;
  expiry_date: string | null;
  quantity: number;
  unit: string;
}

export interface HmsListQuery {
  page?: number;
  limit?: number;
  search?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  from?: string;
  to?: string;
  status?: string;
  departmentId?: string;
  doctorId?: string;
  patientId?: string;
  [key: string]: string | number | boolean | undefined;
}

export interface HmsPaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface HmsDashboardStats {
  patients_total: number;
  patients_new_today: number;
  appointments_today: number;
  appointments_pending: number;
  appointments_completed_today: number;
  revenue_today: number;
  revenue_month: number;
  outstanding_amount: number;
  lab_orders_pending: number;
  low_stock_items: number;
  expiring_soon_items: number;
}

export interface HmsRevenueSummary {
  revenue_today: number;
  revenue_month: number;
  outstanding_total: number;
  by_payment_method: Array<{ payment_method: HmsPaymentMethod; amount: number; count: number }>;
}

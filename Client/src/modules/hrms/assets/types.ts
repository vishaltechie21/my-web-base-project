export type HrmsAssetKind = 'hardware' | 'software' | 'accessory' | 'vehicle' | 'furniture' | 'access_card' | 'other';
export type HrmsAssetStatus =
  | 'available'
  | 'pending_acknowledgement'
  | 'assigned'
  | 'in_maintenance'
  | 'reserved'
  | 'lost'
  | 'retired'
  | 'disposed';
export type HrmsAssetCondition = 'new' | 'good' | 'fair' | 'poor' | 'damaged';
export type HrmsAssetRecoveryStatus = 'none' | 'pending' | 'approved' | 'recovered_payroll' | 'waived';

export interface HrmsAssetCategoryConfig {
  name: string;
  prefix: string;
  kind: HrmsAssetKind;
  useful_life_months: number;
  salvage_percent: number;
  requires_acknowledgement: boolean;
}

export interface HrmsAssetConfig {
  categories: HrmsAssetCategoryConfig[];
  locations: string[];
  kits: Array<{ name: string; items: string[] }>;
  aup_text: string;
  block_offboarding_on_unreturned: boolean;
}

export interface HrmsAssetUserRef {
  id: string;
  name: string | null;
  email?: string | null;
  department?: string | null;
}

export interface HrmsAsset {
  id: string;
  organization_id: string;
  asset_tag: string;
  name: string;
  category: string;
  category_prefix: string | null;
  asset_kind: HrmsAssetKind;
  location: string | null;
  brand: string | null;
  model: string | null;
  serial_number: string | null;
  imei: string | null;
  status: HrmsAssetStatus;
  condition: HrmsAssetCondition;
  assigned_to_user_id: string | null;
  assigned_at: string | null;
  assignee?: HrmsAssetUserRef | null;
  purchase_date: string | null;
  purchase_cost: number;
  vendor_name: string | null;
  invoice_no: string | null;
  invoice_url: string | null;
  warranty_expiry_date: string | null;
  useful_life_months: number;
  salvage_percent: number;
  total_seats: number | null;
  custom_fields?: Record<string, unknown>;
  notes: string | null;
  book_value?: number;
  depreciated_amount?: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  assignments?: HrmsAssetAssignment[];
  activities?: HrmsAssetActivity[];
}

export interface HrmsAssetAssignment {
  id: string;
  asset_id: string;
  employee_id: string;
  assigned_at: string;
  expected_return_date: string | null;
  issued_condition: HrmsAssetCondition;
  accessories_issued: string[];
  ack_required: boolean;
  ack_status: 'pending' | 'acknowledged' | 'disputed';
  ack_at: string | null;
  ack_note: string | null;
  returned_at: string | null;
  return_condition: HrmsAssetCondition | null;
  accessories_returned: string[];
  return_notes: string | null;
  damage_amount: number;
  recovery_status: HrmsAssetRecoveryStatus;
  status: 'active' | 'returned' | 'lost' | 'transferred';
  asset?: Partial<HrmsAsset> | null;
  employee?: HrmsAssetUserRef | null;
  issuer?: { name: string | null } | null;
  receiver?: { name: string | null } | null;
}

export interface HrmsAssetActivity {
  id: string;
  record_type: 'request' | 'maintenance' | 'audit' | 'history';
  asset_id: string | null;
  employee_id: string | null;
  title: string;
  status: string;
  priority: 'low' | 'medium' | 'high' | 'urgent' | null;
  amount: number;
  occurred_on: string;
  due_on: string | null;
  notes: string | null;
  details: Record<string, unknown>;
  created_at: string;
  handled_at: string | null;
  asset?: Partial<HrmsAsset> | null;
  employee?: HrmsAssetUserRef | null;
  creator?: { name: string | null } | null;
  handler?: { name: string | null } | null;
}

export interface HrmsAssetDashboard {
  total_assets: number;
  available: number;
  assigned: number;
  pending_acknowledgement: number;
  in_maintenance: number;
  lost_or_retired: number;
  warranty_expiring_30d: number;
  open_requests: number;
  open_maintenance: number;
  total_purchase_cost: number;
  total_book_value: number;
  by_category: Record<string, number>;
}

export interface HrmsAssetPaged<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

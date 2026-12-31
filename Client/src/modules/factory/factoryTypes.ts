/** What `/api/factory` sends. The kinds themselves are described by the server, in `FactorySetup`. */

import type { Bill, BillType, GstSettings } from './billTypes';

export type MasterKindKey = 'material' | 'place' | 'style' | 'stage' | 'worker' | 'job_worker';
export type DocumentKindKey = 'purchase_order' | 'goods_receipt' | 'material_issue' | 'stock_count' | 'product_count' | 'sales_order' | 'work_order' | 'production' | 'jobwork_out' | 'jobwork_in' | 'wage_sheet' | 'dispatch' | 'sales_return';
export type PartyType = 'supplier' | 'customer';
/** What is kept in stock: bought materials, or products in one colour. */
export type ItemKind = 'material' | 'article';
export type SettingList = 'units' | 'categories' | 'reject_reasons' | 'size_sets';
export type LineColumn = 'size' | 'lot' | 'qty' | 'rejected' | 'reject_reason' | 'rate' | 'counted';
export type FactoryPermission = 'view' | 'store' | 'produce' | 'orders' | 'dispatch' | 'wages' | 'workers' | 'buying' | 'selling' | 'manage';

export type LabelKind = 'piece' | 'carton';

export interface FactoryField {
  key: string;
  label: string;
  type: 'text' | 'number' | 'date' | 'select' | 'employee';
  options?: string[];
  optionsFrom?: SettingList;
  required?: boolean;
  hint?: string;
  /** Only for people with this permission. */
  permission?: FactoryPermission;
  /** Can be filled in after the paper is saved. */
  canComeLater?: boolean;
}

export interface MasterKind {
  label: string;
  plural: string;
  permission: FactoryPermission;
  icon: string;
  hasStock: boolean;
  fields: FactoryField[];
}

export interface DocumentKind {
  label: string;
  plural: string;
  permission: FactoryPermission;
  party?: PartyType;
  itemKind: ItemKind | 'both' | 'worker';
  parent?: DocumentKindKey;
  needsParent?: boolean;
  fromParentLabel?: string;
  hasPlace: boolean;
  placeHint?: string;
  dueLabel?: string;
  dueLimitDays?: number;
  isOrder: boolean;
  /** Cannot be closed by hand. */
  closesItself?: boolean;
  progressLabel?: string;
  /** Written by the server on `data`, for lists. */
  facts?: Array<{ key: string; label: string; isNumber?: boolean }>;
  lineColumns: LineColumn[];
  /** What `rate` is called, when it is not a price. */
  rateLabel?: string;
  /** What the total is called, when it is not a price before GST. */
  amountLabel?: string;
  takesStock?: boolean;
  /** Stickers that can be printed for it. */
  labels?: LabelKind[];
  /** The bill made from it in Accounts. */
  bill?: { type: BillType; label: string };
  fields: FactoryField[];
}

export interface FactorySettings {
  factory_type: string;
  units: string[];
  categories: string[];
  reject_reasons: string[];
  size_sets?: string[];
  receive_tolerance: number;
  fields: Record<string, FactoryField[]>;
  gst: GstSettings;
}

export interface Named {
  id: string;
  name: string;
}

/** A supplier or customer, with what a bill needs. */
export interface Party extends Named {
  gstin?: string | null;
  state_code?: string | null;
  address?: string | null;
  phone?: string | null;
}

export interface FactorySetup {
  /** `null` until somebody chooses the type of factory. */
  settings: FactorySettings | null;
  settings_version: number;
  places: Named[];
  stages: Named[];
  workers: Named[];
  job_workers: Named[];
  /** Logins a worker can be linked to. Empty for people who may not see wages. */
  employees: Named[];
  suppliers: Party[];
  customers: Party[];
  states: Array<{ code: string; name: string }>;
  masters: Record<MasterKindKey, MasterKind>;
  documents: Record<DocumentKindKey, DocumentKind>;
  factory_types: Array<{ key: string; label: string }>;
}

export type FieldValues = Record<string, string | number | null | undefined>;

export interface RecipeStage {
  stage_id: string;
  name: string;
  /** Left out for people who may not see it. */
  rate?: number;
}

export interface RecipeMaterial {
  item_id: string;
  name: string;
  unit: string;
  qty: number;
  stage_id: string;
}

/** How one piece is made. On a product, and copied onto each of its work orders. */
export interface Recipe {
  route: RecipeStage[];
  bom: RecipeMaterial[];
}

export interface UsedMaterial {
  item_id: string;
  name: string;
  unit: string;
  qty: number;
  /** What the recipe says it should have been. */
  standard: number;
}

export interface FactoryMaster {
  id: string;
  code: string;
  name: string;
  unit: string | null;
  reorder_level: number;
  data: FieldValues;
  is_active: boolean;
  version: number;
}

export interface FactoryPage<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
}

export interface FactoryStockRow {
  id: string;
  code: string;
  name: string;
  unit: string;
  category: string | null;
  qty: number;
  reorder_level: number;
  is_low: boolean;
  /** Products still at a stage, or materials with job workers. */
  in_progress: number;
  /** Products only. */
  sizes: string | null;
  on_order: number;
  /** Left out for people who may not see costs. */
  value?: number;
}

export interface FactoryStockPage extends FactoryPage<FactoryStockRow> {
  counts: Record<string, number>;
  value?: number;
}

export interface FactoryLedger {
  id: string;
  code: string;
  name: string;
  unit: string;
  reorder_level: number;
  total: number;
  balances: Array<{ place: string; lot: string; size: string; qty: number; value?: number; first_in: string | null }>;
  movements: Array<{
    id: number;
    moved_on: string;
    qty: number;
    value?: number;
    lot: string;
    size: string;
    place: string;
    is_reversal: boolean;
    document_id: string;
    kind: DocumentKindKey;
    doc_no: string;
    party: string | null;
  }>;
}

export interface PlaceStockRow {
  item_id: string;
  code: string;
  name: string;
  unit: string;
  lot: string;
  qty: number;
  /** Products only. */
  size: string;
  sizes: string | null;
}

export type DocumentStatus = 'open' | 'done' | 'cancelled';

export interface FactoryDocumentRow {
  id: string;
  kind: DocumentKindKey;
  doc_no: string;
  doc_date: string;
  due_date: string | null;
  status: DocumentStatus;
  progress: number;
  party: string | null;
  line_count: number;
  total_qty: number;
  total_amount?: number;
  data: FieldValues;
  is_late: boolean;
  /** Goods have moved, and the bill is not made yet. */
  is_unbilled: boolean;
  voucher_no: string | null;
  billed?: number | null;
}

export interface FactoryDocumentPage extends FactoryPage<FactoryDocumentRow> {
  counts: Record<string, number>;
}

export interface FactoryDocumentLine {
  line: number;
  item_id: string;
  qty: number;
  /** How much of an order has arrived. */
  done?: number;
  rate?: number;
  size?: string;
  lot?: string;
  /** How much of a customer's order already has a work order. */
  planned?: number;
  rework?: number;
  rejected?: number;
  reject_reason?: string;
  /** Line of the paper this one is made from. */
  parent_line?: number;
  /** Material a job worker used up. */
  used?: number;
}

/** Pieces of a work order that are with a job worker. */
export interface PiecesAway {
  document_id: string;
  doc_no: string;
  job_worker: string;
  stage_id: string;
  stage: string;
  /** They are made there from the start, so none were sent. */
  makes: boolean;
  size: string;
  qty: number;
}

/** Pieces and pay of one entry of one worker. */
export interface WageWork {
  worker_id: string;
  document_id: string;
  kind: DocumentKindKey;
  doc_no: string;
  date: string;
  order_no: string | null;
  article: string | null;
  stage: string | null;
  pieces: number;
  pay: number;
}

export interface WageWorker {
  id: string;
  code: string;
  name: string;
  day_rate: number;
  pieces: number;
  piece_pay: number;
  has_login: boolean;
  /** First day of the month whose salary will include the wages. Without one they are paid now. */
  salary_month: string | null;
}

/** The period whose wages are not closed yet. */
export interface OpenWages {
  closed_until: string | null;
  from: string;
  to: string;
  work: WageWork[];
  workers: WageWorker[];
  /** Cash and bank accounts to pay from. */
  accounts: Named[];
}

/** One worker on a closed wage sheet. */
export interface WageLine {
  line: number;
  worker_id: string;
  code: string;
  name: string;
  pieces: number;
  piece_pay: number;
  days: number;
  day_rate: number;
  day_pay: number;
  extra: number;
  deduction: number;
  note?: string;
  net: number;
  salary_month?: string;
}

export interface FactoryDocument extends Omit<FactoryDocumentRow, 'line_count' | 'is_late' | 'is_unbilled' | 'voucher_no' | 'billed'> {
  party_ledger_id: string | null;
  party_gstin: string | null;
  created_by_name: string | null;
  version: number;
  lines: FactoryDocumentLine[];
  items: Record<string, { code: string; name: string; unit: string; sizes: string | null; hsn?: string | null }>;
  place: string | null;
  parent: { id: string; kind: DocumentKindKey; doc_no: string } | null;
  children: Array<{ id: string; kind: DocumentKindKey; doc_no: string; doc_date: string; status: DocumentStatus }>;
  movements: Array<{ item_id: string; lot: string; qty: number; value?: number; is_reversal: boolean }>;
  /** Work orders only: how many were made at each stage, and how many wait there now. */
  flow?: Array<{ place_id: string; size: string; made: number; waiting: number }>;
  rejects?: Array<{ stage_id: string; size: string; rejected: number; rework: number }>;
  needs?: Array<{ item_id: string; name: string; unit: string; needed: number; used: number; in_stock: number; away: number }>;
  away?: PiecesAway[];
  /** Job work challans only: who it goes to. */
  job_worker?: { name: string; gstin?: string | null; address?: string | null; phone?: string | null } | null;
  /** Wage sheets only: the entries that were paid. */
  work?: WageWork[];
  voucher_no?: string | null;
  /** Papers with a bill only, and left out for people who may not see prices. */
  bill?: Bill | null;
  party_details?: Party | null;
}

export interface FactoryBoard {
  stock_value?: number;
  materials: Record<string, number>;
  low_stock: FactoryStockRow[];
  orders: Record<string, number>;
  open_orders: FactoryDocumentRow[];
  jobs: Record<string, number>;
  open_jobs: FactoryDocumentRow[];
  /** Customer orders. */
  sales: Record<string, number>;
  open_sales: FactoryDocumentRow[];
  to_bill: number;
  work: { open: number; late: number };
  open_work: Array<
    Pick<FactoryDocumentRow, 'id' | 'kind' | 'doc_no' | 'due_date' | 'status' | 'progress' | 'party' | 'total_qty' | 'is_late'> & {
      article: string;
      finished: number;
      /** Pieces at each stage, by its id. */
      waiting: Record<string, number>;
      /** Pieces with job workers. */
      away: number;
    }
  >;
  recent: Array<Pick<FactoryDocumentRow, 'id' | 'kind' | 'doc_no' | 'doc_date' | 'status' | 'progress' | 'party' | 'line_count'>>;
}

export type FactoryQuery = Record<string, string | number | undefined>;

export interface ImportResult {
  created: number;
  updated: number;
  document_id: string | null;
}

/** What a box label says besides the name and size. */
export interface LabelDetails {
  mrp: number | null;
  bis_standard: string | null;
  bis_licence: string | null;
}

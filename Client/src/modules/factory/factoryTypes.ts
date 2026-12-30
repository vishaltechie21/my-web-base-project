/** What `/api/factory` sends. The kinds themselves are described by the server, in `FactorySetup`. */

export type MasterKindKey = 'material' | 'place' | 'style' | 'stage' | 'worker';
export type DocumentKindKey = 'purchase_order' | 'goods_receipt' | 'material_issue' | 'stock_count' | 'sales_order' | 'work_order' | 'production';
export type PartyType = 'supplier' | 'customer';
/** What is kept in stock: bought materials, or products in one colour. */
export type ItemKind = 'material' | 'article';
export type SettingList = 'units' | 'categories' | 'reject_reasons' | 'size_sets';
export type LineColumn = 'size' | 'lot' | 'qty' | 'rejected' | 'reject_reason' | 'rate' | 'counted';
export type FactoryPermission = 'view' | 'store' | 'produce' | 'orders' | 'manage';

export interface FactoryField {
  key: string;
  label: string;
  type: 'text' | 'number' | 'date' | 'select';
  options?: string[];
  optionsFrom?: SettingList;
  required?: boolean;
  hint?: string;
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
  itemKind: ItemKind;
  parent?: DocumentKindKey;
  needsParent?: boolean;
  fromParentLabel?: string;
  hasPlace: boolean;
  placeHint?: string;
  dueLabel?: string;
  isOrder: boolean;
  progressLabel?: string;
  /** Written by the server on `data`, for lists. */
  facts?: Array<{ key: string; label: string; isNumber?: boolean }>;
  lineColumns: LineColumn[];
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
}

export interface Named {
  id: string;
  name: string;
}

export interface FactorySetup {
  /** `null` until somebody chooses the type of factory. */
  settings: FactorySettings | null;
  settings_version: number;
  places: Named[];
  stages: Named[];
  workers: Named[];
  suppliers: Named[];
  customers: Named[];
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
  /** Products only: still at a stage, and the sizes it is made in. */
  in_progress: number;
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
}

export interface FactoryDocument extends Omit<FactoryDocumentRow, 'line_count' | 'is_late'> {
  party_ledger_id: string | null;
  party_gstin: string | null;
  created_by_name: string | null;
  version: number;
  lines: FactoryDocumentLine[];
  items: Record<string, { code: string; name: string; unit: string; sizes: string | null }>;
  place: string | null;
  parent: { id: string; kind: DocumentKindKey; doc_no: string } | null;
  children: Array<{ id: string; kind: DocumentKindKey; doc_no: string; doc_date: string; status: DocumentStatus }>;
  movements: Array<{ item_id: string; lot: string; qty: number; is_reversal: boolean }>;
  /** Work orders only: how many were made at each stage, and how many wait there now. */
  flow?: Array<{ place_id: string; size: string; made: number; waiting: number }>;
  rejects?: Array<{ stage_id: string; size: string; rejected: number; rework: number }>;
  needs?: Array<{ item_id: string; name: string; unit: string; needed: number; used: number; in_stock: number }>;
}

export interface FactoryBoard {
  stock_value?: number;
  materials: Record<string, number>;
  low_stock: FactoryStockRow[];
  orders: Record<string, number>;
  open_orders: FactoryDocumentRow[];
  work: { open: number; late: number };
  open_work: Array<
    Pick<FactoryDocumentRow, 'id' | 'kind' | 'doc_no' | 'due_date' | 'status' | 'progress' | 'party' | 'total_qty' | 'is_late'> & {
      article: string;
      finished: number;
      /** Pieces at each stage, by its id. */
      waiting: Record<string, number>;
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

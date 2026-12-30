/** What `/api/factory` sends. The kinds themselves are described by the server, in `FactorySetup`. */

export type MasterKindKey = 'material' | 'place';
export type DocumentKindKey = 'purchase_order' | 'goods_receipt' | 'material_issue' | 'stock_count';
export type SettingList = 'units' | 'categories' | 'reject_reasons';
export type LineColumn = 'lot' | 'qty' | 'rejected' | 'reject_reason' | 'rate' | 'counted';
export type FactoryPermission = 'view' | 'store' | 'manage';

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
  hasStock: boolean;
  fields: FactoryField[];
}

export interface DocumentKind {
  label: string;
  plural: string;
  permission: FactoryPermission;
  hasParty: boolean;
  parent?: DocumentKindKey;
  hasPlace: boolean;
  dueLabel?: string;
  isOrder: boolean;
  lineColumns: LineColumn[];
  fields: FactoryField[];
}

export interface FactorySettings {
  factory_type: string;
  units: string[];
  categories: string[];
  reject_reasons: string[];
  receive_tolerance: number;
  fields: Record<string, FactoryField[]>;
}

export interface FactorySetup {
  /** `null` until somebody chooses the type of factory. */
  settings: FactorySettings | null;
  settings_version: number;
  places: Array<{ id: string; code: string; name: string }>;
  suppliers: Array<{ id: string; name: string }>;
  masters: Record<MasterKindKey, MasterKind>;
  documents: Record<DocumentKindKey, DocumentKind>;
  factory_types: Array<{ key: string; label: string }>;
}

export type FieldValues = Record<string, string | number | null | undefined>;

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
  balances: Array<{ place: string; lot: string; qty: number; value?: number; first_in: string | null }>;
  movements: Array<{
    id: number;
    moved_on: string;
    qty: number;
    value?: number;
    lot: string;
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
  lot?: string;
  rejected?: number;
  reject_reason?: string;
}

export interface FactoryDocument extends Omit<FactoryDocumentRow, 'line_count' | 'is_late'> {
  party_ledger_id: string | null;
  party_gstin: string | null;
  created_by_name: string | null;
  version: number;
  lines: FactoryDocumentLine[];
  items: Record<string, { code: string; name: string; unit: string }>;
  place: string | null;
  parent: { id: string; kind: DocumentKindKey; doc_no: string } | null;
  children: Array<{ id: string; kind: DocumentKindKey; doc_no: string; doc_date: string; status: DocumentStatus }>;
  movements: Array<{ item_id: string; lot: string; qty: number; is_reversal: boolean }>;
}

export interface FactoryBoard {
  stock_value?: number;
  materials: Record<string, number>;
  low_stock: FactoryStockRow[];
  orders: Record<string, number>;
  open_orders: FactoryDocumentRow[];
  recent: Array<Pick<FactoryDocumentRow, 'id' | 'kind' | 'doc_no' | 'doc_date' | 'status' | 'progress' | 'party' | 'line_count'>>;
}

export type FactoryQuery = Record<string, string | number | undefined>;

export interface ImportResult {
  created: number;
  updated: number;
  document_id: string | null;
}

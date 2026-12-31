/** Bills, as `/api/factory` sends them. Worked out on the server, so both sides cannot differ. */

export type BillType = 'sales_invoice' | 'credit_note' | 'purchase_invoice';

/** GST from a day on. With a limit, `rate` is for a price up to it and `rate_above` for more. */
export interface GstRule {
  from: string;
  rate: number;
  upto?: number;
  rate_above?: number;
}

export interface GstSettings {
  /** Null until it is chosen. */
  scheme: 'regular' | 'composition' | 'none' | null;
  gstin: string;
  state_code: string;
  rules: GstRule[];
  /** Asks for an e-way bill when a bill is above this. */
  eway_limit: number;
}

export interface BillLine {
  item_id: string;
  name: string;
  hsn?: string;
  unit?: string;
  sizes?: string;
  qty: number;
  rate: number;
  taxable: number;
  gst_rate: number;
  cgst: number;
  sgst: number;
  igst: number;
}

export interface Bill {
  /** Missing while it is only a preview. */
  voucher_id?: string;
  no?: string;
  title: string;
  date: string;
  due_date?: string | null;
  reference_no?: string | null;
  scheme: 'regular' | 'composition' | 'none';
  seller: { gstin: string; state_code: string; state: string };
  party: { name: string; gstin?: string | null; address?: string | null; phone?: string | null; state?: string; state_code?: string | null };
  place: { state_code: string; state: string };
  is_interstate: boolean;
  discount_percent: number;
  lines: BillLine[];
  gross: number;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  round_off: number;
  total: number;
  against?: { no: string; date: string };
  reason?: string;
  note?: string;
}

export interface BillPreview {
  bill: Bill;
  /** What has to be put right before it can be made. */
  problems: string[];
}

/** One line of the bill list for the CA. */
export interface BillRow {
  id: string;
  type: BillType;
  no: string;
  date: string;
  reference_no: string | null;
  is_cancelled: boolean;
  party: string;
  gstin: string | null;
  place: string | null;
  against: string | null;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  round_off: number;
  total: number;
  document_id: string | null;
  kind: 'dispatch' | 'sales_return' | 'goods_receipt' | 'jobwork_in' | null;
  doc_no: string | null;
}

export interface HsnRow {
  hsn: string;
  unit: string;
  gst_rate: number;
  qty: number;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
}

export interface MadeRow {
  id: string;
  doc_no: string;
  status: 'open' | 'done' | 'cancelled';
  article: string;
  ordered: number;
  finished: number;
  finished_cost: number;
  material: number;
  wages: number;
  job_work: number;
  rejected: number;
}

export interface SoldRow {
  id: string;
  code: string;
  name: string;
  unit: string;
  qty: number;
  sales: number;
  cost: number;
}

/** The answer of each report, by its name. */
export interface FactoryReports {
  bills: { bills: BillRow[]; hsn: HsnRow[] };
  tally: { ledgers: string; vouchers: string; count: number };
  costs: { made: MadeRow[]; sold: SoldRow[] };
}

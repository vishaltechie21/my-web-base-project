/**
 * Every list and every paper of the Factory module.
 *
 * This is the one place that describes them. The server checks against it, and
 * sends it to the screens in `/api/factory/setup`, so a new kind of paper is an
 * entry here plus its stock rule in `factoryMovementPlanner.ts`. It needs no new
 * table, route or page.
 */

import { hasOwn } from '../utils/serviceHelpers.js';

/**
 * `store` buys and counts, `orders` plans what is made, `produce` enters the work
 * done, `dispatch` sends goods and makes bills, `wages` sees and closes wages.
 * `workers` is `orders` or `wages`; `buying` and `selling` see prices: `store` or
 * `orders`, and `dispatch`. Everyone with one of them may `view`, and `manage` may
 * do everything.
 */
export type FactoryPermission = 'view' | 'store' | 'produce' | 'orders' | 'dispatch' | 'wages' | 'workers' | 'buying' | 'selling' | 'manage';

/** Lists a factory edits in its settings, used as choices in forms. */
export const SETTING_LISTS = ['units', 'categories', 'reject_reasons', 'size_sets'] as const;
export type SettingList = (typeof SETTING_LISTS)[number];

export interface FactoryField {
  key: string;
  label: string;
  /** `employee` is somebody with a login. */
  type: 'text' | 'number' | 'date' | 'select' | 'employee';
  options?: string[];
  /** Take the choices from the factory's settings instead. */
  optionsFrom?: SettingList;
  required?: boolean;
  hint?: string;
  format?: 'gstin' | 'eway_no';
  /** On a paper: often known only after it is saved, so it can be filled in later. */
  canComeLater?: boolean;
  /** Only shown to, and changed by, people with this permission. */
  permission?: FactoryPermission;
}

export interface MasterKind {
  label: string;
  plural: string;
  codePrefix: string;
  /** Who may add and change entries. */
  permission: FactoryPermission;
  /** Who sees the money on it, if there is any. */
  moneyPermission?: FactoryPermission;
  icon: string;
  hasStock: boolean;
  fields: FactoryField[];
}

/** What is typed on each line, in order. */
export type LineColumn = 'size' | 'lot' | 'qty' | 'rejected' | 'reject_reason' | 'rate' | 'counted';

export interface DocumentKind {
  label: string;
  plural: string;
  prefix: string;
  permission: FactoryPermission;
  /** Who may open it at all, when not everyone may. */
  viewPermission?: FactoryPermission;
  /** Who sees the rates and amounts on it. */
  moneyPermission: FactoryPermission;
  /** Bought from or sold to somebody. */
  party?: 'supplier' | 'customer';
  /** What its lines are: materials, products by size, both (job work), or workers. */
  itemKind: 'material' | 'article' | 'both' | 'worker';
  /** The paper this one can be made from. */
  parent?: string;
  /** Cannot be made without its parent. */
  needsParent?: boolean;
  /** What the lines of the parent become here, such as "Receive". */
  fromParentLabel?: string;
  /** Moves stock in one place, chosen at the top of the form. */
  hasPlace: boolean;
  placeHint?: string;
  /** Label of the promised date; left out when the paper has none. */
  dueLabel?: string;
  /** The law allows no longer than this, so it is also the date when none is given. */
  dueLimitDays?: number;
  /** Stays open until everything on it has arrived. */
  isOrder: boolean;
  /** Cannot be closed by hand: somebody still holds what is on it. */
  closesItself?: boolean;
  /** Heading of how much of an order is done. */
  progressLabel?: string;
  /** Facts the server writes on it, shown in lists. */
  facts?: Array<{ key: string; label: string; isNumber?: boolean }>;
  lineColumns: LineColumn[];
  /** What `rate` is called, when it is not a price. */
  rateLabel?: string;
  /** What the total of the paper is called, when it is not a price before GST. */
  amountLabel?: string;
  /** Its lines take from stock, so what is there is shown beside them. */
  takesStock?: boolean;
  /** Stickers for each piece, or one for each carton. */
  labels?: Array<'piece' | 'carton'>;
  /** The bill that is made from it in Accounts, as a step of its own. */
  bill?: { type: 'sales_invoice' | 'credit_note' | 'purchase_invoice'; label: string };
  fields: FactoryField[];
}

const NOTES: FactoryField = { key: 'notes', label: 'Notes', type: 'text' };
/** Printed on challans and bills. */
const HSN: FactoryField = { key: 'hsn', label: 'HSN code', type: 'text' };
const GST_RATE: FactoryField = { key: 'gst_rate', label: 'GST %', type: 'number' };
/** Printed on the box. The software keeps them, the factory answers for them. */
const BOX_LABEL: FactoryField[] = [
  { key: 'mrp', label: 'MRP with GST', type: 'number', hint: 'Printed on the box label' },
  { key: 'bis_standard', label: 'BIS standard', type: 'text', hint: 'IS number, if the product needs one' },
  { key: 'bis_licence', label: 'BIS licence no.', type: 'text', hint: 'As on your BIS licence' },
];
const VEHICLE: FactoryField = { key: 'vehicle_no', label: 'Vehicle no.', type: 'text', canComeLater: true };
const EWAY_BILL: FactoryField[] = [
  { key: 'eway_no', label: 'E-way bill no.', type: 'text', format: 'eway_no', hint: '12 numbers, from the e-way bill portal', canComeLater: true },
  { key: 'eway_till', label: 'E-way bill valid until', type: 'date', canComeLater: true },
];
const SUPPLIER_BILL = { type: 'purchase_invoice', label: 'Supplier bill' } as const;

export const MASTER_KINDS = {
  material: {
    label: 'Material',
    plural: 'Materials',
    codePrefix: 'M',
    permission: 'store',
    icon: 'fa-solid fa-layer-group',
    hasStock: true,
    fields: [{ key: 'category', label: 'Category', type: 'select', optionsFrom: 'categories' }, HSN, GST_RATE],
  },
  place: {
    label: 'Store',
    plural: 'Stores',
    codePrefix: 'S',
    permission: 'manage',
    icon: 'fa-solid fa-warehouse',
    hasStock: false,
    fields: [NOTES],
  },
  /** What the factory makes. Its colours are items of their own, kind `article`. */
  style: {
    label: 'Product',
    plural: 'Products',
    codePrefix: 'P',
    permission: 'orders',
    icon: 'fa-solid fa-cubes',
    hasStock: false,
    moneyPermission: 'orders',
    fields: [{ key: 'sizes', label: 'Sizes', type: 'select', optionsFrom: 'size_sets', hint: 'Leave empty if it has no sizes' }, HSN, { ...GST_RATE, hint: 'Leave empty to use the rate in Settings' }, ...BOX_LABEL, NOTES],
  },
  stage: {
    label: 'Stage',
    plural: 'Stages',
    codePrefix: 'G',
    permission: 'manage',
    icon: 'fa-solid fa-diagram-next',
    hasStock: false,
    fields: [NOTES],
  },
  worker: {
    label: 'Worker',
    plural: 'Workers',
    codePrefix: 'W',
    permission: 'workers',
    moneyPermission: 'wages',
    icon: 'fa-solid fa-user-gear',
    hasStock: false,
    fields: [
      { key: 'phone', label: 'Phone', type: 'text' },
      { key: 'day_rate', label: 'Daily wage', type: 'number', hint: 'Only if paid by the day', permission: 'wages' },
      { key: 'user_id', label: 'Employee login', type: 'employee', hint: 'If on salary, the wages go into the salary', permission: 'wages' },
      NOTES,
    ],
  },
  /** Works outside the factory. Also a place: what was sent is stock there until it comes back. */
  job_worker: {
    label: 'Job worker',
    plural: 'Job workers',
    codePrefix: 'J',
    permission: 'store',
    icon: 'fa-solid fa-people-carry-box',
    hasStock: false,
    fields: [
      { key: 'work', label: 'Work', type: 'text', hint: 'Such as stitching or printing' },
      { key: 'phone', label: 'Phone', type: 'text' },
      { key: 'gstin', label: 'GSTIN', type: 'text', format: 'gstin' },
      { key: 'address', label: 'Address', type: 'text', hint: 'Printed on the challan' },
      NOTES,
    ],
  },
} satisfies Record<string, MasterKind>;

export const DOCUMENT_KINDS = {
  purchase_order: {
    label: 'Purchase order',
    plural: 'Purchase orders',
    prefix: 'PO',
    permission: 'store',
    moneyPermission: 'buying',
    party: 'supplier',
    itemKind: 'material',
    hasPlace: false,
    dueLabel: 'Expected by',
    isOrder: true,
    progressLabel: 'Received',
    lineColumns: ['qty', 'rate'],
    fields: [NOTES],
  },
  goods_receipt: {
    label: 'Goods receipt',
    plural: 'Goods receipts',
    prefix: 'GRN',
    permission: 'store',
    moneyPermission: 'buying',
    party: 'supplier',
    itemKind: 'material',
    parent: 'purchase_order',
    fromParentLabel: 'Receive goods',
    hasPlace: true,
    isOrder: false,
    lineColumns: ['lot', 'qty', 'rejected', 'reject_reason', 'rate'],
    bill: SUPPLIER_BILL,
    fields: [
      { key: 'bill_no', label: 'Supplier bill or challan no.', type: 'text' },
      { key: 'vehicle_no', label: 'Vehicle no.', type: 'text' },
      NOTES,
    ],
  },
  material_issue: {
    label: 'Material issue',
    plural: 'Material issues',
    prefix: 'MI',
    permission: 'store',
    moneyPermission: 'store',
    itemKind: 'material',
    hasPlace: true,
    isOrder: false,
    lineColumns: ['lot', 'qty'],
    takesStock: true,
    fields: [
      { key: 'issued_to', label: 'Given to', type: 'text', required: true, hint: 'Department or person' },
      { key: 'purpose', label: 'For', type: 'text', hint: 'Order or style' },
      NOTES,
    ],
  },
  stock_count: {
    label: 'Stock count',
    plural: 'Stock counts',
    prefix: 'SC',
    permission: 'store',
    moneyPermission: 'store',
    itemKind: 'material',
    hasPlace: true,
    isOrder: false,
    lineColumns: ['lot', 'counted'],
    fields: [NOTES],
  },
  /** The same for finished products. Also how the first stock of products is entered. */
  product_count: {
    label: 'Product count',
    plural: 'Product counts',
    prefix: 'PC',
    permission: 'store',
    moneyPermission: 'store',
    itemKind: 'article',
    hasPlace: true,
    isOrder: false,
    facts: [{ key: 'articles', label: 'Products' }],
    labels: ['piece'],
    lineColumns: ['size', 'counted', 'rate'],
    rateLabel: 'Cost of one',
    amountLabel: 'Cost',
    fields: [NOTES],
  },
  sales_order: {
    label: 'Customer order',
    plural: 'Customer orders',
    prefix: 'SO',
    permission: 'orders',
    moneyPermission: 'selling',
    party: 'customer',
    itemKind: 'article',
    hasPlace: false,
    dueLabel: 'Deliver by',
    isOrder: true,
    progressLabel: 'Sent',
    facts: [{ key: 'articles', label: 'Products' }],
    lineColumns: ['size', 'qty', 'rate'],
    fields: [{ key: 'customer_po', label: 'Customer order no.', type: 'text' }, NOTES],
  },
  work_order: {
    label: 'Work order',
    plural: 'Work orders',
    prefix: 'WO',
    permission: 'orders',
    moneyPermission: 'orders',
    itemKind: 'article',
    parent: 'sales_order',
    fromParentLabel: 'Make work order',
    hasPlace: true,
    placeHint: 'Material comes from here and finished goods go here',
    dueLabel: 'Finish by',
    isOrder: true,
    progressLabel: 'Finished',
    facts: [{ key: 'articles', label: 'Product' }],
    labels: ['piece'],
    lineColumns: ['size', 'qty'],
    fields: [NOTES],
  },
  production: {
    label: 'Production entry',
    plural: 'Production entries',
    prefix: 'PR',
    permission: 'produce',
    moneyPermission: 'orders',
    itemKind: 'article',
    parent: 'work_order',
    needsParent: true,
    fromParentLabel: 'Enter work done',
    hasPlace: false,
    isOrder: false,
    facts: [
      { key: 'order_no', label: 'Work order' },
      { key: 'articles', label: 'Product' },
      { key: 'stage', label: 'Stage' },
      { key: 'worker', label: 'Worker' },
      { key: 'rejected', label: 'Rejected', isNumber: true },
    ],
    lineColumns: ['size', 'qty'],
    fields: [NOTES],
  },
  /** Lent, not sold: it stays ours, and comes back on a receipt. */
  jobwork_out: {
    label: 'Job work challan',
    plural: 'Job work challans',
    prefix: 'JO',
    permission: 'store',
    moneyPermission: 'store',
    itemKind: 'both',
    parent: 'work_order',
    fromParentLabel: 'Send for job work',
    hasPlace: true,
    placeHint: 'Material is taken from here and comes back here',
    dueLabel: 'Back by',
    dueLimitDays: 365,
    isOrder: true,
    closesItself: true,
    progressLabel: 'Back',
    facts: [{ key: 'job_worker', label: 'Job worker' }, { key: 'articles', label: 'What was sent' }, { key: 'stage', label: 'Work' }, { key: 'order_no', label: 'Work order' }],
    lineColumns: ['lot', 'qty', 'rate'],
    rateLabel: 'Job charge',
    amountLabel: 'Job charges',
    takesStock: true,
    fields: [VEHICLE, ...EWAY_BILL, NOTES],
  },
  jobwork_in: {
    label: 'Job work receipt',
    plural: 'Job work receipts',
    prefix: 'JI',
    permission: 'store',
    moneyPermission: 'buying',
    itemKind: 'both',
    parent: 'jobwork_out',
    needsParent: true,
    fromParentLabel: 'Receive back',
    hasPlace: false,
    isOrder: false,
    facts: [{ key: 'job_worker', label: 'Job worker' }, { key: 'sent_no', label: 'Challan' }, { key: 'articles', label: 'What came back' }, { key: 'stage', label: 'Work' }],
    lineColumns: ['rate'],
    rateLabel: 'Job charge',
    amountLabel: 'Job charges',
    bill: { ...SUPPLIER_BILL, label: 'Job worker bill' },
    fields: [{ key: 'bill_no', label: 'Job worker bill no.', type: 'text' }, NOTES],
  },
  dispatch: {
    label: 'Dispatch',
    plural: 'Dispatches',
    prefix: 'DC',
    permission: 'dispatch',
    moneyPermission: 'selling',
    party: 'customer',
    itemKind: 'article',
    parent: 'sales_order',
    fromParentLabel: 'Send goods',
    hasPlace: true,
    placeHint: 'Goods are taken from here',
    isOrder: false,
    facts: [{ key: 'articles', label: 'Products' }, { key: 'order_no', label: 'Order' }],
    lineColumns: ['size', 'qty', 'rate'],
    takesStock: true,
    labels: ['carton', 'piece'],
    bill: { type: 'sales_invoice', label: 'Bill' },
    fields: [
      { key: 'cartons', label: 'Cartons', type: 'number' },
      { key: 'transporter', label: 'Transporter', type: 'text', canComeLater: true },
      VEHICLE,
      { key: 'lr_no', label: 'LR no.', type: 'text', hint: 'Transport receipt', canComeLater: true },
      ...EWAY_BILL,
      { key: 'ship_to', label: 'Deliver to', type: 'text', hint: 'Only if not the address of the customer' },
      NOTES,
    ],
  },
  sales_return: {
    label: 'Sales return',
    plural: 'Sales returns',
    prefix: 'SR',
    permission: 'dispatch',
    moneyPermission: 'selling',
    party: 'customer',
    itemKind: 'article',
    parent: 'dispatch',
    needsParent: true,
    fromParentLabel: 'Goods came back',
    hasPlace: true,
    placeHint: 'Good pieces go back here',
    isOrder: false,
    facts: [{ key: 'sent_no', label: 'Dispatch' }, { key: 'articles', label: 'Products' }, { key: 'rejected', label: 'Damaged', isNumber: true }],
    lineColumns: ['size', 'qty', 'rejected'],
    bill: { type: 'credit_note', label: 'Credit note' },
    fields: [{ key: 'reason', label: 'Why it came back', type: 'text', required: true }, NOTES],
  },
  wage_sheet: {
    label: 'Wage sheet',
    plural: 'Wages',
    prefix: 'WS',
    permission: 'wages',
    viewPermission: 'wages',
    moneyPermission: 'wages',
    itemKind: 'worker',
    hasPlace: false,
    isOrder: false,
    facts: [{ key: 'workers', label: 'Workers', isNumber: true }],
    amountLabel: 'Wages',
    lineColumns: [],
    fields: [NOTES],
  },
} satisfies Record<string, DocumentKind>;

export type MasterKindKey = keyof typeof MASTER_KINDS;
export type DocumentKindKey = keyof typeof DOCUMENT_KINDS;

export const isMasterKind = (kind: unknown): kind is MasterKindKey =>
  typeof kind === 'string' && hasOwn(MASTER_KINDS, kind);
export const isDocumentKind = (kind: unknown): kind is DocumentKindKey =>
  typeof kind === 'string' && hasOwn(DOCUMENT_KINDS, kind);

export const masterKind = (kind: MasterKindKey): MasterKind => MASTER_KINDS[kind];
export const documentKind = (kind: DocumentKindKey): DocumentKind => DOCUMENT_KINDS[kind];

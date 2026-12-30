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
 * done. Everyone with one of them may `view`, and `manage` may do everything.
 */
export type FactoryPermission = 'view' | 'store' | 'produce' | 'orders' | 'manage';

/** Lists a factory edits in its settings, used as choices in forms. */
export const SETTING_LISTS = ['units', 'categories', 'reject_reasons', 'size_sets'] as const;
export type SettingList = (typeof SETTING_LISTS)[number];

export interface FactoryField {
  key: string;
  label: string;
  type: 'text' | 'number' | 'date' | 'select';
  options?: string[];
  /** Take the choices from the factory's settings instead. */
  optionsFrom?: SettingList;
  required?: boolean;
  hint?: string;
}

export interface MasterKind {
  label: string;
  plural: string;
  codePrefix: string;
  /** Who may add and change entries. */
  permission: FactoryPermission;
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
  /** Who sees the rates and amounts on it. */
  moneyPermission: FactoryPermission;
  /** Bought from or sold to somebody. */
  party?: 'supplier' | 'customer';
  /** What its lines are: materials, or products by size. */
  itemKind: 'material' | 'article';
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
  /** Stays open until everything on it has arrived. */
  isOrder: boolean;
  /** Heading of how much of an order is done. */
  progressLabel?: string;
  /** Facts the server writes on it, shown in lists. */
  facts?: Array<{ key: string; label: string; isNumber?: boolean }>;
  lineColumns: LineColumn[];
  fields: FactoryField[];
}

const NOTES: FactoryField = { key: 'notes', label: 'Notes', type: 'text' };

export const MASTER_KINDS = {
  material: {
    label: 'Material',
    plural: 'Materials',
    codePrefix: 'M',
    permission: 'store',
    icon: 'fa-solid fa-layer-group',
    hasStock: true,
    fields: [{ key: 'category', label: 'Category', type: 'select', optionsFrom: 'categories' }],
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
    icon: 'fa-solid fa-shoe-prints',
    hasStock: false,
    fields: [{ key: 'sizes', label: 'Sizes', type: 'select', optionsFrom: 'size_sets', hint: 'Leave empty if it has no sizes' }, NOTES],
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
    permission: 'orders',
    icon: 'fa-solid fa-user-gear',
    hasStock: false,
    fields: [{ key: 'phone', label: 'Phone', type: 'text' }, NOTES],
  },
} satisfies Record<string, MasterKind>;

export const DOCUMENT_KINDS = {
  purchase_order: {
    label: 'Purchase order',
    plural: 'Purchase orders',
    prefix: 'PO',
    permission: 'store',
    moneyPermission: 'store',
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
    moneyPermission: 'store',
    party: 'supplier',
    itemKind: 'material',
    parent: 'purchase_order',
    fromParentLabel: 'Receive goods',
    hasPlace: true,
    isOrder: false,
    lineColumns: ['lot', 'qty', 'rejected', 'reject_reason', 'rate'],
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
  sales_order: {
    label: 'Customer order',
    plural: 'Customer orders',
    prefix: 'SO',
    permission: 'orders',
    moneyPermission: 'orders',
    party: 'customer',
    itemKind: 'article',
    hasPlace: false,
    dueLabel: 'Deliver by',
    isOrder: true,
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
} satisfies Record<string, DocumentKind>;

export type MasterKindKey = keyof typeof MASTER_KINDS;
export type DocumentKindKey = keyof typeof DOCUMENT_KINDS;

export const isMasterKind = (kind: unknown): kind is MasterKindKey =>
  typeof kind === 'string' && hasOwn(MASTER_KINDS, kind);
export const isDocumentKind = (kind: unknown): kind is DocumentKindKey =>
  typeof kind === 'string' && hasOwn(DOCUMENT_KINDS, kind);

export const masterKind = (kind: MasterKindKey): MasterKind => MASTER_KINDS[kind];
export const documentKind = (kind: DocumentKindKey): DocumentKind => DOCUMENT_KINDS[kind];

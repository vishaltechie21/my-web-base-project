/**
 * Every list and every paper of the Factory module.
 *
 * This is the one place that describes them. The server checks against it, and
 * sends it to the screens in `/api/factory/setup`, so a new kind of paper is an
 * entry here plus its stock rule in `factoryMovementPlanner.ts`. It needs no new
 * table, route or page.
 */

import { hasOwn } from '../utils/serviceHelpers.js';

export type FactoryPermission = 'view' | 'store' | 'manage';

/** Lists a factory edits in its settings, used as choices in forms. */
export const SETTING_LISTS = ['units', 'categories', 'reject_reasons'] as const;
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
  hasStock: boolean;
  fields: FactoryField[];
}

/** What is typed on each line, in order. */
export type LineColumn = 'lot' | 'qty' | 'rejected' | 'reject_reason' | 'rate' | 'counted';

export interface DocumentKind {
  label: string;
  plural: string;
  prefix: string;
  permission: FactoryPermission;
  /** Bought from or sold to somebody. */
  hasParty: boolean;
  /** The paper this one can be made from. */
  parent?: string;
  /** Moves stock in one place, chosen at the top of the form. */
  hasPlace: boolean;
  /** Label of the promised date; left out when the paper has none. */
  dueLabel?: string;
  /** Stays open until everything on it has arrived. */
  isOrder: boolean;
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
    hasStock: true,
    fields: [{ key: 'category', label: 'Category', type: 'select', optionsFrom: 'categories' }],
  },
  place: {
    label: 'Store',
    plural: 'Stores',
    codePrefix: 'S',
    permission: 'manage',
    hasStock: false,
    fields: [NOTES],
  },
} satisfies Record<string, MasterKind>;

export const DOCUMENT_KINDS = {
  purchase_order: {
    label: 'Purchase order',
    plural: 'Purchase orders',
    prefix: 'PO',
    permission: 'store',
    hasParty: true,
    hasPlace: false,
    dueLabel: 'Expected by',
    isOrder: true,
    lineColumns: ['qty', 'rate'],
    fields: [NOTES],
  },
  goods_receipt: {
    label: 'Goods receipt',
    plural: 'Goods receipts',
    prefix: 'GRN',
    permission: 'store',
    hasParty: true,
    parent: 'purchase_order',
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
    hasParty: false,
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
    hasParty: false,
    hasPlace: true,
    isOrder: false,
    lineColumns: ['lot', 'counted'],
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

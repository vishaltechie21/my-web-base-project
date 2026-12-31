import type { FactoryField } from './factoryKinds.js';

/** GST of what the factory sells, from a day on. The newest one that has started counts. */
export interface GstRule {
  from: string;
  rate: number;
  /** With a limit, `rate` is for a price up to it for one piece, and `rate_above` for more. */
  upto?: number;
  rate_above?: number;
}

export interface GstSettings {
  /** `regular` charges GST, `composition` may not, `none` has no GSTIN. Null until it is chosen. */
  scheme: 'regular' | 'composition' | 'none' | null;
  gstin: string;
  /** From the GSTIN. */
  state_code: string;
  rules: GstRule[];
  /** Asks for an e-way bill when a bill is above this. States may set another limit for goods that stay inside. */
  eway_limit: number;
}

/** What a factory can change for itself. One JSON row in `fac_masters`, kind `setting`. */
export interface FactorySettings {
  factory_type: string;
  units: string[];
  categories: string[];
  reject_reasons: string[];
  /** Each one is a row of sizes, such as "6, 7, 8, 9". Missing in settings saved before products existed. */
  size_sets?: string[];
  /** How much more than ordered may be received or made, in percent. */
  receive_tolerance: number;
  /** Extra fields, by list or paper. */
  fields: Record<string, FactoryField[]>;
  /** Missing in settings saved before bills existed. */
  gst?: Omit<GstSettings, 'eway_limit'> & { eway_limit?: number };
}

export interface FactoryTemplate {
  label: string;
  /** First list of stages, in the order of the work. */
  stages: string[];
  settings: Omit<FactorySettings, 'factory_type'>;
  /** A first suggestion. The factory checks it with its CA. */
  gst: GstRule[];
}

const NEW_RATES = '2025-09-22';
export const EWAY_LIMIT = 50_000;

/** Starting settings for a type of factory. Everything can be changed afterwards. */
export const FACTORY_TEMPLATES: Record<string, FactoryTemplate> = {
  shoes: {
    label: 'Shoes and footwear',
    gst: [{ from: NEW_RATES, rate: 5, upto: 2500, rate_above: 18 }],
    stages: ['Cutting', 'Stitching', 'Lasting', 'Finishing', 'Packing'],
    settings: {
      units: ['sq ft', 'pair', 'pcs', 'metre', 'kg', 'litre', 'cone', 'roll', 'box'],
      categories: ['Upper leather', 'Lining', 'Synthetic', 'Sole', 'Insole', 'Thread', 'Adhesive', 'Eyelets and trims', 'Packing', 'Other'],
      reject_reasons: ['Hole or cut', 'Colour difference', 'Wrong thickness', 'Wrong size', 'Damaged', 'Other'],
      size_sets: ['6, 7, 8, 9, 10, 11', '3, 4, 5, 6, 7, 8', '39, 40, 41, 42, 43, 44', '11K, 12K, 13K, 1, 2, 3'],
      receive_tolerance: 0,
      fields: {
        material: [
          { key: 'thickness', label: 'Thickness (mm)', type: 'text' },
          { key: 'colour', label: 'Colour', type: 'text' },
        ],
      },
    },
  },
  garments: {
    label: 'Garments',
    gst: [{ from: NEW_RATES, rate: 5, upto: 2500, rate_above: 18 }],
    stages: ['Cutting', 'Sewing', 'Washing', 'Packing'],
    settings: {
      units: ['metre', 'pcs', 'kg', 'cone', 'roll', 'set', 'dozen', 'box'],
      categories: ['Fabric', 'Lining', 'Thread', 'Buttons and zips', 'Elastic and tape', 'Labels', 'Washing chemicals', 'Packing', 'Other'],
      reject_reasons: ['Stain', 'Hole or tear', 'Open seam', 'Shade difference', 'Wrong size', 'Shrinkage', 'Other'],
      size_sets: ['S, M, L, XL, XXL', '28, 30, 32, 34, 36, 38', '38, 40, 42, 44', '2-3Y, 4-5Y, 6-7Y, 8-9Y'],
      receive_tolerance: 0,
      fields: {
        material: [
          { key: 'colour', label: 'Colour', type: 'text' },
          { key: 'gsm', label: 'GSM', type: 'number' },
          { key: 'width', label: 'Width (inch)', type: 'number' },
        ],
      },
    },
  },
  furniture: {
    label: 'Furniture',
    gst: [{ from: NEW_RATES, rate: 18 }],
    stages: ['Cutting', 'Assembly', 'Polishing', 'Packing'],
    settings: {
      units: ['sheet', 'sq ft', 'cu ft', 'running ft', 'pcs', 'kg', 'litre', 'metre', 'set', 'box'],
      categories: ['Wood', 'Plywood and board', 'Laminate and veneer', 'Metal', 'Hardware', 'Adhesive', 'Polish and paint', 'Foam and fabric', 'Packing', 'Other'],
      reject_reasons: ['Crack', 'Warped', 'Scratch', 'Wrong measure', 'Polish defect', 'Loose joint', 'Other'],
      size_sets: ['Single, Double, Queen, King', '2 seater, 3 seater, 5 seater'],
      receive_tolerance: 0,
      fields: {
        material: [
          { key: 'thickness', label: 'Thickness (mm)', type: 'number' },
          { key: 'grade', label: 'Grade or finish', type: 'text' },
        ],
      },
    },
  },
  electronics: {
    label: 'Electronics',
    gst: [{ from: NEW_RATES, rate: 18 }],
    stages: ['PCB Assembly', 'Testing', 'Packaging'],
    settings: {
      units: ['pcs', 'reel', 'metre', 'gram', 'kg', 'set', 'box'],
      categories: ['PCB', 'IC and semiconductor', 'Resistor and capacitor', 'Connector and cable', 'Battery and power', 'Housing', 'Solder and flux', 'Packing', 'Other'],
      reject_reasons: ['Dead', 'Dry solder', 'Short circuit', 'Wrong component', 'Failed test', 'Damaged', 'Other'],
      receive_tolerance: 0,
      fields: {
        material: [
          { key: 'part_no', label: 'Part no.', type: 'text' },
          { key: 'value', label: 'Value or rating', type: 'text' },
          { key: 'make', label: 'Make', type: 'text' },
        ],
      },
    },
  },
  dye: {
    label: 'Dyes and chemicals',
    gst: [{ from: NEW_RATES, rate: 18 }],
    stages: ['Mixing', 'Drying', 'Grinding', 'Packing'],
    settings: {
      units: ['kg', 'gram', 'litre', 'drum', 'bag', 'pcs'],
      categories: ['Dye intermediate', 'Acid', 'Alkali', 'Salt', 'Solvent', 'Auxiliary', 'Packing', 'Other'],
      reject_reasons: ['Low purity', 'Wrong shade', 'Moisture', 'Damaged pack', 'Other'],
      size_sets: ['1 kg, 5 kg, 25 kg'],
      receive_tolerance: 0,
      fields: { material: [{ key: 'purity', label: 'Purity (%)', type: 'number' }, { key: 'cas_no', label: 'CAS no.', type: 'text' }] },
    },
  },
  toys: {
    label: 'Toys and plastic goods',
    gst: [{ from: NEW_RATES, rate: 5 }],
    stages: ['Moulding', 'Painting', 'Assembly', 'Packing'],
    settings: {
      units: ['kg', 'pcs', 'set', 'litre', 'metre', 'box'],
      categories: ['Plastic granules', 'Colour masterbatch', 'Paint', 'Electronics', 'Fasteners', 'Fabric', 'Packing', 'Other'],
      reject_reasons: ['Wrong grade', 'Colour difference', 'Broken', 'Short quantity', 'Other'],
      receive_tolerance: 0,
      fields: { material: [{ key: 'grade', label: 'Grade', type: 'text' }, { key: 'colour', label: 'Colour', type: 'text' }] },
    },
  },
  other: {
    label: 'Other factory',
    gst: [],
    stages: ['Making', 'Finishing', 'Packing'],
    settings: {
      units: ['pcs', 'kg', 'metre', 'litre', 'box'],
      categories: ['Raw material', 'Component', 'Consumable', 'Packing', 'Other'],
      reject_reasons: ['Damaged', 'Wrong item', 'Poor quality', 'Other'],
      receive_tolerance: 0,
      fields: {},
    },
  },
};

/** The GST settings, or the suggestion for this type of factory. */
export const gstOf = ({ gst, factory_type }: FactorySettings): GstSettings =>
  ({ eway_limit: EWAY_LIMIT, ...(gst ?? { scheme: null, gstin: '', state_code: '', rules: FACTORY_TEMPLATES[factory_type]?.gst ?? [] }) });

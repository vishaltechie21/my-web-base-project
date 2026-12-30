import type { FactoryField } from './factoryKinds.js';

/** What a factory can change for itself. One JSON row in `fac_masters`, kind `setting`. */
export interface FactorySettings {
  factory_type: string;
  units: string[];
  categories: string[];
  reject_reasons: string[];
  /** How much more than ordered may be received, in percent. */
  receive_tolerance: number;
  /** Extra fields, by list or paper. */
  fields: Record<string, FactoryField[]>;
}

export interface FactoryTemplate {
  label: string;
  settings: Omit<FactorySettings, 'factory_type'>;
}

/** Starting settings for a type of factory. Everything can be changed afterwards. */
export const FACTORY_TEMPLATES: Record<string, FactoryTemplate> = {
  shoes: {
    label: 'Shoes and footwear',
    settings: {
      units: ['sq ft', 'pair', 'pcs', 'metre', 'kg', 'litre', 'cone', 'roll', 'box'],
      categories: ['Upper leather', 'Lining', 'Synthetic', 'Sole', 'Insole', 'Thread', 'Adhesive', 'Eyelets and trims', 'Packing', 'Other'],
      reject_reasons: ['Hole or cut', 'Colour difference', 'Wrong thickness', 'Wrong size', 'Damaged', 'Other'],
      receive_tolerance: 0,
      fields: {
        material: [
          { key: 'thickness', label: 'Thickness (mm)', type: 'text' },
          { key: 'colour', label: 'Colour', type: 'text' },
        ],
      },
    },
  },
  dye: {
    label: 'Dyes and chemicals',
    settings: {
      units: ['kg', 'gram', 'litre', 'drum', 'bag', 'pcs'],
      categories: ['Dye intermediate', 'Acid', 'Alkali', 'Salt', 'Solvent', 'Auxiliary', 'Packing', 'Other'],
      reject_reasons: ['Low purity', 'Wrong shade', 'Moisture', 'Damaged pack', 'Other'],
      receive_tolerance: 0,
      fields: { material: [{ key: 'purity', label: 'Purity (%)', type: 'number' }, { key: 'cas_no', label: 'CAS no.', type: 'text' }] },
    },
  },
  toys: {
    label: 'Toys and plastic goods',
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
    settings: {
      units: ['pcs', 'kg', 'metre', 'litre', 'box'],
      categories: ['Raw material', 'Component', 'Consumable', 'Packing', 'Other'],
      reject_reasons: ['Damaged', 'Wrong item', 'Poor quality', 'Other'],
      receive_tolerance: 0,
      fields: {},
    },
  },
};

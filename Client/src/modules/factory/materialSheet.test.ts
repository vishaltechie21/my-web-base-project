import { describe, expect, it } from 'vitest';
import { materialRows } from './materialSheet';
import type { FactoryField } from './factoryTypes';

const fields: FactoryField[] = [
  { key: 'category', label: 'Category', type: 'select' },
  { key: 'thickness', label: 'Thickness (mm)', type: 'text' },
];

describe('materialRows', () => {
  it('finds the columns by name, in any order, under a title', () => {
    const rows = materialRows(
      [['Agra Shoes stock list'], ['Item Name', 'UOM', 'Qty', 'Price', 'Thickness (MM)', 'Remarks'], ['Nappa', 'sq ft', '1,25,000', '₹ 120.50', '1.2', 'x'], ['', '', '', '', '', ''], ['Sole', 'pair', '', '', '', '']],
      fields,
    );
    expect(rows).toEqual([
      { row: 3, name: 'Nappa', unit: 'sq ft', opening_qty: '125000', opening_rate: '120.50', data: { thickness: '1.2' } },
      { row: 5, name: 'Sole', unit: 'pair', data: {} },
    ]);
  });

  it('keeps a row without a name, so the server can point at it', () => {
    expect(materialRows([['Name', 'Unit'], ['', 'kg']], fields)).toEqual([{ row: 2, name: '', unit: 'kg', data: {} }]);
  });

  it('finds nothing in a sheet without a name column', () => {
    expect(materialRows([['a', 'b'], ['1', '2']], fields)).toEqual([]);
  });
});

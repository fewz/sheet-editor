import { describe, expect, it } from 'vitest';
import { decimalSeparator } from './format';
import { Table } from './table-model';

const table = (...cells: [string, number][]): Table => ({
  headerRowIndex: 0,
  lastDataRowIndex: cells.length,
  columns: [{ index: 0, letter: 'A', header: 'x', type: 'number' }],
  rows: cells.map(([d, r], i) => ({ rowIndex: i + 1, display: [d], raw: [r] })),
});

describe('decimalSeparator', () => {
  it.each([
    [',', table(['Rp12.000.000', 12000000])],
    [',', table(['Rp. 25.000', 25000])],
    [',', table(['500', 500], ['1.500', 1500])],
    [',', table(['1,5', 1.5])],
    [',', table(['1.234,50', 1234.5])],
    ['.', table(['$1,250.00', 1250])],
    ['.', table(['12,000', 12000])],
    ['.', table(['1.234', 1.234])],
  ])('%s', (sep, t) => expect(decimalSeparator(t, 0)).toBe(sep));
});

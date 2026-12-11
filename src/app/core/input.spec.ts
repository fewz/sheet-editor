import { describe, expect, it } from 'vitest';
import { parseNumber, toCell } from './input';
import { Column } from './table-model';

describe('parseNumber', () => {
  it.each([
    ['12.000.000', 12000000],
    ['12,000,000', 12000000],
    ['Rp 25.000', 25000],
    ['1,5', 1.5],
    ['1.5', 1.5],
    ['1.234,56', 1234.56],
    ['1,234.56', 1234.56],
    ['-300', -300],
    ['', null],
  ])('%s -> %s', (s, n) => expect(parseNumber(s)).toBe(n));
});

describe('toCell', () => {
  const col = (type: Column['type']): Column => ({ index: 0, letter: 'A', header: 'x', type });
  it('keeps text that looks like a number as text', () => expect(toCell(col('text'), '0812345')).toBe("'0812345"));
  it('stops formulas from text', () => expect(toCell(col('text'), '=1+1')).toBe("'=1+1"));
  it('sends numbers as numbers', () => expect(toCell(col('number'), '12.000')).toBe(12000));
  it('sends dates as ISO', () => expect(toCell(col('date'), '2026-12-02T00:00:00')).toBe('2026-12-02'));
});

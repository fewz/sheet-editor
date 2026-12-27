import { describe, expect, it } from 'vitest';
import { groupDigits, numberText, onNumberInput, parseNumber, toCell } from './input';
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

describe('thousand separators', () => {
  it.each([
    ['1234567', ',', '1.234.567'],
    ['1234567', '.', '1,234,567'],
    ['12.0000', ',', '120.000'],
    ['1234,', ',', '1.234,'],
    ['1234,56', ',', '1.234,56'],
    ['-1500', ',', '-1.500'],
    ['-', ',', '-'],
    ['', ',', ''],
    ['999', ',', '999'],
    ['n/a', ',', 'n/a'],
    ['2026-12-01', ',', '2026-12-01'],
  ] as const)('groups %s (decimal %s) as %s', (s, dec, out) => expect(groupDigits(s, dec)).toBe(out));

  it.each([0, 5, 1500, 12000000, -300, 1.5, 123.456, 1234.567, 0.1, 1e-7])('%s survives a round trip', (n) => {
    expect(parseNumber(numberText(n, ','), ',')).toBe(n);
    expect(parseNumber(numberText(n, '.'), '.')).toBe(n);
  });
  it('uses the separator of the column when parsing', () => {
    expect(parseNumber('1,234', ',')).toBe(1.234);
    expect(parseNumber('Rp. 25.000', ',')).toBe(25000);
    expect(parseNumber('n/a', ',')).toBe(null);
  });

  const type = (value: string, caret: number) => {
    const native = document.createElement('input');
    native.value = value;
    native.setSelectionRange(caret, caret);
    const host = { value };
    const text = onNumberInput({ target: host, detail: { event: { target: native } } } as unknown as Event, ',');
    return { text, host: host.value, native: native.value, caret: native.selectionStart };
  };
  it('keeps the cursor at the end while typing', () =>
    expect(type('1.2345', 6)).toEqual({ text: '12.345', host: '12.345', native: '12.345', caret: 6 }));
  it('keeps the cursor at the same digit in the middle', () => expect(type('19.234', 2)).toMatchObject({ text: '19.234', caret: 2 }));
  it('moves the cursor before a separator that was deleted', () => expect(type('1234', 1)).toMatchObject({ text: '1.234', caret: 1 }));
});

describe('toCell', () => {
  const col = (type: Column['type']): Column => ({ index: 0, letter: 'A', header: 'x', type });
  it('keeps text that looks like a number as text', () => expect(toCell(col('text'), '0812345')).toBe("'0812345"));
  it('stops formulas from text', () => expect(toCell(col('text'), '=1+1')).toBe("'=1+1"));
  it('sends numbers as numbers', () => expect(toCell(col('number'), '12.000')).toBe(12000));
  it('sends dates as ISO', () => expect(toCell(col('date'), '2026-12-02T00:00:00')).toBe('2026-12-02'));
});

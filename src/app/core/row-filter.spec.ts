import { describe, expect, it } from 'vitest';
import { cardLayout, formatTotal } from './format';
import { Condition, chipLabel, choiceOptions, conditionKind, filterRows, isoToSerial, matchesSearch, sanitizeConditions } from './row-filter';
import { Column, Row, Table, serialToIso } from './table-model';

const col = (index: number, header: string, type: Column['type'], choices?: string[]): Column => ({
  index,
  letter: String.fromCharCode(65 + index),
  header,
  type,
  choices,
});

// 0 Date, 1 Item, 2 Category (choice), 3 Amount, 4 Paid, 5 Receipt, 6 Note, 7 Calc (formula)
const columns: Column[] = [
  col(0, 'Date', 'date'),
  col(1, 'Item', 'text'),
  col(2, 'Category', 'choice', ['Food', 'Fuel', 'Misc']),
  col(3, 'Amount', 'number'),
  col(4, 'Paid', 'boolean'),
  col(5, 'Receipt', 'photo'),
  col(6, 'Note', 'text'),
  col(7, 'Calc', 'formula'),
];

const row = (rowIndex: number, serial: number | null, item: string, cat: string, amount: number | null, paid: boolean | null, receipt: string, note: string, calc: number | null): Row => ({
  rowIndex,
  display: [
    serial === null ? '' : serialToIso(serial),
    item,
    cat,
    amount === null ? '' : 'Rp' + amount.toLocaleString('id-ID'),
    paid === null ? '' : paid ? 'TRUE' : 'FALSE',
    receipt,
    note,
    calc === null ? '' : String(calc),
  ],
  raw: [serial, item || null, cat || null, amount, paid, receipt || null, note || null, calc],
});

const jun1 = isoToSerial('2026-06-01')!;
const jun15 = isoToSerial('2026-06-15')!;
const jul1 = isoToSerial('2026-07-01')!;

const table: Table = {
  headerRowIndex: 0,
  columns,
  lastDataRowIndex: 5,
  rows: [
    row(1, jun1, 'Bensin Juni', 'Fuel', 50000, true, 'https://drive.google.com/file/d/abcdefghij1/view', 'pertamax', 1),
    row(2, jun15, 'Makan siang', 'Food', 25000, false, '', '', 2),
    row(3, jul1, 'BENSIN Juli', 'Fuel', 75000, true, '', 'dari kantor', 3),
    row(4, jun15 + 0.5, 'Parkir', 'Misc', null, null, '', '', null),
    row(5, null, 'Tanpa tanggal', '', 10000, false, '', 'x', 4),
  ],
};
const layout = cardLayout(columns);
const run = (search: string, conditions: Condition[] = []) => filterRows(table, layout, { search, conditions }).map((r) => r.rowIndex);

describe('isoToSerial', () => {
  it('is the inverse of serialToIso', () => {
    expect(serialToIso(isoToSerial('2026-06-15')!)).toBe('2026-06-15');
    expect(isoToSerial('nope')).toBeNull();
  });
});

describe('search', () => {
  it('returns every row for an empty or blank search', () => {
    expect(run('')).toEqual([1, 2, 3, 4, 5]);
    expect(run('   ')).toEqual([1, 2, 3, 4, 5]);
  });
  it('is case-insensitive', () => expect(run('bensin')).toEqual([1, 3]));
  it('needs every word (any order)', () => {
    expect(run('bensin juni')).toEqual([1]);
    expect(run('juni bensin')).toEqual([1]);
    expect(run('bensin makan')).toEqual([]);
  });
  it('matches the displayed amount text', () => expect(run('50.000')).toEqual([1]));
  it('ignores columns that are not shown on the card', () => {
    expect(run('pertamax')).toEqual([]); // Note is not a card field
  });
  it('matchesSearch works on one row', () => expect(matchesSearch(table.rows[0], layout, ' BENSIN ')).toBe(true));
});

describe('text condition', () => {
  const c = (text: string): Condition => ({ kind: 'text', col: 6, header: 'Note', text });
  it('contains, case-insensitive', () => expect(run('', [c('KANTOR')])).toEqual([3]));
  it('an empty text matches everything', () => expect(run('', [c('')])).toHaveLength(5));
  it('rows with an empty cell do not match a non-empty text', () => expect(run('', [c('a')])).toEqual([1, 3]));
});

describe('choice condition', () => {
  const c = (values: string[]): Condition => ({ kind: 'choice', col: 2, header: 'Category', values });
  it('matches any selected value', () => expect(run('', [c(['Food', 'Misc'])])).toEqual([2, 4]));
  it('no value selected matches everything', () => expect(run('', [c([])])).toHaveLength(5));
  it('empty cells do not match a selected value', () => expect(run('', [c(['Fuel'])])).toEqual([1, 3]));
});

describe('number condition', () => {
  const c = (min: number | null, max: number | null): Condition => ({ kind: 'number', col: 3, header: 'Amount', min, max });
  it('min and max are inclusive', () => expect(run('', [c(25000, 50000)])).toEqual([1, 2]));
  it('min only', () => expect(run('', [c(50000, null)])).toEqual([1, 3]));
  it('max only', () => expect(run('', [c(null, 25000)])).toEqual([2, 5]));
  it('empty cells never match a range', () => {
    expect(run('', [c(0, 1e9)])).toEqual([1, 2, 3, 5]);
    expect(run('', [c(null, 1e9)])).not.toContain(4);
  });
  it('both ends empty is no condition', () => expect(run('', [c(null, null)])).toHaveLength(5));
  it('works on a numeric formula column', () => {
    expect(conditionKind(table, 7)).toBe('number');
    expect(run('', [{ kind: 'number', col: 7, header: 'Calc', min: 2, max: 3 }])).toEqual([2, 3]);
  });
});

describe('date condition', () => {
  const c = (from: number | null, to: number | null): Condition => ({ kind: 'date', col: 0, header: 'Date', from, to });
  it('from and to are inclusive, and a time of day does not matter', () => {
    expect(run('', [c(jun1, jun15)])).toEqual([1, 2, 4]);
  });
  it('from only', () => expect(run('', [c(jun15, null)])).toEqual([2, 3, 4]));
  it('to only', () => expect(run('', [c(null, jun1)])).toEqual([1]));
  it('empty dates never match a range', () => expect(run('', [c(null, jul1)])).not.toContain(5));
});

describe('boolean and photo conditions', () => {
  it('Yes matches only true', () => expect(run('', [{ kind: 'boolean', col: 4, header: 'Paid', value: true }])).toEqual([1, 3]));
  it('No matches false and empty', () => expect(run('', [{ kind: 'boolean', col: 4, header: 'Paid', value: false }])).toEqual([2, 4, 5]));
  it('has photo / no photo', () => {
    expect(run('', [{ kind: 'photo', col: 5, header: 'Receipt', has: true }])).toEqual([1]);
    expect(run('', [{ kind: 'photo', col: 5, header: 'Receipt', has: false }])).toEqual([2, 3, 4, 5]);
  });
});

describe('search and conditions together', () => {
  it('a row must pass both', () => {
    const fuel: Condition = { kind: 'choice', col: 2, header: 'Category', values: ['Fuel'] };
    expect(run('juli', [fuel])).toEqual([3]);
    expect(run('makan', [fuel])).toEqual([]);
  });
  it('several conditions are ANDed', () => {
    const conds: Condition[] = [
      { kind: 'number', col: 3, header: 'Amount', min: 20000, max: null },
      { kind: 'boolean', col: 4, header: 'Paid', value: true },
    ];
    expect(run('', conds)).toEqual([1, 3]);
  });
});

describe('totals follow the filtered rows', () => {
  it('sums only the given rows but keeps the column format', () => {
    const rows = filterRows(table, layout, { search: 'bensin', conditions: [] });
    expect(formatTotal(table, 3, rows)).toBe('Rp125.000');
    expect(formatTotal(table, 3)).toBe('Rp160.000');
  });
});

describe('helpers', () => {
  it('conditionKind treats a formula with text results as text', () => {
    const t: Table = { ...table, rows: [{ rowIndex: 1, display: [], raw: [null, null, null, null, null, null, null, 'abc'] }] };
    expect(conditionKind(t, 7)).toBe('text');
  });
  it('choiceOptions falls back to the distinct values in the tab', () => {
    const t: Table = { ...table, columns: columns.map((c) => (c.index === 2 ? { ...c, choices: [] } : c)) };
    expect(choiceOptions(t, 2)).toEqual(['Food', 'Fuel', 'Misc']);
    expect(choiceOptions(table, 2)).toEqual(['Food', 'Fuel', 'Misc']);
  });
  it('sanitizeConditions drops conditions whose column changed', () => {
    const ok: Condition = { kind: 'text', col: 1, header: 'Item', text: 'a' };
    const moved: Condition = { kind: 'text', col: 1, header: 'Old header', text: 'a' };
    const gone: Condition = { kind: 'text', col: 20, header: 'Item', text: 'a' };
    expect(sanitizeConditions(table, [ok, moved, gone])).toEqual([ok]);
  });
  it('chip labels', () => {
    expect(chipLabel(table, { kind: 'text', col: 6, header: 'Note', text: 'bensin' })).toBe('Note: "bensin"');
    expect(chipLabel(table, { kind: 'choice', col: 2, header: 'Category', values: ['Food', 'Fuel'] })).toBe('Category: Food, Fuel');
    expect(chipLabel(table, { kind: 'choice', col: 2, header: 'Category', values: ['Food', 'Fuel', 'Misc'] })).toBe('Category: Food +2');
    expect(chipLabel(table, { kind: 'number', col: 3, header: 'Amount', min: 10000, max: 50000 })).toBe('Amount: 10.000–50.000');
    expect(chipLabel(table, { kind: 'number', col: 3, header: 'Amount', min: 10000, max: null })).toBe('Amount: from 10.000');
    expect(chipLabel(table, { kind: 'number', col: 3, header: 'Amount', min: null, max: 50000 })).toBe('Amount: up to 50.000');
    expect(chipLabel(table, { kind: 'date', col: 0, header: 'Date', from: jun1, to: jun15 })).toBe('Date: 1 Jun 2026–15 Jun 2026');
    expect(chipLabel(table, { kind: 'date', col: 0, header: 'Date', from: null, to: jun15 })).toBe('Date: until 15 Jun 2026');
    expect(chipLabel(table, { kind: 'boolean', col: 4, header: 'Paid', value: false })).toBe('Paid: No');
    expect(chipLabel(table, { kind: 'photo', col: 5, header: 'Receipt', has: true })).toBe('Receipt: has photo');
  });
});

import { describe, expect, it } from 'vitest';
import { buildTable, columnLetter, driveFileId, RawCell, sameRow, serialToIso, columnTotal } from './table-model';

const t = (s: string): RawCell => ({ formattedValue: s, effectiveValue: { stringValue: s }, userEnteredValue: { stringValue: s } });
const n = (v: number, f = String(v)): RawCell => ({ formattedValue: f, effectiveValue: { numberValue: v } });
const d = (serial: number, f: string): RawCell => ({ formattedValue: f, effectiveValue: { numberValue: serial }, effectiveFormat: { numberFormat: { type: 'DATE' } } });
const fx = (v: number): RawCell => ({ formattedValue: String(v), effectiveValue: { numberValue: v }, userEnteredValue: { formulaValue: '=SUM(C4:C1000)' } });

// Shape of the "Pengeluaran" tab from Transaksi Laundry.xlsx
const laundry: RawCell[][] = [
  [t('Pengeluaran Laundry L24 Jember')],
  [],
  [t('Tanggal'), t('Deskripsi'), t('Total'), t('URL Nota / Bukti'), t('Notes'), {}, {}, t('Total Pengeluaran')],
  [d(46347, '21/11/2026'), t('Beli Thermal Printer'), n(225000, 'Rp225.000'), t('https://drive.google.com/file/d/1e3nhZL4RBUdD0qlsoPo0cvaCTQ-caeNc/view?usp=drive_link'), {}, {}, {}, fx(14108000)],
  [d(46358, '02/12/2026'), t('DP Interior L24'), n(12000000, 'Rp12.000.000'), t('https://drive.google.com/file/d/1ct1VVONXrk8VQC1cfZPf3gNHMpd9KzO1/view?usp=drive_link'), t('Total Deal 22,5 sisa 10,5')],
  [d(46363, '07/12/2026'), t('Logo l24'), n(1500000), t('https://drive.google.com/file/d/1ErHMzwtj7a2InrJnGhfCtFMlOWSqV6ob/view?usp=drivesdk')],
  [d(46363, '07/12/2026'), t('Cutting meja kasir'), n(383000), t('https://drive.google.com/file/d/1b-wSvebzQcctxGVK4PciOD7FiFhGHRXY/view?usp=drivesdk'), {}, {}, {}, t('Sisa Saldo')],
];

describe('buildTable on the laundry sheet', () => {
  const table = buildTable(laundry);
  it('keeps the title above the table', () => expect(table.title).toMatch(/laundry/i));
  it('skips the title and finds headers on row 3', () => expect(table.headerRowIndex).toBe(2));
  it('stops the table at the first empty header (A:E, not H)', () => {
    expect(table.columns.map((c) => c.letter)).toEqual(['A', 'B', 'C', 'D', 'E']);
  });
  it('detects field types', () => {
    expect(table.columns.map((c) => c.type)).toEqual(['date', 'text', 'number', 'photo', 'text']);
  });
  it('keeps rows with their sheet row index', () => {
    expect(table.rows.map((r) => r.rowIndex)).toEqual([3, 4, 5, 6]);
    expect(table.lastDataRowIndex).toBe(6);
  });
  it('sums the number column', () => expect(columnTotal(table, 2)).toBe(14108000));
  it('honours a manual header row', () => expect(buildTable(laundry, 0).headerRowIndex).toBe(0));
});

describe('helpers', () => {
  it('reads Drive ids', () => {
    expect(driveFileId('https://drive.google.com/file/d/1ErHMzwtj7a2InrJnGhfCtFMlOWSqV6ob/view?usp=drivesdk')).toBe('1ErHMzwtj7a2InrJnGhfCtFMlOWSqV6ob');
    expect(driveFileId('https://drive.google.com/open?id=1ErHMzwtj7a2InrJnGhfCtFMlOWSqV6ob')).toBe('1ErHMzwtj7a2InrJnGhfCtFMlOWSqV6ob');
    expect(driveFileId('hello')).toBeNull();
  });
  it('makes column letters', () => {
    expect([0, 25, 26, 27, 701, 702].map(columnLetter)).toEqual(['A', 'Z', 'AA', 'AB', 'ZZ', 'AAA']);
  });
  it('converts date serials', () => expect(serialToIso(46358)).toBe('2026-12-02'));
  it('compares rows', () => {
    expect(sameRow(['a', 'b'], ['a', 'b', ''])).toBe(true);
    expect(sameRow(['a', 'b'], ['a', 'c'])).toBe(false);
  });
});

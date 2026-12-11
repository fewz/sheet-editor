/**
 * Pure search / filter logic for the row list. No Angular here, so it is easy to unit test.
 *
 * Search looks only at the fields shown on the list card (display text).
 * Conditions work on any column of the tab, combined with AND. Number and date conditions compare the raw
 * value (number / date serial), never the formatted text.
 */
import { CardLayout, formatLike } from './format';
import { Column, Row, Table, serialToIso } from './table-model';

export type Condition =
  | { kind: 'text'; col: number; header: string; text: string }
  | { kind: 'choice'; col: number; header: string; values: string[] }
  | { kind: 'number'; col: number; header: string; min: number | null; max: number | null }
  /** `from` / `to` are Google Sheets date serials (whole days). */
  | { kind: 'date'; col: number; header: string; from: number | null; to: number | null }
  | { kind: 'boolean'; col: number; header: string; value: boolean }
  | { kind: 'photo'; col: number; header: string; has: boolean };

export type ConditionKind = Condition['kind'];

export interface RowFilter {
  search: string;
  conditions: Condition[];
}

/** Which input / matching rule a column uses. A formula column is numeric only when all its filled cells are numbers. */
export function conditionKind(table: Table, colPos: number): ConditionKind {
  const col = table.columns[colPos];
  switch (col?.type) {
    case 'number':
      return 'number';
    case 'date':
      return 'date';
    case 'boolean':
      return 'boolean';
    case 'photo':
      return 'photo';
    case 'choice':
      return 'choice';
    case 'formula': {
      const filled = table.rows.map((r) => r.raw[colPos]).filter((v) => v !== null && v !== '');
      return filled.length > 0 && filled.every((v) => typeof v === 'number') ? 'number' : 'text';
    }
    default:
      return 'text';
  }
}

/** Values to offer for a choice column: the dropdown values, or (if there are none) the distinct values found in the tab. */
export function choiceOptions(table: Table, colPos: number): string[] {
  const col: Column | undefined = table.columns[colPos];
  if (col?.choices?.length) return col.choices;
  const seen = new Set<string>();
  for (const r of table.rows) if (r.display[colPos]) seen.add(r.display[colPos]);
  return [...seen].sort((a, b) => a.localeCompare(b));
}

/** yyyy-mm-dd to Google Sheets date serial (days since 1899-12-30). */
export function isoToSerial(iso: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return null;
  return Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000 + 25569;
}

function words(search: string): string[] {
  return search.toLowerCase().split(/\s+/).filter(Boolean);
}

/** Every word must appear (case-insensitive) in the display text of the card fields. */
export function matchesSearch(row: Row, layout: CardLayout, search: string): boolean {
  const ws = words(search);
  if (!ws.length) return true;
  const positions = [layout.title, layout.subtitle, layout.extra, layout.amount].filter((p): p is number => p !== null);
  const hay = positions.map((p) => row.display[p] ?? '').join(' ').toLowerCase();
  return ws.every((w) => hay.includes(w));
}

export function matchesCondition(row: Row, c: Condition): boolean {
  const raw = row.raw[c.col] ?? null;
  const display = row.display[c.col] ?? '';
  switch (c.kind) {
    case 'text': {
      const q = c.text.trim().toLowerCase();
      return !q || display.toLowerCase().includes(q);
    }
    case 'choice':
      return c.values.length === 0 || c.values.includes(display);
    case 'number':
      if (c.min === null && c.max === null) return true;
      if (typeof raw !== 'number') return false;
      return (c.min === null || raw >= c.min) && (c.max === null || raw <= c.max);
    case 'date': {
      if (c.from === null && c.to === null) return true;
      if (typeof raw !== 'number') return false;
      const day = Math.floor(raw); // ignore a time of day
      return (c.from === null || day >= c.from) && (c.to === null || day <= c.to);
    }
    case 'boolean':
      return (raw === true) === c.value;
    case 'photo':
      return (display.trim() !== '') === c.has;
  }
}

export function matchesConditions(row: Row, conditions: Condition[]): boolean {
  return conditions.every((c) => matchesCondition(row, c));
}

/** True when the search text or at least one condition narrows the list. */
export function isFiltering(f: RowFilter): boolean {
  return f.search.trim() !== '' || f.conditions.length > 0;
}

/** Rows that pass both the search and every condition, in table order. */
export function filterRows(table: Table, layout: CardLayout, f: RowFilter): Row[] {
  if (!isFiltering(f)) return table.rows;
  return table.rows.filter((r) => matchesSearch(r, layout, f.search) && matchesConditions(r, f.conditions));
}

/** Drops conditions whose column is gone or changed (same position and header are required). */
export function sanitizeConditions(table: Table, conditions: Condition[]): Condition[] {
  return conditions.filter((c) => table.columns[c.col]?.header === c.header && conditionKind(table, c.col) === c.kind);
}

function short(s: string): string {
  return s.length > 20 ? s.slice(0, 19) + '…' : s;
}

function dateText(serial: number): string {
  return new Date(serialToIso(serial)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** Text of the chip for a condition, for example `Amount: 10.000–50.000` or `Category: Food +2`. */
export function chipLabel(table: Table, c: Condition): string {
  const h = c.header;
  switch (c.kind) {
    case 'text':
      return `${h}: "${short(c.text.trim())}"`;
    case 'choice':
      return c.values.length <= 2 ? `${h}: ${short(c.values.join(', '))}` : `${h}: ${short(c.values[0])} +${c.values.length - 1}`;
    case 'number': {
      const f = (n: number) => formatLike(table, c.col, n, false);
      if (c.min !== null && c.max !== null) return `${h}: ${f(c.min)}–${f(c.max)}`;
      return c.min !== null ? `${h}: from ${f(c.min)}` : `${h}: up to ${f(c.max!)}`;
    }
    case 'date':
      if (c.from !== null && c.to !== null) return `${h}: ${dateText(c.from)}–${dateText(c.to)}`;
      return c.from !== null ? `${h}: from ${dateText(c.from)}` : `${h}: until ${dateText(c.to!)}`;
    case 'boolean':
      return `${h}: ${c.value ? 'Yes' : 'No'}`;
    case 'photo':
      return `${h}: ${c.has ? 'has photo' : 'no photo'}`;
  }
}

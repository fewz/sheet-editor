import { Column, Row, Table, columnTotal } from './table-model';

/**
 * The decimal separator of a number column, read from how its own cells look; the thousand separator is the other one.
 * Falls back to the phone's language when no cell shows a separator.
 */
export function decimalSeparator(table: Table, colPos: number): '.' | ',' {
  const other = (c: string) => (c === '.' ? ',' : '.');
  for (const r of table.rows) {
    const raw = r.raw[colPos];
    if (typeof raw !== 'number') continue;
    const d = (r.display[colPos] ?? '').replace(/[^\d.,]/g, '').replace(/^[.,]+|[.,]+$/g, '');
    const last = /[.,](?=\d*$)/.exec(d)?.[0];
    if (!last) continue;
    const grouped = /^\d{1,3}(?:\.\d{3})+$|^\d{1,3}(?:,\d{3})+$/.test(d) && Math.abs(raw) >= 999.5;
    return (grouped ? other(last) : last) as '.' | ',';
  }
  return (1.5).toLocaleString().includes(',') ? ',' : '.';
}

/**
 * Formats a number like the column's own cells look ("Rp12.000.000", "$1,250.00", "1.500").
 * `affixes: false` leaves out the currency prefix / suffix (used in filter chips).
 */
export function formatLike(table: Table, colPos: number, value: number, affixes = true): string {
  const sample = table.rows.map((r) => r.display[colPos]).find((d) => /\d/.test(d ?? '')) ?? '';
  const prefix = /^[^\d-]*/.exec(sample)?.[0] ?? '';
  const suffix = /[^\d]*$/.exec(sample)?.[0] ?? '';
  const dotThousands = decimalSeparator(table, colPos) === ',';
  const decimals = Number.isInteger(value) ? 0 : 2;
  const n = value.toLocaleString(dotThousands ? 'id-ID' : 'en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return affixes ? `${prefix}${n}${suffix}` : n;
}

/** Formats a column total. Pass `rows` to total only some rows (the filtered list); the format is still taken from the whole table. */
export function formatTotal(table: Table, colPos: number, rows: Row[] = table.rows): string {
  return formatLike(table, colPos, columnTotal({ ...table, rows }, colPos));
}

/** Column positions used for the list cards: title, subtitle, amount, photo. */
export interface CardLayout {
  title: number;
  subtitle: number | null;
  amount: number | null;
  extra: number | null;
  photo: number | null;
}

export function cardLayout(columns: Column[]): CardLayout {
  const pos = (pred: (c: Column) => boolean, skip: number[] = []) => {
    const i = columns.findIndex((c, idx) => pred(c) && !skip.includes(idx));
    return i < 0 ? null : i;
  };
  const date = pos((c) => c.type === 'date');
  const amount = pos((c) => c.type === 'number');
  const photo = pos((c) => c.type === 'photo');
  const used = [date, amount, photo].filter((x): x is number => x !== null);
  const title = pos((c) => c.type === 'text' || c.type === 'choice', used) ?? pos(() => true, used) ?? 0;
  const extra = pos((c) => c.type === 'text' || c.type === 'choice', [...used, title]);
  return { title, subtitle: date, amount, extra, photo };
}

export function rowTitle(table: Table, row: Row): string {
  const l = cardLayout(table.columns);
  return row.display[l.title] || `Row ${row.rowIndex + 1}`;
}

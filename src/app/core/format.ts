import { Column, Row, Table, columnTotal } from './table-model';

/**
 * Formats a number like the column's own cells look ("Rp12.000.000", "$1,250.00", "1.500").
 * `affixes: false` leaves out the currency prefix / suffix (used in filter chips).
 */
export function formatLike(table: Table, colPos: number, value: number, affixes = true): string {
  const sample = table.rows.map((r) => r.display[colPos]).find((d) => /\d/.test(d ?? '')) ?? '';
  const prefix = /^[^\d-]*/.exec(sample)?.[0] ?? '';
  const suffix = /[^\d]*$/.exec(sample)?.[0] ?? '';
  const dotThousands = /\d\.\d{3}(?!\d)/.test(sample) || /,\d{1,2}$/.test(sample.replace(suffix, ''));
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

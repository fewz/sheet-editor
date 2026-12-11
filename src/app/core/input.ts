import { Column } from './table-model';
import { CellInput, asText } from './sheets.service';

/** Parses what the user typed in a number field: "12.000.000", "12,000,000", "1,5", "Rp 25.000". */
export function parseNumber(s: string): number | null {
  let v = s.replace(/[^\d.,-]/g, '');
  if (!v || v === '-') return null;
  const lastDot = v.lastIndexOf('.');
  const lastComma = v.lastIndexOf(',');
  if (lastDot >= 0 && lastComma >= 0) {
    const dec = lastDot > lastComma ? '.' : ',';
    v = v.split(dec === '.' ? ',' : '.').join('').replace(dec, '.');
  } else if (lastDot >= 0) {
    if (/^-?\d{1,3}(\.\d{3})+$/.test(v)) v = v.replace(/\./g, '');
  } else if (lastComma >= 0) {
    v = /^-?\d{1,3}(,\d{3})+$/.test(v) ? v.replace(/,/g, '') : v.replace(',', '.');
  }
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/** Form value (string or boolean) to what we send to Sheets with USER_ENTERED. */
export function toCell(col: Column, v: string | boolean | null): CellInput {
  if (v === null || v === '') return '';
  switch (col.type) {
    case 'number':
      return typeof v === 'string' ? (parseNumber(v) ?? asText(v)) : '';
    case 'boolean':
      return !!v;
    case 'date':
      return String(v).slice(0, 10); // yyyy-mm-dd, Sheets turns it into a real date
    default:
      return asText(String(v));
  }
}

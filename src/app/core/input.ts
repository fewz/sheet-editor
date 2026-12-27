import { Column } from './table-model';
import { CellInput, asText } from './sheets.service';

export type DecimalSep = '.' | ',';

/** Adds thousand separators to a number being typed: "1234567,5" -> "1.234.567,5". Anything that is not a plain number is left as is. */
export function groupDigits(s: string, dec: DecimalSep): string {
  if (!/^\s*-?[\d.,\s]*$/.test(s)) return s;
  const [int, ...rest] = s.split(dec);
  const digits = int.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  const grouped = digits.replace(/\B(?=(\d{3})+$)/g, dec === ',' ? '.' : ',');
  return (s.includes('-') ? '-' : '') + grouped + (rest.length ? dec + rest.join('').replace(/\D/g, '') : '');
}

/** A number as editable text with thousand separators. parseNumber with the same separator reads back the same value. */
export function numberText(n: number, dec: DecimalSep): string {
  const s = String(n);
  const plain = s.includes('e') ? n.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 20 }) : s;
  return groupDigits(plain.replace('.', dec), dec);
}

/** Handles ionInput of a number field: regroups the digits, keeps the cursor at the same digit and returns the new text. */
export function onNumberInput(ev: Event, dec: DecimalSep): string {
  const host = ev.target as unknown as { value?: string | number | null }; // the ion-input
  const typed = String(host.value ?? '');
  const text = groupDigits(typed, dec);
  if (text === typed) return text;
  const native = (ev as CustomEvent<{ event?: Event }>).detail?.event?.target as HTMLInputElement | null | undefined;
  const caret = native?.selectionStart ?? typed.length;
  const counts = (c: string) => /[\d-]/.test(c) || c === dec;
  let left = [...typed.slice(0, caret)].filter(counts).length;
  let pos = 0;
  while (pos < text.length && left > 0) if (counts(text[pos++])) left--;
  host.value = text;
  if (native) {
    native.value = text;
    native.setSelectionRange(pos, pos);
  }
  return text;
}

/**
 * Parses what the user typed in a number field: "12.000.000", "12,000,000", "1,5", "Rp 25.000".
 * Pass the column's decimal separator when it is known; without it the meaning of "." and "," is guessed.
 */
export function parseNumber(s: string, dec?: DecimalSep): number | null {
  if (dec) {
    const t = s.replace(/^[^\d.,-]+\.?/, '').replace(/[^\d.,-]/g, '');
    if (!/\d/.test(t)) return null;
    const n = Number(t.split(dec === ',' ? '.' : ',').join('').replace(dec, '.'));
    return Number.isFinite(n) ? n : null;
  }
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
export function toCell(col: Column, v: string | boolean | null, dec?: DecimalSep): CellInput {
  if (v === null || v === '') return '';
  switch (col.type) {
    case 'number':
      return typeof v === 'string' ? (parseNumber(v, dec) ?? asText(v)) : '';
    case 'boolean':
      return !!v;
    case 'date':
      return String(v).slice(0, 10); // yyyy-mm-dd, Sheets turns it into a real date
    default:
      return asText(String(v));
  }
}

/**
 * Pure functions that turn raw Google Sheets grid data into a "table":
 * header row, columns with detected types, and data rows.
 * No Angular or network code here, so it is easy to unit test.
 */

export type FieldType = 'text' | 'number' | 'date' | 'photo' | 'url' | 'choice' | 'boolean' | 'formula';

/** One cell as returned by spreadsheets.get with includeGridData (only the fields we request). */
export interface RawCell {
  formattedValue?: string;
  effectiveValue?: { numberValue?: number; stringValue?: string; boolValue?: boolean };
  userEnteredValue?: { formulaValue?: string; numberValue?: number; stringValue?: string; boolValue?: boolean };
  effectiveFormat?: { numberFormat?: { type?: string; pattern?: string } };
  dataValidation?: {
    condition?: { type?: string; values?: { userEnteredValue?: string }[] };
  };
}

export interface Column {
  /** 0-based sheet column index (A = 0). */
  index: number;
  letter: string;
  header: string;
  type: FieldType;
  /** For 'choice' columns: the allowed values from the sheet's dropdown. */
  choices?: string[];
}

export interface Row {
  /** 0-based sheet row index. Row 4 in Sheets is index 3. */
  rowIndex: number;
  /** Formatted value per table column (same order as Table.columns). Used for display and for the "row changed?" check. */
  display: string[];
  /** Raw value per table column: number for numbers/dates (serial), boolean, or string. */
  raw: (string | number | boolean | null)[];
}

export interface Table {
  /** Text of the cells above the header row ("Pengeluaran Laundry L24 Jember"). */
  title?: string;
  headerRowIndex: number;
  columns: Column[];
  rows: Row[];
  /** 0-based index of the last row that has any value in the table columns (headerRowIndex when empty). */
  lastDataRowIndex: number;
}

const DRIVE_FILE_RE = /drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:[^#]*&)?id=)([\w-]{10,})/;

export function driveFileId(value: string | null | undefined): string | null {
  if (!value) return null;
  const m = DRIVE_FILE_RE.exec(value);
  return m ? m[1] : null;
}

export function columnLetter(index: number): string {
  let s = '';
  let n = index + 1;
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function isEmpty(c: RawCell | undefined): boolean {
  return !c || c.formattedValue === undefined || c.formattedValue === '';
}

function isTextCell(c: RawCell | undefined): boolean {
  return !!c && !isEmpty(c) && !c.userEnteredValue?.formulaValue && c.effectiveValue?.stringValue !== undefined;
}

/**
 * Header row = the first row (within the first 20) that has at least 2 text cells next to each other
 * and at least one non-empty row below it. Title rows ("Pengeluaran Laundry L24 Jember" alone in A1) are skipped
 * because they have only one cell.
 */
export function detectHeaderRow(grid: RawCell[][]): number {
  const limit = Math.min(grid.length, 20);
  for (let r = 0; r < limit; r++) {
    const row = grid[r] ?? [];
    let run = 0;
    let best = 0;
    for (let c = 0; c < row.length; c++) {
      run = isTextCell(row[c]) ? run + 1 : 0;
      best = Math.max(best, run);
    }
    if (best >= 2) {
      const hasBelow = grid.slice(r + 1).some((rw) => (rw ?? []).some((cell) => !isEmpty(cell)));
      if (hasBelow || r === grid.length - 1) return r;
    }
  }
  return 0;
}

/** The table spans from the first non-empty header cell to the cell before the first empty header cell. */
export function detectTableSpan(headerRow: RawCell[]): { start: number; end: number } {
  let start = headerRow.findIndex((c) => !isEmpty(c));
  if (start < 0) return { start: 0, end: -1 };
  let end = start;
  while (end + 1 < headerRow.length && !isEmpty(headerRow[end + 1])) end++;
  return { start, end };
}

const PHOTO_HINT = /(foto|photo|gambar|image|bukti|nota|receipt|struk|lampiran|attachment)/i;
const DATE_HINT = /(tanggal|tgl|date|waktu|time)/i;

export function inferType(header: string, cells: (RawCell | undefined)[]): { type: FieldType; choices?: string[] } {
  const filled = cells.filter((c): c is RawCell => !isEmpty(c));

  // A dropdown or checkbox on the column wins, even if it is mostly empty.
  const withRule = cells.find((c) => c?.dataValidation?.condition?.type);
  const rule = withRule?.dataValidation?.condition;
  if (rule?.type === 'BOOLEAN') return { type: 'boolean' };
  if (rule?.type === 'ONE_OF_LIST') {
    return { type: 'choice', choices: (rule.values ?? []).map((v) => v.userEnteredValue ?? '').filter((v) => v !== '') };
  }

  if (filled.length === 0) {
    if (PHOTO_HINT.test(header) && /url|link|foto|photo|bukti/i.test(header)) return { type: 'photo' };
    if (DATE_HINT.test(header)) return { type: 'date' };
    return { type: 'text' };
  }

  const share = (pred: (c: RawCell) => boolean) => filled.filter(pred).length / filled.length;

  if (share((c) => !!c.userEnteredValue?.formulaValue) >= 0.5) return { type: 'formula' };
  if (share((c) => /DATE/.test(c.effectiveFormat?.numberFormat?.type ?? '')) >= 0.6) return { type: 'date' };
  if (share((c) => c.effectiveValue?.boolValue !== undefined) >= 0.6) return { type: 'boolean' };
  if (share((c) => c.effectiveValue?.numberValue !== undefined) >= 0.6) return { type: 'number' };
  if (share((c) => !!driveFileId(c.formattedValue)) >= 0.6) return { type: 'photo' };
  if (share((c) => /^https?:\/\//i.test(c.formattedValue ?? '')) >= 0.6) return { type: 'url' };
  return { type: 'text' };
}

function rawValue(c: RawCell | undefined): string | number | boolean | null {
  if (!c || isEmpty(c)) return null;
  const ev = c.effectiveValue ?? {};
  if (ev.numberValue !== undefined) return ev.numberValue;
  if (ev.boolValue !== undefined) return ev.boolValue;
  return ev.stringValue ?? c.formattedValue ?? null;
}

export function buildTable(grid: RawCell[][], headerOverride?: number | null): Table {
  const headerRowIndex = headerOverride ?? detectHeaderRow(grid);
  const headerCells = grid[headerRowIndex] ?? [];
  const { start, end } = detectTableSpan(headerCells);
  const dataGrid = grid.slice(headerRowIndex + 1);

  const columns: Column[] = [];
  for (let c = start; c <= end; c++) {
    const header = headerCells[c]?.formattedValue ?? columnLetter(c);
    const { type, choices } = inferType(header, dataGrid.map((r) => r?.[c]));
    columns.push({ index: c, letter: columnLetter(c), header, type, choices });
  }

  const rows: Row[] = [];
  let lastDataRowIndex = headerRowIndex;
  dataGrid.forEach((r, i) => {
    const cells = columns.map((col) => r?.[col.index]);
    if (cells.every((c) => isEmpty(c))) return;
    const rowIndex = headerRowIndex + 1 + i;
    lastDataRowIndex = rowIndex;
    rows.push({ rowIndex, display: cells.map((c) => c?.formattedValue ?? ''), raw: cells.map(rawValue) });
  });

  const title = grid
    .slice(0, headerRowIndex)
    .flatMap((r) => (r ?? []).map((c) => c?.formattedValue ?? ''))
    .filter((v) => v !== '')
    .join(' ');
  return { title, headerRowIndex, columns, rows, lastDataRowIndex };
}

/** Google Sheets date serial (days since 1899-12-30) to yyyy-mm-dd. */
export function serialToIso(serial: number): string {
  const ms = Math.round((serial - 25569) * 86400 * 1000);
  return new Date(ms).toISOString().slice(0, 10);
}

/** Sum of a number column, ignoring empty and text cells. */
export function columnTotal(table: Table, colPos: number): number {
  return table.rows.reduce((s, r) => (typeof r.raw[colPos] === 'number' ? s + (r.raw[colPos] as number) : s), 0);
}

/** True when the row on the server still shows what the user saw when they opened it. */
export function sameRow(seen: string[], current: string[]): boolean {
  const n = Math.max(seen.length, current.length);
  for (let i = 0; i < n; i++) if ((seen[i] ?? '') !== (current[i] ?? '')) return false;
  return true;
}

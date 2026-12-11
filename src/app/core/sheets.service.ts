import { Injectable, inject } from '@angular/core';
import { GoogleApi } from './google-api.service';
import { MAX_ROWS } from './config';
import { Column, RawCell, columnLetter } from './table-model';

const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';

export interface Tab {
  sheetId: number;
  title: string;
  index: number;
  rowCount: number;
  columnCount: number;
}

export type CellInput = string | number | boolean | null;

/** 'My Tab'!A4:E4 with the tab name quoted the way Sheets expects. */
export function a1(tab: string, range: string): string {
  return `'${tab.replace(/'/g, "''")}'!${range}`;
}

/** Text that Sheets would otherwise turn into a formula, number or date gets a leading apostrophe. */
export function asText(v: string): string {
  return /^[=+@]/.test(v) || /^-?[\d.,/\s:-]+$/.test(v) ? `'${v}` : v;
}

@Injectable({ providedIn: 'root' })
export class SheetsService {
  private api = inject(GoogleApi);

  async tabs(spreadsheetId: string): Promise<Tab[]> {
    const fields = 'sheets.properties(sheetId,title,index,hidden,sheetType,gridProperties(rowCount,columnCount))';
    const res = await this.api.json<{ sheets: { properties: Tab & { hidden?: boolean; sheetType?: string; gridProperties: { rowCount: number; columnCount: number } } }[] }>(
      `${SHEETS}/${spreadsheetId}?fields=${encodeURIComponent(fields)}`,
    );
    return res.sheets
      .map((s) => s.properties)
      .filter((p) => !p.hidden && (p.sheetType ?? 'GRID') === 'GRID')
      .map((p) => ({ sheetId: p.sheetId, title: p.title, index: p.index, rowCount: p.gridProperties.rowCount, columnCount: p.gridProperties.columnCount }));
  }

  /** Cell values, formats, formulas and dropdown rules for the first MAX_ROWS rows of a tab. */
  async grid(spreadsheetId: string, tab: Tab): Promise<{ grid: RawCell[][]; truncated: boolean }> {
    const rows = Math.min(tab.rowCount, MAX_ROWS);
    const lastCol = columnLetter(Math.max(0, Math.min(tab.columnCount, 52) - 1));
    const fields =
      'sheets(data(rowData(values(formattedValue,effectiveValue,userEnteredValue(formulaValue),effectiveFormat(numberFormat(type)),dataValidation(condition)))))';
    const p = new URLSearchParams({ ranges: a1(tab.title, `A1:${lastCol}${rows}`), includeGridData: 'true', fields });
    const res = await this.api.json<{ sheets: { data: { rowData?: { values?: RawCell[] }[] }[] }[] }>(`${SHEETS}/${spreadsheetId}?${p}`);
    const rowData = res.sheets?.[0]?.data?.[0]?.rowData ?? [];
    return { grid: rowData.map((r) => r.values ?? []), truncated: tab.rowCount > MAX_ROWS };
  }

  /** The row as it is on the server now (formatted, table columns only). */
  async readRow(spreadsheetId: string, tab: Tab, rowIndex: number, columns: Column[]): Promise<string[]> {
    const first = columns[0].letter;
    const last = columns[columns.length - 1].letter;
    const r = rowIndex + 1;
    const res = await this.api.json<{ values?: string[][] }>(
      `${SHEETS}/${spreadsheetId}/values/${encodeURIComponent(a1(tab.title, `${first}${r}:${last}${r}`))}?valueRenderOption=FORMATTED_VALUE`,
    );
    return res.values?.[0] ?? [];
  }

  /** Writes the given column values into one row. Formula columns are never written. */
  async writeRow(spreadsheetId: string, tab: Tab, rowIndex: number, columns: Column[], values: CellInput[]): Promise<void> {
    if (rowIndex >= tab.rowCount) {
      await this.api.post(`${SHEETS}/${spreadsheetId}:batchUpdate`, {
        requests: [{ appendDimension: { sheetId: tab.sheetId, dimension: 'ROWS', length: rowIndex - tab.rowCount + 50 } }],
      });
      tab.rowCount = rowIndex + 50;
    }
    const data = columns
      .map((col, i) => ({ col, v: values[i] }))
      .filter(({ col }) => col.type !== 'formula')
      .map(({ col, v }) => ({ range: a1(tab.title, `${col.letter}${rowIndex + 1}`), values: [[v ?? '']] }));
    await this.api.post(`${SHEETS}/${spreadsheetId}/values:batchUpdate`, { valueInputOption: 'USER_ENTERED', data });
  }

  /**
   * Removes the table's cells in this row and shifts the cells below up.
   * Cells outside the table (totals, notes beside it) are not touched.
   */
  async deleteRow(spreadsheetId: string, tab: Tab, rowIndex: number, columns: Column[]): Promise<void> {
    await this.api.post(`${SHEETS}/${spreadsheetId}:batchUpdate`, {
      requests: [
        {
          deleteRange: {
            range: {
              sheetId: tab.sheetId,
              startRowIndex: rowIndex,
              endRowIndex: rowIndex + 1,
              startColumnIndex: columns[0].index,
              endColumnIndex: columns[columns.length - 1].index + 1,
            },
            shiftDimension: 'ROWS',
          },
        },
      ],
    });
  }
}

import { Injectable, computed, inject, signal } from '@angular/core';
import { DriveService, SheetFile } from './drive.service';
import { CellInput, SheetsService, Tab } from './sheets.service';
import { isLaundrySheet, resolvePhotoFolder } from './photo-folder';
import { PrefsService, SheetSettings } from './prefs.service';
import { Row, Table, buildTable, sameRow } from './table-model';

export class RowChangedError extends Error {
  constructor() {
    super('This row was changed by someone else. The list has been reloaded, please check it and try again.');
  }
}

interface CachedTab {
  table: Table;
  tab: Tab;
  at: number;
}

/**
 * State for the sheet that is open: file info, tabs, the table of the selected tab,
 * and the add / edit / delete operations with the "row changed?" check.
 */
@Injectable({ providedIn: 'root' })
export class SheetStore {
  private drive = inject(DriveService);
  private sheets = inject(SheetsService);
  private prefs = inject(PrefsService);

  readonly file = signal<(SheetFile & { parentId: string | null }) | null>(null);
  readonly tabs = signal<Tab[]>([]);
  readonly tab = signal<Tab | null>(null);
  readonly table = signal<Table | null>(null);
  readonly settings = signal<SheetSettings | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  /** Shown when the data comes from the device cache (offline). */
  readonly cachedAt = signal<number | null>(null);
  readonly truncated = signal(false);

  readonly canEdit = computed(() => !!this.file()?.canEdit && this.cachedAt() === null);

  readonly isLaundry = computed(() => isLaundrySheet([this.file()?.name, this.tab()?.title, this.table()?.title]));
  /** Where new photos of the open tab are uploaded. */
  readonly photoFolder = computed(() => resolvePhotoFolder(this.settings(), this.isLaundry(), this.file()?.parentId ?? null));

  get spreadsheetId(): string | null {
    return this.file()?.id ?? null;
  }

  async open(spreadsheetId: string): Promise<void> {
    if (this.spreadsheetId === spreadsheetId && this.tabs().length) return;
    this.reset();
    this.loading.set(true);
    try {
      this.settings.set(await this.prefs.settings(spreadsheetId));
      const [file, tabs] = await Promise.all([this.drive.getSheetFile(spreadsheetId), this.sheets.tabs(spreadsheetId)]);
      this.file.set(file);
      this.tabs.set(tabs);
      await this.prefs.set('lastSheet', spreadsheetId);
      if (tabs.length) await this.selectTab(tabs[0].sheetId);
    } catch (e) {
      const cached = await this.prefs.get<{ file: SheetFile & { parentId: string | null }; tabs: Tab[] }>(`meta:${spreadsheetId}`);
      if (cached) {
        this.file.set(cached.file);
        this.tabs.set(cached.tabs);
        if (cached.tabs.length) await this.selectTab(cached.tabs[0].sheetId);
      } else {
        this.error.set(errorText(e));
      }
    } finally {
      this.loading.set(false);
    }
    if (this.file()) await this.prefs.set(`meta:${spreadsheetId}`, { file: this.file(), tabs: this.tabs() });
  }

  async selectTab(sheetId: number, force = false): Promise<void> {
    const tab = this.tabs().find((t) => t.sheetId === sheetId);
    const id = this.spreadsheetId ?? this.file()?.id;
    if (!tab || !id) return;
    if (!force && this.tab()?.sheetId === sheetId && this.table()) return;
    this.tab.set(tab);
    this.error.set(null);
    const cacheKey = `cache:${id}:${sheetId}`;
    const cached = await this.prefs.get<CachedTab>(cacheKey);
    if (cached && !force) {
      this.table.set(cached.table);
    } else if (!cached) {
      this.table.set(null);
    }
    this.loading.set(true);
    try {
      const { grid, truncated } = await this.sheets.grid(id, tab);
      const override = this.settings()?.headerRows[String(sheetId)];
      const table = buildTable(grid, override ?? null);
      this.table.set(table);
      this.truncated.set(truncated);
      this.cachedAt.set(null);
      await this.prefs.set(cacheKey, { table, tab, at: Date.now() } satisfies CachedTab);
    } catch (e) {
      if (cached) {
        this.table.set(cached.table);
        this.cachedAt.set(cached.at);
      } else {
        this.error.set(errorText(e));
      }
    } finally {
      this.loading.set(false);
    }
  }

  reload(): Promise<void> {
    const t = this.tab();
    return t ? this.selectTab(t.sheetId, true) : Promise.resolve();
  }

  row(rowIndex: number): Row | undefined {
    return this.table()?.rows.find((r) => r.rowIndex === rowIndex);
  }

  async addRow(values: CellInput[]): Promise<void> {
    const { id, tab, table } = this.ctx();
    await this.sheets.writeRow(id, tab, table.lastDataRowIndex + 1, table.columns, values);
    await this.reload();
  }

  async updateRow(row: Row, values: CellInput[]): Promise<void> {
    const { id, tab, table } = this.ctx();
    await this.checkUnchanged(row);
    await this.sheets.writeRow(id, tab, row.rowIndex, table.columns, values);
    await this.reload();
  }

  async deleteRow(row: Row): Promise<void> {
    const { id, tab, table } = this.ctx();
    await this.checkUnchanged(row);
    await this.sheets.deleteRow(id, tab, row.rowIndex, table.columns);
    await this.reload();
  }

  async saveSettings(s: SheetSettings): Promise<void> {
    const id = this.spreadsheetId;
    if (!id) return;
    this.settings.set(s);
    await this.prefs.saveSettings(id, s);
  }

  private async checkUnchanged(row: Row): Promise<void> {
    const { id, tab, table } = this.ctx();
    const now = await this.sheets.readRow(id, tab, row.rowIndex, table.columns);
    if (!sameRow(row.display, now)) {
      await this.reload();
      throw new RowChangedError();
    }
  }

  private ctx() {
    const id = this.spreadsheetId;
    const tab = this.tab();
    const table = this.table();
    if (!id || !tab || !table) throw new Error('No sheet open');
    return { id, tab, table };
  }

  private reset() {
    this.file.set(null);
    this.tabs.set([]);
    this.tab.set(null);
    this.table.set(null);
    this.error.set(null);
    this.cachedAt.set(null);
    this.truncated.set(false);
  }
}

export function errorText(e: unknown): string {
  if (e instanceof Error) {
    if (e.message === 'NOT_SIGNED_IN') return 'Please sign in again.';
    return e.message;
  }
  return 'Something went wrong.';
}

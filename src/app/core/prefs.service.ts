import { Injectable } from '@angular/core';
import { Preferences } from '@capacitor/preferences';

export interface SheetSettings {
  /** Manual header row per tab (sheetId → 0-based row). */
  headerRows: Record<string, number>;
  photoFolderId: string | null;
  photoFolderName: string | null;
  /** The user chose the sheet's own folder over the laundry folder. */
  useSheetFolder?: boolean;
}

const EMPTY: SheetSettings = { headerRows: {}, photoFolderId: null, photoFolderName: null };

/** Small key/value store on the device (Capacitor Preferences). */
@Injectable({ providedIn: 'root' })
export class PrefsService {
  async get<T>(key: string): Promise<T | null> {
    const { value } = await Preferences.get({ key });
    if (!value) return null;
    try {
      return JSON.parse(value) as T;
    } catch {
      return null;
    }
  }

  async set(key: string, value: unknown): Promise<void> {
    try {
      await Preferences.set({ key, value: JSON.stringify(value) });
    } catch {
      /* storage full: caching is best effort */
    }
  }

  async settings(spreadsheetId: string): Promise<SheetSettings> {
    return { ...EMPTY, ...((await this.get<SheetSettings>(`settings:${spreadsheetId}`)) ?? {}) };
  }

  saveSettings(spreadsheetId: string, s: SheetSettings): Promise<void> {
    return this.set(`settings:${spreadsheetId}`, s);
  }
}

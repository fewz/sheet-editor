import { LAUNDRY_PHOTO_FOLDER } from './config';
import type { SheetSettings } from './prefs.service';

export interface PhotoFolder {
  /** null = the root of My Drive. */
  id: string | null;
  /** null = the sheet's own folder (its name has to be looked up). */
  name: string | null;
}

/** True when the file name, tab name or the title above the table mentions "laundry". */
export function isLaundrySheet(names: (string | null | undefined)[]): boolean {
  return names.some((n) => /laundry/i.test(n ?? ''));
}

/** Where new photos go: the folder picked in sheet settings, else the laundry folder for laundry sheets, else the sheet's folder. */
export function resolvePhotoFolder(s: SheetSettings | null, laundry: boolean, parentId: string | null): PhotoFolder {
  if (s?.photoFolderId) return { id: s.photoFolderId, name: s.photoFolderName ?? 'Chosen folder' };
  if (laundry && !s?.useSheetFolder) return { ...LAUNDRY_PHOTO_FOLDER };
  return { id: parentId, name: null };
}

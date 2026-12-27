import { describe, expect, it } from 'vitest';
import { LAUNDRY_PHOTO_FOLDER } from './config';
import { isLaundrySheet, resolvePhotoFolder } from './photo-folder';
import { SheetSettings } from './prefs.service';

const base: SheetSettings = { headerRows: {}, photoFolderId: null, photoFolderName: null };

describe('photo folder', () => {
  it('recognises a laundry sheet by any of its names', () => {
    expect(isLaundrySheet(['Buku kas', 'Sheet1', 'Pengeluaran Laundry L24 Jember'])).toBe(true);
    expect(isLaundrySheet(['Buku kas', undefined, null])).toBe(false);
  });
  it('uses the laundry folder for laundry sheets', () => expect(resolvePhotoFolder(base, true, 'p')).toEqual(LAUNDRY_PHOTO_FOLDER));
  it('uses the sheet folder for other sheets', () => expect(resolvePhotoFolder(base, false, 'p')).toEqual({ id: 'p', name: null }));
  it('a folder picked in settings wins', () =>
    expect(resolvePhotoFolder({ ...base, photoFolderId: 'x', photoFolderName: 'X' }, true, 'p')).toEqual({ id: 'x', name: 'X' }));
  it('the user can opt for the sheet folder', () =>
    expect(resolvePhotoFolder({ ...base, useSheetFolder: true }, true, 'p')).toEqual({ id: 'p', name: null }));
});

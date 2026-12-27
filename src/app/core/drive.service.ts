import { Injectable, inject } from '@angular/core';
import { GoogleApi } from './google-api.service';

const DRIVE = 'https://www.googleapis.com/drive/v3';

export interface SheetFile {
  id: string;
  name: string;
  modifiedTime: string;
  ownedByMe: boolean;
  ownerName: string;
  sharedBy: string | null;
  canEdit: boolean;
}

export interface DriveFolder {
  id: string;
  name: string;
}

export type SheetFilter = 'all' | 'mine' | 'shared';

interface RawFile {
  id: string;
  name: string;
  modifiedTime: string;
  ownedByMe?: boolean;
  owners?: { displayName?: string; me?: boolean }[];
  sharingUser?: { displayName?: string };
  capabilities?: { canEdit?: boolean };
  parents?: string[];
  webViewLink?: string;
  mimeType?: string;
}

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");

@Injectable({ providedIn: 'root' })
export class DriveService {
  private api = inject(GoogleApi);
  private photoCache = new Map<string, Promise<string>>();

  async listSheets(filter: SheetFilter, search: string, pageToken?: string): Promise<{ files: SheetFile[]; next?: string }> {
    const q = ["mimeType='application/vnd.google-apps.spreadsheet'", 'trashed=false'];
    if (filter === 'mine') q.push("'me' in owners");
    if (filter === 'shared') q.push('sharedWithMe');
    if (search.trim()) q.push(`name contains '${esc(search.trim())}'`);
    const p = new URLSearchParams({
      q: q.join(' and '),
      orderBy: 'modifiedTime desc',
      pageSize: '50',
      fields: 'nextPageToken,files(id,name,modifiedTime,ownedByMe,owners(displayName,me),sharingUser(displayName),capabilities(canEdit))',
      supportsAllDrives: 'true',
      includeItemsFromAllDrives: 'true',
    });
    if (pageToken) p.set('pageToken', pageToken);
    const res = await this.api.json<{ files: RawFile[]; nextPageToken?: string }>(`${DRIVE}/files?${p}`);
    return { files: res.files.map(toSheetFile), next: res.nextPageToken };
  }

  async getSheetFile(id: string): Promise<SheetFile & { parentId: string | null }> {
    const p = new URLSearchParams({
      fields: 'id,name,modifiedTime,ownedByMe,owners(displayName,me),sharingUser(displayName),capabilities(canEdit),parents',
      supportsAllDrives: 'true',
    });
    const f = await this.api.json<RawFile>(`${DRIVE}/files/${id}?${p}`);
    return { ...toSheetFile(f), parentId: f.parents?.[0] ?? null };
  }

  async getFolder(id: string): Promise<DriveFolder> {
    return this.api.json<DriveFolder>(`${DRIVE}/files/${id}?fields=id,name&supportsAllDrives=true`);
  }

  /** Folders the user can add files to, for the photo folder picker. */
  async listFolders(search: string): Promise<DriveFolder[]> {
    const q = ["mimeType='application/vnd.google-apps.folder'", 'trashed=false'];
    if (search.trim()) q.push(`name contains '${esc(search.trim())}'`);
    const p = new URLSearchParams({
      q: q.join(' and '),
      orderBy: 'modifiedTime desc',
      pageSize: '50',
      fields: 'files(id,name,capabilities(canAddChildren))',
      supportsAllDrives: 'true',
      includeItemsFromAllDrives: 'true',
    });
    const res = await this.api.json<{ files: (DriveFolder & { capabilities?: { canAddChildren?: boolean } })[] }>(`${DRIVE}/files?${p}`);
    return res.files.filter((f) => f.capabilities?.canAddChildren !== false).map(({ id, name }) => ({ id, name }));
  }

  /**
   * Downloads a photo with the user's token and returns an object URL.
   * Throws ApiError with noAccess=true when the user can't open it.
   */
  photoUrl(fileId: string): Promise<string> {
    let p = this.photoCache.get(fileId);
    if (!p) {
      p = this.api
        .request(`${DRIVE}/files/${fileId}?alt=media&supportsAllDrives=true`)
        .then((r) => r.blob())
        .then((b) => URL.createObjectURL(b));
      p.catch(() => this.photoCache.delete(fileId));
      this.photoCache.set(fileId, p);
    }
    return p;
  }

  /** Uploads a JPEG into the folder and returns its Drive link (same style as links pasted from Drive). */
  async uploadPhoto(
    blob: Blob,
    name: string,
    folderId: string | null,
    onProgress: (fraction: number) => void,
  ): Promise<{ id: string; link: string }> {
    const meta: Record<string, unknown> = { name, mimeType: blob.type || 'image/jpeg' };
    if (folderId) meta['parents'] = [folderId];
    const form = new FormData();
    form.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' }));
    form.append('file', blob);
    const res = await this.api.upload<{ id: string; webViewLink?: string }>(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink&supportsAllDrives=true',
      form,
      onProgress,
    );
    return { id: res.id, link: res.webViewLink ?? `https://drive.google.com/file/d/${res.id}/view?usp=drivesdk` };
  }
}

function toSheetFile(f: RawFile): SheetFile {
  const owner = f.owners?.[0];
  return {
    id: f.id,
    name: f.name,
    modifiedTime: f.modifiedTime,
    ownedByMe: !!(f.ownedByMe ?? owner?.me),
    ownerName: owner?.displayName ?? '',
    sharedBy: f.sharingUser?.displayName ?? (f.ownedByMe ? null : (owner?.displayName ?? null)),
    canEdit: !!f.capabilities?.canEdit,
  };
}

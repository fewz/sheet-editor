import { Component, OnInit, inject, signal } from '@angular/core';
import {
  IonButton, IonButtons, IonContent, IonHeader, IonItem, IonLabel, IonList, IonListHeader, IonNote, IonSearchbar,
  IonSelect, IonSelectOption, IonTitle, IonToolbar, ModalController,
} from '@ionic/angular';
import { LAUNDRY_PHOTO_FOLDER } from '../core/config';
import { DriveFolder, DriveService } from '../core/drive.service';
import { SheetStore, errorText } from '../core/sheet-store.service';

/** Per-sheet settings: which row holds the headers (per tab) and where photos are uploaded. */
@Component({
  selector: 'app-settings',
  imports: [IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonContent, IonList, IonListHeader, IonItem, IonLabel, IonNote, IonSelect, IonSelectOption, IonSearchbar],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>Sheet settings</ion-title>
        <ion-buttons slot="end"><ion-button (click)="close()">Done</ion-button></ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-list>
        <ion-list-header>Header row · {{ store.tab()?.title }}</ion-list-header>
        <ion-item>
          <ion-select label="Row with the column names" [value]="headerValue()" (ionChange)="setHeader($event.detail.value)" interface="action-sheet">
            <ion-select-option value="auto">Automatic (row {{ detected() }})</ion-select-option>
            @for (n of rowChoices; track n) {
              <ion-select-option [value]="n">Row {{ n }}</ion-select-option>
            }
          </ion-select>
        </ion-item>
        <ion-item lines="none"><ion-note>Change this if the app picked the wrong row as the column names.</ion-note></ion-item>
      </ion-list>

      <ion-list>
        <ion-list-header>Photo folder</ion-list-header>
        <ion-item>
          <ion-label>
            <h3>{{ folderName() }}</h3>
            <p>New photos are uploaded here. Share this folder with the same people as the sheet, or they won't see the photos.</p>
          </ion-label>
        </ion-item>
        @if (store.isLaundry() && store.photoFolder().id !== laundryFolder.id) {
          <ion-item button (click)="useLaundryFolder()"><ion-label color="primary">Use {{ laundryFolder.name }}</ion-label></ion-item>
        }
        @if (store.photoFolder().name !== null) {
          <ion-item button (click)="useSheetFolder()"><ion-label color="primary">Use the sheet's own folder</ion-label></ion-item>
        }
        <ion-item lines="none">
          <ion-searchbar placeholder="Find another folder" [debounce]="350" (ionInput)="findFolders($event.detail.value ?? '')"></ion-searchbar>
        </ion-item>
        @if (folderError()) { <ion-item lines="none"><ion-note color="danger">{{ folderError() }}</ion-note></ion-item> }
        @for (f of folders(); track f.id) {
          <ion-item button (click)="chooseFolder(f)"><ion-label>{{ f.name }}</ion-label></ion-item>
        }
      </ion-list>
    </ion-content>
  `,
})
export class SettingsModal implements OnInit {
  store = inject(SheetStore);
  private drive = inject(DriveService);
  private modals = inject(ModalController);

  laundryFolder = LAUNDRY_PHOTO_FOLDER;
  rowChoices = Array.from({ length: 20 }, (_, i) => i + 1);
  folders = signal<DriveFolder[]>([]);
  folderError = signal<string | null>(null);
  sheetFolderName = signal<string>('…');

  async ngOnInit() {
    const parent = this.store.file()?.parentId;
    try {
      this.sheetFolderName.set(parent ? (await this.drive.getFolder(parent)).name : 'My Drive');
    } catch {
      this.sheetFolderName.set('My Drive');
    }
  }

  headerValue() {
    const tab = this.store.tab();
    const v = tab ? this.store.settings()?.headerRows[String(tab.sheetId)] : undefined;
    return v === undefined ? 'auto' : v + 1;
  }

  detected() {
    return (this.store.table()?.headerRowIndex ?? 0) + 1;
  }

  folderName() {
    return this.store.photoFolder().name ?? `${this.sheetFolderName()} (the sheet's folder)`;
  }

  async setHeader(v: unknown) {
    const tab = this.store.tab();
    const s = this.store.settings();
    if (!tab || !s) return;
    const headerRows = { ...s.headerRows };
    if (v === 'auto') delete headerRows[String(tab.sheetId)];
    else headerRows[String(tab.sheetId)] = Number(v) - 1;
    await this.store.saveSettings({ ...s, headerRows });
    await this.store.reload();
  }

  async findFolders(q: string) {
    this.folderError.set(null);
    if (!q.trim()) return this.folders.set([]);
    try {
      this.folders.set(await this.drive.listFolders(q));
    } catch (e) {
      this.folderError.set(errorText(e));
    }
  }

  async chooseFolder(f: DriveFolder) {
    const s = this.store.settings();
    if (s) await this.store.saveSettings({ ...s, photoFolderId: f.id, photoFolderName: f.name });
    this.folders.set([]);
  }

  async useSheetFolder() {
    const s = this.store.settings();
    if (s) await this.store.saveSettings({ ...s, photoFolderId: null, photoFolderName: null, useSheetFolder: true });
  }

  async useLaundryFolder() {
    const s = this.store.settings();
    if (s) await this.store.saveSettings({ ...s, photoFolderId: null, photoFolderName: null, useSheetFolder: false });
  }

  close() {
    this.modals.dismiss();
  }
}

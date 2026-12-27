import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  IonButton, IonButtons, IonContent, IonDatetime, IonDatetimeButton, IonHeader, IonIcon, IonInput, IonModal, IonNote, IonProgressBar, IonSelect,
  IonSelectOption, IonTextarea, IonTitle, IonToggle, IonToolbar, LoadingController, NavController, ToastController,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { cameraOutline, close, documentOutline, imagesOutline } from 'ionicons/icons';
import { SheetStore, RowChangedError, errorText } from '../core/sheet-store.service';
import { decimalSeparator } from '../core/format';
import { ApiError } from '../core/google-api.service';
import { DriveService } from '../core/drive.service';
import { PhotoService } from '../core/photo.service';
import { ListFilter } from '../core/list-filter.service';
import { DecimalSep, numberText, onNumberInput, parseNumber, toCell } from '../core/input';
import { Column, driveFileId, serialToIso } from '../core/table-model';

interface Field {
  col: Column;
  pos: number;
  value: string | boolean | null;
  /** Decimal separator of a number column. */
  dec?: DecimalSep;
  /** New photo taken in this form, uploaded on Save. */
  pending?: Blob;
  preview?: string;
}

/** Start text of a number field. A cell holding a number typed as text is regrouped too; other text stays as it is. */
function numberFieldText(raw: unknown, display: string, dec: DecimalSep): string {
  const n = typeof raw === 'number' ? raw : /^[\d.,\s-]+$/.test(display) ? parseNumber(display) : null;
  return n === null ? display : numberText(n, dec);
}

@Component({
  selector: 'app-row-form',
  imports: [
    FormsModule, IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonIcon, IonContent, IonInput, IonTextarea, IonSelect,
    IonSelectOption, IonToggle, IonDatetime, IonDatetimeButton, IonModal, IonNote, IonProgressBar,
  ],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start"><ion-button (click)="cancel()" aria-label="Cancel"><ion-icon slot="icon-only" name="close"></ion-icon></ion-button></ion-buttons>
        <ion-title>
          <div class="t">{{ isNew() ? 'Add row' : 'Edit row' }}</div>
          <div class="s">{{ store.tab()?.title }}{{ isNew() ? '' : ' · row ' + (rowIndex()! + 1) }}</div>
        </ion-title>
        <ion-buttons slot="end"><ion-button fill="solid" color="primary" class="save" (click)="save()" [disabled]="!ready()">Save</ion-button></ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      @if (!store.canEdit() && store.file()) {
        <div class="banner view">You can only view this sheet.</div>
      }
      <form class="form" (ngSubmit)="save()">
        @for (f of fields(); track f.col.index) {
          <div class="field">
            <label class="lbl" [attr.for]="'f' + f.col.index">{{ f.col.header }} <span class="type">· {{ typeLabel(f.col) }}</span></label>
            @switch (f.col.type) {
              @case ('number') {
                <ion-input [id]="'f' + f.col.index" fill="outline" inputmode="decimal" [value]="$any(f.value)" (ionInput)="f.value = onNumberInput($event, f.dec!)"></ion-input>
              }
              @case ('date') {
                <div class="date">
                  <ion-datetime-button [datetime]="'dt' + f.col.index"></ion-datetime-button>
                  @if (f.value) { <ion-button fill="clear" size="small" (click)="f.value = ''">Clear</ion-button> }
                </div>
                <ion-modal [keepContentsMounted]="true">
                  <ng-template>
                    <ion-datetime [id]="'dt' + f.col.index" presentation="date" [showDefaultButtons]="true"
                      [value]="f.value || today" (ionChange)="f.value = $any($event.detail.value)"></ion-datetime>
                  </ng-template>
                </ion-modal>
              }
              @case ('boolean') {
                <ion-toggle [id]="'f' + f.col.index" [(ngModel)]="f.value" [name]="'f' + f.col.index">{{ f.value ? 'Yes' : 'No' }}</ion-toggle>
              }
              @case ('choice') {
                <ion-select [id]="'f' + f.col.index" fill="outline" interface="action-sheet" [(ngModel)]="f.value" [name]="'f' + f.col.index" placeholder="Choose">
                  @for (c of f.col.choices ?? []; track c) { <ion-select-option [value]="c">{{ c }}</ion-select-option> }
                </ion-select>
              }
              @case ('photo') {
                @if (f.preview) {
                  <img class="preview" [src]="f.preview" alt="New photo" />
                } @else if (f.value) {
                  <div class="file">
                    <ion-icon name="document-outline" aria-hidden="true"></ion-icon>
                    <span class="fname">{{ driveId(f.value) ? 'Photo in Drive' : f.value }}</span>
                  </div>
                }
                <div class="photo-btns">
                  <ion-button fill="outline" color="dark" (click)="takePhoto(f)"><ion-icon slot="start" name="camera-outline"></ion-icon>Take photo</ion-button>
                  <ion-button fill="outline" color="dark" (click)="pickPhoto(f)"><ion-icon slot="start" name="images-outline"></ion-icon>Gallery</ion-button>
                  @if (f.value || f.preview) {
                    <ion-button fill="clear" color="medium" (click)="clearPhoto(f)" aria-label="Remove photo"><ion-icon slot="icon-only" name="close"></ion-icon></ion-button>
                  }
                </div>
              }
              @case ('formula') {
                <ion-note>Calculated by the sheet</ion-note>
              }
              @default {
                <ion-textarea [id]="'f' + f.col.index" fill="outline" [autoGrow]="true" rows="1" [(ngModel)]="f.value" [name]="'f' + f.col.index"
                  [inputmode]="f.col.type === 'url' ? 'url' : 'text'"></ion-textarea>
              }
            }
          </div>
        }
        <p class="hint">Fields come from the header row of this tab. Change it in sheet settings if they look wrong.</p>
      </form>
    </ion-content>
    @if (upload(); as u) {
      <div class="uploading">
        <div class="card up-card">
          <div class="up-head">
            <span>{{ u.fraction < 1 ? 'Uploading photo' : 'Finishing upload' }}{{ u.total > 1 ? ' ' + u.current + ' of ' + u.total : '' }}…</span>
            <span class="pct">{{ percent(u.fraction) }}%</span>
          </div>
          <ion-progress-bar [value]="u.fraction" [type]="u.fraction < 1 ? 'determinate' : 'indeterminate'" aria-label="Photo upload"></ion-progress-bar>
        </div>
      </div>
    }
  `,
  styles: `
    .t { font-size: 18px; font-weight: 700; }
    .s { font-size: 12px; color: var(--muted); font-weight: 400; }
    .save { --border-radius: 12px; text-transform: none; font-weight: 600; }
    .form { padding: 20px; display: flex; flex-direction: column; gap: 20px; }
    .field { display: flex; flex-direction: column; gap: 6px; }
    .lbl { font-size: 13px; font-weight: 600; }
    .type { font-weight: 400; color: var(--muted); }
    ion-input, ion-textarea, ion-select { --border-radius: 12px; --background: #fff; }
    .date { display: flex; align-items: center; gap: 8px; }
    .preview { width: 100%; max-height: 260px; object-fit: contain; border-radius: 12px; background: #e3e8e4; }
    .file { display: flex; gap: 10px; align-items: center; padding: 12px; border: 1px solid #c9d0cb; border-radius: 12px; background: #fff; font-size: 14px; }
    .fname { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .photo-btns { display: flex; gap: 8px; }
    .photo-btns ion-button { text-transform: none; --border-radius: 12px; margin: 0; }
    .uploading { position: absolute; inset: 0; z-index: 1000; display: flex; align-items: center; justify-content: center; padding: 24px; background: rgba(0, 0, 0, 0.32); }
    .up-card { width: 100%; max-width: 320px; padding: 20px; display: flex; flex-direction: column; gap: 12px; }
    .up-head { display: flex; justify-content: space-between; gap: 12px; font-size: 14px; font-weight: 600; }
    .pct { color: var(--muted); font-variant-numeric: tabular-nums; }
    ion-progress-bar { height: 8px; border-radius: 4px; }
    .hint { margin: 0; font-size: 12px; line-height: 1.5; color: var(--muted); }
  `,
})
export class RowFormPage {
  id = input.required<string>();
  rowParam = input<string | undefined>(undefined, { alias: 'row' });
  store = inject(SheetStore);
  private drive = inject(DriveService);
  private photos = inject(PhotoService);
  private nav = inject(NavController);
  private router = inject(Router);
  private loading = inject(LoadingController);
  private toasts = inject(ToastController);
  private listFilter = inject(ListFilter);

  today = new Date().toISOString().slice(0, 10);
  isNew = computed(() => this.rowParam() === undefined);
  rowIndex = computed(() => (this.rowParam() === undefined ? null : Number(this.rowParam())));
  fields = signal<Field[]>([]);
  /** Set while photos are being uploaded; shows the progress bar over the form. */
  upload = signal<{ current: number; total: number; fraction: number } | null>(null);
  private saving = false;
  onNumberInput = onNumberInput;
  percent = (fraction: number) => Math.floor(fraction * 100);
  ready = computed(() => this.store.canEdit() && this.fields().length > 0);
  driveId = (v: unknown) => driveFileId(typeof v === 'string' ? v : null);

  constructor() {
    addIcons({ cameraOutline, close, documentOutline, imagesOutline });
    // Build the form once the table is loaded (also after a deep link / app restart).
    effect(() => {
      const t = this.store.table();
      if (!t || this.fields().length) return;
      const row = this.rowIndex() === null ? undefined : t.rows.find((r) => r.rowIndex === this.rowIndex());
      this.fields.set(
        t.columns.map((col, pos) => {
          let value: string | boolean | null = '';
          const dec = col.type === 'number' ? decimalSeparator(t, pos) : undefined;
          if (row) {
            const raw = row.raw[pos];
            if (col.type === 'date') value = typeof raw === 'number' ? serialToIso(raw) : '';
            else if (col.type === 'boolean') value = raw === true;
            else if (dec) value = numberFieldText(raw, row.display[pos], dec);
            else value = row.display[pos];
          } else if (col.type === 'date') {
            value = this.today;
          } else if (col.type === 'boolean') {
            value = false;
          }
          return { col, pos, value, dec };
        }),
      );
    });
  }

  ionViewWillEnter() {
    this.store.open(this.id());
  }

  typeLabel(c: Column): string {
    return { text: 'text', number: 'number', date: 'date', photo: 'photo in Drive', url: 'link', choice: 'choice', boolean: 'yes / no', formula: 'formula' }[c.type];
  }

  async takePhoto(f: Field) {
    await this.capture(f, () => this.photos.take());
  }

  async pickPhoto(f: Field) {
    await this.capture(f, () => this.photos.pick());
  }

  clearPhoto(f: Field) {
    f.value = '';
    f.pending = undefined;
    if (f.preview) URL.revokeObjectURL(f.preview);
    f.preview = undefined;
    this.fields.update((x) => [...x]);
  }

  cancel() {
    this.nav.back();
  }

  async save() {
    if (!this.ready() || this.saving) return;
    const t = this.store.table();
    const file = this.store.file();
    if (!t || !file) return;
    this.saving = true;
    let busy: HTMLIonLoadingElement | undefined;
    try {
      await this.uploadPhotos(file.name);
      busy = await this.loading.create({ message: 'Saving…' });
      await busy.present();
      const values = this.fields().map((f) => toCell(f.col, f.value, f.dec));
      if (this.isNew()) {
        await this.store.addRow(values);
      } else {
        const row = this.store.row(this.rowIndex()!);
        if (!row) throw new RowChangedError();
        await this.store.updateRow(row, values);
      }
      await this.router.navigate(['/sheet', this.id()], { replaceUrl: true });
      const idx = this.isNew() ? this.store.table()?.lastDataRowIndex : this.rowIndex();
      const hidden = idx !== undefined && idx !== null && this.listFilter.hidesRow(idx);
      this.toast((this.isNew() ? 'Row added' : 'Row saved') + (hidden ? '. Hidden by your filters.' : ''));
    } catch (e) {
      this.toast(errorText(e), true);
      if (e instanceof RowChangedError) await this.router.navigate(['/sheet', this.id()], { replaceUrl: true });
    } finally {
      this.saving = false;
      await busy?.dismiss();
    }
  }

  private async uploadPhotos(sheetName: string) {
    const todo = this.fields().filter((f) => f.pending);
    const folder = this.store.photoFolder();
    try {
      for (const [i, f] of todo.entries()) {
        const progress = (fraction: number) => this.upload.set({ current: i + 1, total: todo.length, fraction });
        progress(0);
        const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
        const up = await this.drive.uploadPhoto(f.pending!, `${sheetName} ${stamp}.jpg`, folder.id, progress);
        f.value = up.link;
        f.pending = undefined;
      }
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) {
        throw new Error(`You can't add photos to the folder "${folder.name ?? 'of this sheet'}". Ask its owner for edit access, or pick another folder in sheet settings.`);
      }
      throw e;
    } finally {
      this.upload.set(null);
    }
  }

  private async capture(f: Field, get: () => Promise<Blob | null>) {
    try {
      const blob = await get();
      if (!blob) return;
      if (f.preview) URL.revokeObjectURL(f.preview);
      f.pending = blob;
      f.preview = URL.createObjectURL(blob);
      this.fields.update((x) => [...x]);
    } catch (e) {
      const msg = errorText(e);
      if (!/cancel/i.test(msg)) this.toast(msg, true);
    }
  }

  private async toast(message: string, error = false) {
    const t = await this.toasts.create({ message, duration: error ? 5000 : 2000, color: error ? 'danger' : 'dark', position: 'bottom' });
    await t.present();
  }
}

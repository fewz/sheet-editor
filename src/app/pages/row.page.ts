import { Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import {
  AlertController, IonBackButton, IonButton, IonButtons, IonContent, IonFooter, IonHeader, IonIcon, IonTitle, IonToolbar, LoadingController, ToastController,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { createOutline, trashOutline } from 'ionicons/icons';
import { SheetStore, errorText } from '../core/sheet-store.service';
import { cardLayout, rowTitle } from '../core/format';
import { PhotoViewComponent } from './photo-view.component';

@Component({
  selector: 'app-row',
  imports: [IonHeader, IonToolbar, IonTitle, IonButtons, IonBackButton, IonButton, IonIcon, IonContent, IonFooter, PhotoViewComponent],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start"><ion-back-button [defaultHref]="'/sheet/' + id()" text=""></ion-back-button></ion-buttons>
        <ion-title class="crumb">{{ store.tab()?.title }} · row {{ rowNumber() }}</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      @if (row(); as r) {
        <div class="wrap">
          <div class="head">
            <h1>{{ title() }}</h1>
            @if (layout().amount !== null) { <span class="amount">{{ r.display[layout().amount!] }}</span> }
          </div>
          @for (p of photos(); track p) {
            <app-photo-view [url]="p"></app-photo-view>
          }
          <div class="card fields">
            @for (f of fields(); track f.label) {
              <div class="field">
                <span class="label">{{ f.label }}</span>
                <span class="value">{{ f.value || '–' }}</span>
              </div>
            }
          </div>
        </div>
      } @else {
        <p class="empty-state">This row isn't in the sheet any more.</p>
      }
    </ion-content>
    @if (store.canEdit() && row()) {
      <ion-footer>
        <ion-toolbar>
          <div class="actions">
            <ion-button fill="outline" color="danger" (click)="remove()"><ion-icon slot="start" name="trash-outline"></ion-icon>Delete</ion-button>
            <ion-button class="grow" (click)="edit()"><ion-icon slot="start" name="create-outline"></ion-icon>Edit row</ion-button>
          </div>
        </ion-toolbar>
      </ion-footer>
    }
  `,
  styles: `
    .crumb { font-size: 14px; font-weight: 500; color: var(--muted); }
    .wrap { padding: 4px 16px 24px; display: flex; flex-direction: column; gap: 16px; }
    .head { display: flex; flex-direction: column; gap: 4px; padding: 0 4px; }
    h1 { margin: 0; font-size: 24px; font-weight: 700; letter-spacing: -0.01em; }
    .amount { font-size: 28px; font-weight: 700; color: var(--ion-color-primary); }
    .fields { display: flex; flex-direction: column; }
    .field { padding: 12px 16px; display: flex; flex-direction: column; gap: 2px; border-bottom: 1px solid #eef1ef; }
    .field:last-child { border-bottom: 0; }
    .label { font-size: 12px; color: var(--muted); }
    .value { font-size: 15px; white-space: pre-wrap; word-break: break-word; }
    .actions { display: flex; gap: 10px; padding: 8px 12px; }
    .actions ion-button { --border-radius: 14px; height: 50px; text-transform: none; font-weight: 600; margin: 0; }
    .grow { flex-grow: 1; }
  `,
})
export class RowPage {
  id = input.required<string>();
  rowParam = input.required<string>({ alias: 'row' });
  store = inject(SheetStore);
  private router = inject(Router);
  private alerts = inject(AlertController);
  private loading = inject(LoadingController);
  private toasts = inject(ToastController);

  rowIndex = computed(() => Number(this.rowParam()));
  rowNumber = computed(() => this.rowIndex() + 1);
  row = computed(() => this.store.table()?.rows.find((r) => r.rowIndex === this.rowIndex()));
  layout = computed(() => cardLayout(this.store.table()?.columns ?? []));
  title = computed(() => {
    const t = this.store.table();
    const r = this.row();
    return t && r ? rowTitle(t, r) : '';
  });
  photos = computed(() => {
    const t = this.store.table();
    const r = this.row();
    if (!t || !r) return [];
    return t.columns.map((c, i) => (c.type === 'photo' ? r.display[i] : '')).filter((v) => !!v);
  });
  fields = computed(() => {
    const t = this.store.table();
    const r = this.row();
    if (!t || !r) return [];
    return t.columns.filter((c) => c.type !== 'photo').map((c) => ({ label: c.header, value: r.display[t.columns.indexOf(c)] }));
  });

  constructor() {
    addIcons({ createOutline, trashOutline });
  }

  ionViewWillEnter() {
    this.store.open(this.id());
  }

  edit() {
    this.router.navigate(['/sheet', this.id(), 'edit', this.rowIndex()]);
  }

  async remove() {
    const alert = await this.alerts.create({
      header: 'Delete this row?',
      message: `"${this.title()}" is removed from the sheet for everyone. Only this table's cells are cleared, so totals and notes beside the table stay. Photos stay in Drive.`,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        { text: 'Delete row', role: 'destructive', cssClass: 'danger' },
      ],
    });
    await alert.present();
    const { role } = await alert.onDidDismiss();
    if (role !== 'destructive') return;
    const row = this.row();
    if (!row) return;
    const busy = await this.loading.create({ message: 'Deleting…' });
    await busy.present();
    try {
      await this.store.deleteRow(row);
      await this.router.navigate(['/sheet', this.id()], { replaceUrl: true });
      this.toast('Row deleted');
    } catch (e) {
      this.toast(errorText(e), true);
    } finally {
      await busy.dismiss();
    }
  }

  private async toast(message: string, error = false) {
    const t = await this.toasts.create({ message, duration: error ? 5000 : 2000, color: error ? 'danger' : 'dark', position: 'bottom' });
    await t.present();
  }
}

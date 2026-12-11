import { Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import {
  IonBackButton, IonButton, IonButtons, IonContent, IonFab, IonFabButton, IonHeader, IonIcon, IonRefresher,
  IonRefresherContent, IonSegment, IonSegmentButton, IonSkeletonText, IonTitle, IonToolbar, ModalController,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { add, cameraOutline, cloudOfflineOutline, eyeOutline, refreshOutline, settingsOutline } from 'ionicons/icons';
import { SheetStore } from '../core/sheet-store.service';
import { cardLayout, formatTotal } from '../core/format';
import { Row } from '../core/table-model';
import { SettingsModal } from './settings.modal';

@Component({
  selector: 'app-sheet',
  imports: [
    IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonBackButton, IonIcon, IonContent, IonSegment, IonSegmentButton,
    IonFab, IonFabButton, IonRefresher, IonRefresherContent, IonSkeletonText,
  ],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start"><ion-back-button defaultHref="/sheets" text=""></ion-back-button></ion-buttons>
        <ion-title>{{ store.file()?.name ?? 'Loading…' }}</ion-title>
        <ion-buttons slot="end">
          <ion-button (click)="store.reload()" aria-label="Refresh"><ion-icon slot="icon-only" name="refresh-outline"></ion-icon></ion-button>
          <ion-button (click)="settings()" aria-label="Sheet settings: header row, photo folder"><ion-icon slot="icon-only" name="settings-outline"></ion-icon></ion-button>
        </ion-buttons>
      </ion-toolbar>
      @if (store.tabs().length > 1) {
        <ion-toolbar>
          <ion-segment [value]="store.tab()?.sheetId" (ionChange)="selectTab($event.detail.value)" [scrollable]="true">
            @for (t of store.tabs(); track t.sheetId) {
              <ion-segment-button [value]="t.sheetId">{{ t.title }}</ion-segment-button>
            }
          </ion-segment>
        </ion-toolbar>
      }
    </ion-header>
    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="store.reload().then(() => $any($event.target).complete())">
        <ion-refresher-content></ion-refresher-content>
      </ion-refresher>

      @if (store.file() && !store.file()!.canEdit) {
        <div class="banner view"><ion-icon name="eye-outline" aria-hidden="true"></ion-icon>
          View only{{ store.file()!.sharedBy ? '. Shared by ' + store.file()!.sharedBy : '' }}, you can't change rows.</div>
      }
      @if (store.cachedAt()) {
        <div class="banner view"><ion-icon name="cloud-offline-outline" aria-hidden="true"></ion-icon>
          Offline. Showing data saved {{ cachedLabel() }}. Changes need internet.</div>
      }
      @if (store.truncated()) {
        <div class="banner view">This tab is very long, only the first rows are shown.</div>
      }
      @if (store.error()) {
        <div class="banner error" role="alert">{{ store.error() }}</div>
      }

      @if (table(); as t) {
        @if (totals().length) {
          <div class="summary">
            @for (s of totals(); track s.label; let first = $first) {
              <div class="sum" [class.main]="first">
                <span class="label">Total · {{ s.label }}</span>
                <span class="value">{{ s.value }}</span>
              </div>
            }
            <span class="count">{{ t.rows.length }} {{ t.rows.length === 1 ? 'row' : 'rows' }}</span>
          </div>
        }
        <div class="list">
          @for (r of rowsNewestFirst(); track r.rowIndex) {
            <button class="card row" (click)="openRow(r)">
              <span class="text">
                @if (layout().subtitle !== null) { <span class="sub">{{ r.display[layout().subtitle!] }}</span> }
                <span class="title">{{ r.display[layout().title] || 'Row ' + (r.rowIndex + 1) }}</span>
                @if (layout().extra !== null && r.display[layout().extra!]) { <span class="sub">{{ r.display[layout().extra!] }}</span> }
              </span>
              <span class="right">
                @if (layout().amount !== null) { <span class="amount">{{ r.display[layout().amount!] }}</span> }
                @if (layout().photo !== null && r.display[layout().photo!]) {
                  <span class="photo"><ion-icon name="camera-outline" aria-hidden="true"></ion-icon>Photo</span>
                }
              </span>
            </button>
          } @empty {
            <p class="empty-state">No rows yet{{ store.canEdit() ? '. Tap Add row to create one.' : '.' }}</p>
          }
        </div>
      } @else if (store.loading()) {
        <div class="list">
          @for (i of [1, 2, 3, 4]; track i) {
            <div class="card row"><ion-skeleton-text [animated]="true" style="height: 56px; width: 100%"></ion-skeleton-text></div>
          }
        </div>
      }

      @if (store.canEdit() && table()) {
        <ion-fab slot="fixed" vertical="bottom" horizontal="end">
          <ion-fab-button (click)="addRow()" aria-label="Add row"><ion-icon name="add"></ion-icon></ion-fab-button>
        </ion-fab>
      }
    </ion-content>
  `,
  styles: `
    ion-title { font-size: 18px; font-weight: 700; }
    .summary { margin: 12px 16px 4px; padding: 14px 16px; border-radius: 14px; background: var(--ink); color: #fff; display: flex; flex-wrap: wrap; gap: 12px 20px; align-items: flex-end; }
    .sum { display: flex; flex-direction: column; gap: 2px; }
    .sum .label { font-size: 12px; color: #b9c4be; }
    .sum .value { font-size: 16px; font-weight: 600; }
    .sum.main .value { font-size: 24px; font-weight: 700; letter-spacing: -0.01em; }
    .count { margin-left: auto; font-size: 13px; color: #b9c4be; }
    .list { padding: 8px 16px 110px; display: flex; flex-direction: column; gap: 8px; }
    .row { padding: 14px; display: flex; gap: 12px; text-align: left; width: 100%; font: inherit; color: inherit; }
    .text { flex-grow: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
    .title { font-size: 15px; font-weight: 600; }
    .sub { font-size: 13px; color: var(--muted); }
    .right { display: flex; flex-direction: column; align-items: flex-end; justify-content: space-between; gap: 8px; }
    .amount { font-size: 15px; font-weight: 600; white-space: nowrap; }
    .photo { display: flex; align-items: center; gap: 4px; font-size: 12px; color: var(--ion-color-primary); }
  `,
})
export class SheetPage {
  id = input.required<string>();
  store = inject(SheetStore);
  private router = inject(Router);
  private modals = inject(ModalController);

  table = this.store.table;
  layout = computed(() => cardLayout(this.table()?.columns ?? []));
  rowsNewestFirst = computed(() => [...(this.table()?.rows ?? [])].reverse());
  totals = computed(() => {
    const t = this.table();
    if (!t) return [];
    return t.columns
      .map((c, i) => ({ c, i }))
      .filter(({ c }) => c.type === 'number')
      .slice(0, 3)
      .map(({ c, i }) => ({ label: c.header, value: formatTotal(t, i) }));
  });
  cachedLabel = computed(() => {
    const at = this.store.cachedAt();
    return at ? new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '';
  });

  constructor() {
    addIcons({ add, cameraOutline, cloudOfflineOutline, eyeOutline, refreshOutline, settingsOutline });
  }

  ionViewWillEnter() {
    this.store.open(this.id());
  }

  selectTab(v: unknown) {
    this.store.selectTab(Number(v));
  }

  openRow(r: Row) {
    this.router.navigate(['/sheet', this.id(), 'row', r.rowIndex]);
  }

  addRow() {
    this.router.navigate(['/sheet', this.id(), 'new']);
  }

  async settings() {
    const m = await this.modals.create({ component: SettingsModal });
    await m.present();
  }
}

import { Component, computed, inject, input, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import {
  IonBackButton, IonButton, IonButtons, IonChip, IonContent, IonFab, IonFabButton, IonHeader, IonIcon, IonRefresher,
  IonRefresherContent, IonSearchbar, IonSegment, IonSegmentButton, IonSkeletonText, IonTitle, IonToolbar, ModalController,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { add, cameraOutline, closeCircle, cloudOfflineOutline, eyeOutline, optionsOutline, refreshOutline, settingsOutline } from 'ionicons/icons';
import { SheetStore } from '../core/sheet-store.service';
import { cardLayout, formatTotal } from '../core/format';
import { ListFilter } from '../core/list-filter.service';
import { Condition, chipLabel, filterRows, isFiltering } from '../core/row-filter';
import { Row } from '../core/table-model';
import { FilterModal } from './filter.modal';
import { SettingsModal } from './settings.modal';

@Component({
  selector: 'app-sheet',
  imports: [
    IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonBackButton, IonIcon, IonContent, IonSegment, IonSegmentButton,
    IonFab, IonFabButton, IonRefresher, IonRefresherContent, IonSkeletonText, IonSearchbar, IonChip,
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
      <ion-toolbar class="search">
        <div class="search-row">
          <ion-searchbar [value]="filters.search()" [placeholder]="placeholder()" [debounce]="250" showClearButton="always" [animated]="false"
            enterkeyhint="search" [disabled]="!hasRows()" (ionInput)="filters.search.set($any($event.detail.value) ?? '')"
            (keyup.enter)="blurSearch($event)"></ion-searchbar>
          <ion-button class="filter-btn" [class.on]="conditions().length > 0" fill="outline" [disabled]="!hasRows()" (click)="openFilter()"
            [attr.aria-label]="conditions().length ? 'Filter, ' + conditions().length + ' active' : 'Filter'">
            <ion-icon slot="start" name="options-outline"></ion-icon>Filter
            @if (conditions().length) { <span class="fbadge">{{ conditions().length }}</span> }
          </ion-button>
        </div>
        @if (conditions().length) {
          <div class="chips">
            @for (c of conditions(); track c.col) {
              <ion-chip (click)="openFilter(c.col)">
                <span class="chip-text">{{ chipText(c) }}</span>
                <ion-icon name="close-circle" [attr.aria-label]="'Remove filter ' + c.header" role="button" (click)="removeCondition(c.col, $event)"></ion-icon>
              </ion-chip>
            }
            <ion-button fill="clear" size="small" color="primary" class="clear-all" (click)="clearAll()">Clear all</ion-button>
          </div>
        }
      </ion-toolbar>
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
        @if (shown().length) {
          @if (totals().length) {
            <div class="summary">
              @for (s of totals(); track s.label; let first = $first) {
                <div class="sum" [class.main]="first">
                  <span class="label">Total · {{ s.label }}</span>
                  <span class="value">{{ s.value }}</span>
                </div>
              }
              <span class="count" [class.active]="active()" aria-live="polite">{{ countText() }}</span>
            </div>
          } @else if (active()) {
            <p class="filter-count" aria-live="polite">{{ countText() }}</p>
          }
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
            @if (t.rows.length === 0) {
              <p class="empty-state">No rows yet{{ store.canEdit() ? '. Tap Add row to create one.' : '.' }}</p>
            } @else {
              <p class="empty-state">{{ noMatchText() }}</p>
              <div class="center"><ion-button fill="outline" color="dark" class="clear-btn" (click)="clearAll()">Clear all</ion-button></div>
            }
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
    .count.active { color: #fff; font-weight: 600; }
    .filter-count { margin: 12px 16px 0; font-size: 13px; color: var(--muted); }
    ion-toolbar.search { --padding-start: 16px; --padding-end: 16px; --padding-top: 4px; --padding-bottom: 8px; }
    .search-row { display: flex; gap: 8px; align-items: center; }
    ion-searchbar { flex: 1; padding: 0; height: 44px; --background: #fff; --border-radius: 12px; --box-shadow: 0 0 0 1px var(--line); --placeholder-color: var(--muted); --icon-color: var(--muted); }
    .filter-btn { height: 44px; margin: 0; --border-radius: 12px; --padding-start: 12px; --padding-end: 12px; text-transform: none; font-weight: 600; font-size: 14px; --background: #fff; --border-color: var(--line); --border-width: 1px; --color: var(--ink); }
    .filter-btn.on { --background: var(--green-soft); --border-color: var(--ion-color-primary); --color: #0a5c3b; }
    .fbadge { min-width: 20px; height: 20px; border-radius: 10px; font-size: 12px; margin-left: 6px; padding: 3px 6px; box-sizing: border-box; background: var(--ion-color-primary); color: #fff; text-align: center; line-height: 14px; }
    .chips { display: flex; gap: 8px; align-items: center; padding-top: 8px; overflow-x: auto; white-space: nowrap; scrollbar-width: none; }
    .chips::-webkit-scrollbar { display: none; }
    ion-chip { margin: 0; height: 32px; flex-shrink: 0; --background: var(--green-soft); --color: #0a5c3b; font-size: 13px; font-weight: 500; max-width: 240px; }
    .chip-text { overflow: hidden; text-overflow: ellipsis; }
    ion-chip ion-icon { font-size: 18px; }
    .clear-all { flex-shrink: 0; text-transform: none; }
    .center { display: flex; justify-content: center; }
    .clear-btn { --border-radius: 12px; text-transform: none; }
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
  filters = inject(ListFilter);
  private content = viewChild(IonContent);

  table = this.store.table;
  layout = computed(() => cardLayout(this.table()?.columns ?? []));
  conditions = this.filters.conditions;
  hasRows = computed(() => (this.table()?.rows.length ?? 0) > 0);
  active = computed(() => isFiltering({ search: this.filters.search(), conditions: this.conditions() }));
  /** Rows that pass the search and the filter, in sheet order. */
  shown = computed(() => {
    const t = this.table();
    return t ? filterRows(t, this.layout(), { search: this.filters.search(), conditions: this.conditions() }) : [];
  });
  rowsNewestFirst = computed(() => [...this.shown()].reverse());
  totals = computed(() => {
    const t = this.table();
    if (!t) return [];
    const rows = this.shown();
    return t.columns
      .map((c, i) => ({ c, i }))
      .filter(({ c }) => c.type === 'number')
      .slice(0, 3)
      .map(({ c, i }) => ({ label: c.header, value: formatTotal(t, i, rows) }));
  });
  countText = computed(() => {
    const n = this.shown().length;
    const all = this.table()?.rows.length ?? 0;
    const unit = (this.active() ? all : n) === 1 ? 'row' : 'rows';
    return this.active() ? `${n} of ${all} ${unit}` : `${n} ${unit}`;
  });
  placeholder = computed(() => {
    const t = this.table();
    const l = this.layout();
    const names = [l.title, l.subtitle, l.extra, l.amount].filter((p): p is number => p !== null).map((p) => t?.columns[p]?.header).filter(Boolean);
    return names.length ? `Search ${names.join(', ')}` : 'Search rows';
  });
  noMatchText = computed(() => {
    const q = this.filters.search().trim();
    const f = this.conditions().length > 0;
    if (q && f) return `No rows match "${q}" with these filters.`;
    return q ? `No rows match "${q}".` : 'No rows match these filters.';
  });
  cachedLabel = computed(() => {
    const at = this.store.cachedAt();
    return at ? new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '';
  });

  constructor() {
    addIcons({ add, cameraOutline, closeCircle, cloudOfflineOutline, eyeOutline, optionsOutline, refreshOutline, settingsOutline });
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

  chipText(c: Condition): string {
    const t = this.table();
    return t ? chipLabel(t, c) : c.header;
  }

  blurSearch(e: Event) {
    (e.target as HTMLIonSearchbarElement).getInputElement().then((i) => i.blur());
  }

  removeCondition(col: number, e: Event) {
    e.stopPropagation();
    this.filters.conditions.update((l) => l.filter((c) => c.col !== col));
  }

  clearAll() {
    this.filters.clear();
  }

  async openFilter(focusCol: number | null = null) {
    const t = this.table();
    if (!t) return;
    const m = await this.modals.create({
      component: FilterModal,
      componentProps: {
        table: t, layout: this.layout(), conditions: this.conditions(), search: this.filters.search(),
        tabTitle: this.store.tab()?.title ?? '', focusCol,
      },
    });
    await m.present();
    const { data, role } = await m.onWillDismiss<Condition[]>();
    if (role === 'apply' && data) {
      this.filters.conditions.set(data);
      this.content()?.scrollToTop(0);
    }
  }

  async settings() {
    const m = await this.modals.create({ component: SettingsModal });
    await m.present();
  }
}

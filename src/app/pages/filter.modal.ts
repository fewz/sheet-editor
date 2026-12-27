import { Component, ElementRef, OnInit, computed, inject, signal } from '@angular/core';
import {
  ActionSheetController, IonButton, IonButtons, IonContent, IonDatetime, IonFooter, IonHeader, IonIcon, IonInput, IonModal,
  IonSegment, IonSegmentButton, IonSelect, IonSelectOption, IonTitle, IonToolbar, ModalController,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { add, calendarOutline, close } from 'ionicons/icons';
import { numberText, onNumberInput, parseNumber } from '../core/input';
import { CardLayout, decimalSeparator } from '../core/format';
import {
  Condition, ConditionKind, choiceOptions, conditionKind, filterRows, isFiltering, isoToSerial,
} from '../core/row-filter';
import { Table, serialToIso } from '../core/table-model';

/** One card in the modal: the raw form state of a condition (numbers as typed text, dates as yyyy-mm-dd). */
interface Draft {
  col: number;
  kind: ConditionKind;
  text: string;
  values: string[];
  min: string;
  max: string;
  from: string | null;
  to: string | null;
  bool: boolean;
  has: boolean;
}

interface Check {
  msg: string | null;
  minBad: boolean;
  maxBad: boolean;
  dateBad: boolean;
}

/**
 * The advanced filter. Edits a draft; nothing changes in the list until the user taps the Apply button.
 * Dismisses with role 'apply' and the new conditions, or role 'cancel'.
 */
@Component({
  selector: 'app-filter',
  imports: [
    IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonIcon, IonContent, IonFooter, IonInput, IonSelect, IonSelectOption,
    IonSegment, IonSegmentButton, IonModal, IonDatetime,
  ],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start"><ion-button (click)="close()" aria-label="Close"><ion-icon slot="icon-only" name="close"></ion-icon></ion-button></ion-buttons>
        <ion-title>
          <div class="t">Filter</div>
          <div class="s">{{ tabTitle }}</div>
        </ion-title>
        <ion-buttons slot="end">
          @if (drafts().length) { <ion-button fill="clear" color="medium" class="clear" (click)="clearAll()">Clear</ion-button> }
        </ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <div class="conds">
        @for (d of drafts(); track d.col) {
          @let c = check(d);
          <div class="card cond" [attr.data-col]="d.col">
            <div class="head">
              <span class="name">{{ header(d.col) }}</span>
              <span class="type">· {{ typeLabel(d) }}</span>
              <ion-button fill="clear" color="medium" size="small" (click)="remove(d.col)" [attr.aria-label]="'Remove ' + header(d.col) + ' filter'">
                <ion-icon slot="icon-only" name="close"></ion-icon>
              </ion-button>
            </div>
            @switch (d.kind) {
              @case ('text') {
                <ion-input fill="outline" placeholder="Contains…" [clearInput]="true" [value]="d.text"
                  [inputmode]="table.columns[d.col].type === 'url' ? 'url' : 'text'"
                  (ionInput)="patch(d.col, { text: $any($event.detail.value) ?? '' })"></ion-input>
              }
              @case ('choice') {
                <ion-select fill="outline" [multiple]="true" interface="alert" placeholder="Any value" [value]="d.values"
                  [interfaceOptions]="{ header: header(d.col) }" (ionChange)="patch(d.col, { values: $any($event.detail.value) ?? [] })">
                  @for (o of options(d.col); track o) { <ion-select-option [value]="o">{{ o }}</ion-select-option> }
                </ion-select>
              }
              @case ('number') {
                <div class="range">
                  <ion-input fill="outline" inputmode="decimal" placeholder="Min" [value]="d.min" [class.ion-invalid]="c.minBad" [class.ion-touched]="c.minBad"
                    aria-label="Minimum" (ionInput)="patch(d.col, { min: onNumberInput($event, dec(d.col)) })"></ion-input>
                  <span class="dash">–</span>
                  <ion-input fill="outline" inputmode="decimal" placeholder="Max" [value]="d.max" [class.ion-invalid]="c.maxBad" [class.ion-touched]="c.maxBad"
                    aria-label="Maximum" (ionInput)="patch(d.col, { max: onNumberInput($event, dec(d.col)) })"></ion-input>
                </div>
              }
              @case ('date') {
                <div class="dates">
                  <div class="dcell">
                    <span class="dlabel">From</span>
                    <ion-button expand="block" fill="outline" color="dark" class="datebtn" [class.bad]="c.dateBad" (click)="openPicker(d.col, 'from')">
                      <ion-icon slot="start" name="calendar-outline"></ion-icon>{{ dateText(d.from) }}
                    </ion-button>
                  </div>
                  <div class="dcell">
                    <span class="dlabel">To</span>
                    <ion-button expand="block" fill="outline" color="dark" class="datebtn" [class.bad]="c.dateBad" (click)="openPicker(d.col, 'to')">
                      <ion-icon slot="start" name="calendar-outline"></ion-icon>{{ dateText(d.to) }}
                    </ion-button>
                  </div>
                </div>
              }
              @case ('boolean') {
                <ion-segment [value]="d.bool ? 'yes' : 'no'" (ionChange)="patch(d.col, { bool: $event.detail.value === 'yes' })">
                  <ion-segment-button value="yes">Yes</ion-segment-button>
                  <ion-segment-button value="no">No</ion-segment-button>
                </ion-segment>
              }
              @case ('photo') {
                <ion-segment [value]="d.has ? 'has' : 'none'" (ionChange)="patch(d.col, { has: $event.detail.value === 'has' })">
                  <ion-segment-button value="has">Has photo</ion-segment-button>
                  <ion-segment-button value="none">No photo</ion-segment-button>
                </ion-segment>
              }
            }
            @if (c.msg) { <p class="error" role="alert">{{ c.msg }}</p> }
            @if ((d.kind === 'number' || d.kind === 'date') && d.col === firstRange()) { <p class="hint">Leave one empty for no limit.</p> }
          </div>
        }

        @if (!drafts().length) {
          <p class="empty-state empty">{{ table.columns.length ? 'Pick a column to filter by, for example a date range or an amount.' : 'This tab has no columns to filter.' }}</p>
        }
        @if (remaining().length) {
          <ion-button expand="block" fill="outline" color="dark" class="add" (click)="addColumn()">
            <ion-icon slot="start" name="add"></ion-icon>Add column
          </ion-button>
        }
      </div>

      <ion-modal class="date-modal" [isOpen]="!!picker()" (didDismiss)="picker.set(null)">
        <ng-template>
          <ion-datetime presentation="date" [showDefaultButtons]="true" [showClearButton]="true" [value]="pickerValue()"
            (ionChange)="pick($any($event.detail.value))"></ion-datetime>
        </ng-template>
      </ion-modal>
    </ion-content>
    <ion-footer>
      <ion-toolbar class="foot">
        @if (search.trim()) { <p class="note">Search "{{ search.trim() }}" also applies.</p> }
        <ion-button expand="block" color="primary" class="apply" [disabled]="state().hasError" (click)="apply()">{{ applyText() }}</ion-button>
      </ion-toolbar>
    </ion-footer>
  `,
  styles: `
    .t { font-size: 18px; font-weight: 700; }
    .s { font-size: 12px; color: var(--muted); font-weight: 400; }
    .clear { text-transform: none; }
    .conds { padding: 16px 16px 24px; display: flex; flex-direction: column; gap: 12px; }
    .cond { padding: 14px; display: flex; flex-direction: column; gap: 10px; }
    .head { display: flex; align-items: center; gap: 8px; }
    .name { font-size: 15px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
    .type { font-size: 13px; color: var(--muted); flex: 1; white-space: nowrap; }
    ion-input, ion-select { --border-radius: 12px; --background: #fff; }
    .range { display: grid; grid-template-columns: 1fr auto 1fr; gap: 8px; align-items: center; }
    .dash { color: var(--muted); }
    .dates { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .dcell { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
    .dlabel { font-size: 12px; color: var(--muted); }
    .datebtn { --border-radius: 12px; text-transform: none; margin: 0; }
    .datebtn.bad { --border-color: var(--ion-color-danger); }
    .error { margin: 0; font-size: 12px; color: var(--red-ink); }
    .hint { margin: 0; font-size: 12px; color: var(--muted); }
    .add { --border-radius: 12px; text-transform: none; margin: 0; }
    .empty { padding: 32px 24px; margin: 0; }
    .foot { --padding-start: 16px; --padding-end: 16px; --padding-bottom: 8px; }
    .note { margin: 0 0 6px; font-size: 12px; color: var(--muted); text-align: center; }
    .apply { --border-radius: 12px; height: 48px; text-transform: none; font-weight: 600; margin: 0; }
    ion-modal.date-modal { --width: 90%; --max-width: 360px; --height: auto; --border-radius: 16px; }
  `,
})
export class FilterModal implements OnInit {
  // Set through componentProps.
  table!: Table;
  layout!: CardLayout;
  conditions: Condition[] = [];
  search = '';
  tabTitle = '';
  focusCol: number | null = null;

  private modals = inject(ModalController);
  private sheets = inject(ActionSheetController);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  drafts = signal<Draft[]>([]);
  picker = signal<{ col: number; side: 'from' | 'to' } | null>(null);

  pickerValue = computed(() => {
    const p = this.picker();
    const d = p ? this.drafts().find((x) => x.col === p.col) : undefined;
    return (p && d ? d[p.side] : null) ?? undefined;
  });

  /** Position of the first number / date card: the "no limit" hint shows there only. */
  firstRange = computed(() => this.drafts().find((d) => d.kind === 'number' || d.kind === 'date')?.col ?? -1);

  /** Columns without a card yet, in sheet order. */
  remaining = computed(() => {
    const used = new Set(this.drafts().map((d) => d.col));
    return this.table.columns.map((_, i) => i).filter((i) => !used.has(i));
  });

  /** The draft turned into conditions (empty and invalid cards are left out), plus the live row count. */
  state = computed(() => {
    const results = this.drafts().map((d) => this.toCondition(d));
    const conditions = results.map((r) => r.cond).filter((c): c is Condition => c !== null);
    const hasError = this.drafts().some((d) => this.check(d).msg !== null);
    const filter = { search: this.search, conditions };
    const count = filterRows(this.table, this.layout, filter).length;
    return { conditions, hasError, count, narrowing: isFiltering(filter) };
  });

  applyText = computed(() => {
    const s = this.state();
    const total = this.table.rows.length;
    if (!s.narrowing) return total === 1 ? 'Show 1 row' : `Show all ${total} rows`;
    return s.count === 1 ? 'Show 1 row' : `Show ${s.count} rows`;
  });

  constructor() {
    addIcons({ add, calendarOutline, close });
  }

  ngOnInit() {
    this.drafts.set(this.conditions.map((c) => this.fromCondition(c)));
    if (this.focusCol !== null) setTimeout(() => this.reveal(this.focusCol!, false), 350);
  }

  onNumberInput = onNumberInput;

  dec(col: number) {
    return decimalSeparator(this.table, col);
  }

  private parsed(col: number, s: string): number | null {
    return s.trim() === '' ? null : parseNumber(s, this.dec(col));
  }

  private numberText(col: number, n: number | null): string {
    return n === null ? '' : numberText(n, this.dec(col));
  }

  header(col: number): string {
    return this.table.columns[col].header;
  }

  options(col: number): string[] {
    return choiceOptions(this.table, col);
  }

  typeLabel(d: Draft | { col: number; kind: ConditionKind }): string {
    const c = this.table.columns[d.col];
    if (c.type === 'formula') return 'formula';
    return { text: 'text', number: 'number', date: 'date', photo: 'photo in Drive', url: 'link', choice: 'choice', boolean: 'yes / no', formula: 'formula' }[c.type];
  }

  dateText(iso: string | null): string {
    if (!iso) return 'Any';
    return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  }

  check(d: Draft): Check {
    const none: Check = { msg: null, minBad: false, maxBad: false, dateBad: false };
    if (d.kind === 'number') {
      const min = this.parsed(d.col, d.min);
      const max = this.parsed(d.col, d.max);
      const minBad = d.min.trim() !== '' && min === null;
      const maxBad = d.max.trim() !== '' && max === null;
      if (minBad || maxBad) return { ...none, msg: 'Enter a number.', minBad, maxBad };
      if (min !== null && max !== null && min > max) return { ...none, msg: 'Min is larger than Max.', minBad: true, maxBad: true };
    }
    if (d.kind === 'date' && d.from && d.to && d.from > d.to) return { ...none, msg: 'From is after To.', dateBad: true };
    return none;
  }

  patch(col: number, p: Partial<Draft>) {
    this.drafts.update((list) => list.map((d) => (d.col === col ? { ...d, ...p } : d)));
  }

  remove(col: number) {
    this.drafts.update((list) => list.filter((d) => d.col !== col));
  }

  clearAll() {
    this.drafts.set([]);
  }

  async addColumn() {
    const sheet = await this.sheets.create({
      header: 'Filter by column',
      buttons: [
        ...this.remaining().map((i) => ({
          text: `${this.header(i)} · ${this.typeLabel({ col: i, kind: conditionKind(this.table, i) })}`,
          handler: () => {
            this.drafts.update((list) => [...list, this.emptyDraft(i)]);
            setTimeout(() => this.reveal(i, true), 60);
          },
        })),
        { text: 'Cancel', role: 'cancel' },
      ],
    });
    await sheet.present();
  }

  openPicker(col: number, side: 'from' | 'to') {
    this.picker.set({ col, side });
  }

  /** Called by the date picker: a yyyy-mm-dd value, or nothing after its Clear button. */
  pick(v: string | string[] | null | undefined) {
    const p = this.picker();
    if (!p) return;
    const iso = typeof v === 'string' && v ? v.slice(0, 10) : null;
    this.patch(p.col, { [p.side]: iso });
  }

  apply() {
    if (this.state().hasError) return;
    this.modals.dismiss(this.state().conditions, 'apply');
  }

  close() {
    this.modals.dismiss(null, 'cancel');
  }

  private reveal(col: number, focus: boolean) {
    const el = this.host.nativeElement.querySelector<HTMLElement>(`.cond[data-col="${col}"]`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    if (focus) (el.querySelector('ion-input') as (HTMLElement & { setFocus?: () => void }) | null)?.setFocus?.();
  }

  private emptyDraft(col: number): Draft {
    return { col, kind: conditionKind(this.table, col), text: '', values: [], min: '', max: '', from: null, to: null, bool: true, has: true };
  }

  private fromCondition(c: Condition): Draft {
    const d = this.emptyDraft(c.col);
    switch (c.kind) {
      case 'text': return { ...d, text: c.text };
      case 'choice': return { ...d, values: [...c.values] };
      case 'number': return { ...d, min: this.numberText(c.col, c.min), max: this.numberText(c.col, c.max) };
      case 'date': return { ...d, from: c.from === null ? null : serialToIso(c.from), to: c.to === null ? null : serialToIso(c.to) };
      case 'boolean': return { ...d, bool: c.value };
      case 'photo': return { ...d, has: c.has };
    }
  }

  /** null cond = the card is empty or invalid, so it adds no condition. */
  private toCondition(d: Draft): { cond: Condition | null } {
    const header = this.header(d.col);
    const base = { col: d.col, header };
    switch (d.kind) {
      case 'text':
        return { cond: d.text.trim() ? { ...base, kind: 'text', text: d.text.trim() } : null };
      case 'choice':
        return { cond: d.values.length ? { ...base, kind: 'choice', values: d.values } : null };
      case 'number': {
        if (this.check(d).msg) return { cond: null };
        const min = this.parsed(d.col, d.min);
        const max = this.parsed(d.col, d.max);
        return { cond: min === null && max === null ? null : { ...base, kind: 'number', min, max } };
      }
      case 'date': {
        if (this.check(d).msg) return { cond: null };
        const from = d.from ? isoToSerial(d.from) : null;
        const to = d.to ? isoToSerial(d.to) : null;
        return { cond: from === null && to === null ? null : { ...base, kind: 'date', from, to } };
      }
      case 'boolean':
        return { cond: { ...base, kind: 'boolean', value: d.bool } };
      case 'photo':
        return { cond: { ...base, kind: 'photo', has: d.has } };
    }
  }
}

import { Injectable, effect, inject, signal, untracked } from '@angular/core';
import { SheetStore } from './sheet-store.service';
import { cardLayout } from './format';
import { Condition, filterRows, sanitizeConditions } from './row-filter';

/**
 * Search text and filter conditions of the row list. Lives here (not in the page) so the row form can tell
 * the user when a row they just saved is hidden by the filter.
 * Resets when another sheet or tab is opened, because the columns differ.
 */
@Injectable({ providedIn: 'root' })
export class ListFilter {
  private store = inject(SheetStore);
  readonly search = signal('');
  readonly conditions = signal<Condition[]>([]);
  private scope = '';

  constructor() {
    effect(() => {
      const scope = `${this.store.file()?.id ?? ''}:${this.store.tab()?.sheetId ?? ''}`;
      const table = this.store.table();
      untracked(() => {
        if (scope !== this.scope) {
          this.scope = scope;
          this.clear();
        } else if (table && this.conditions().length) {
          // After a refresh: drop conditions whose column no longer exists.
          const kept = sanitizeConditions(table, this.conditions());
          if (kept.length !== this.conditions().length) this.conditions.set(kept);
        }
      });
    });
  }

  clear() {
    this.search.set('');
    this.conditions.set([]);
  }

  /** True when the row exists in the loaded table but the current search / conditions hide it. */
  hidesRow(rowIndex: number): boolean {
    const t = this.store.table();
    if (!t || !t.rows.some((r) => r.rowIndex === rowIndex)) return false;
    const shown = filterRows(t, cardLayout(t.columns), { search: this.search(), conditions: this.conditions() });
    return !shown.some((r) => r.rowIndex === rowIndex);
  }
}

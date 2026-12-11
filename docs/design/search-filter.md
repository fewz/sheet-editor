# Design: search, advanced filter, back-to-exit toast

Plan: `docs/plans/search-filter-back.md` (slug `search-filter-back`). Screens touched: sheet row list (`sheet.page.ts`), new filter modal (`filter.modal.ts`), app shell toast (`app.ts`).

## Concept

- **A search bar is always visible above the list, with a Filter button beside it.**
  - Why: the user's main task is finding rows or a month's total. A search icon hidden in the toolbar would add a tap every time.
- **Active conditions show as removable chips under the search bar.**
  - Why: a filtered list looks the same as a short list. Chips make it clear the list is filtered, and each chip can be removed with one tap.
- **The filter modal is a full-screen modal styled like the row form**, with one card per condition.
  - Why: it reuses patterns the user already knows: the close (x) / title + tab / solid action button header, the `fill="outline"` inputs and the date modal.
- **Colours come only from `src/styles.scss`.** Green-soft is used for anything that is "on" (active Filter button, chips), the same as the `.badge.edit` style. Red-ink is used for errors.
- No new npm packages. Icons come from `ionicons`, which the app already uses: `optionsOutline`, `closeCircle`, `calendarOutline`, `add`, `close`.

---

## 1. Sheet page: search bar and Filter button

### Placement (top to bottom)

```
ion-header
  ion-toolbar           back | sheet name | refresh, settings      (unchanged)
  ion-toolbar           tab segment, only if >1 tab                (unchanged)
  ion-toolbar.search    [ searchbar ............ ] [ Filter (2) ]  (new)
                        [chip x] [chip x] [chip x]  Clear all      (new, only if ≥1 condition)
ion-content
  banners (view-only, offline, truncated, error)                   (unchanged)
  summary card   "12 of 120 rows"                                  (changed, §4)
  list / empty state / skeleton
  FAB
```

- **The search toolbar sits inside `ion-header`, so it stays fixed and does not scroll.**
  - Why: the user refines the search while looking deep in a long list, and the badge stays visible.
  - Cost: the header grows by about 60px, plus 40px when chips are shown. On a 720px-tall phone, the list still gets about 65% of the height. That is acceptable.
- **It comes after the tab segment.**
  - Why: the tab is the scope of the search (the filter resets when the tab changes), so the scope reads first.

### Layout and styles

- `<ion-toolbar class="search">` with `--padding-start: 16px; --padding-end: 16px; --padding-top: 4px; --padding-bottom: 8px`.
- Inside it, a `div.search-row` (`display: flex; gap: 8px; align-items: center`) holds:
  - **`ion-searchbar`**: `flex: 1; padding: 0; height: 44px`.
    - Settings: `[debounce]="250"`, `showClearButton="always"`, `[animated]="false"`, `enterkeyhint="search"`.
    - Styles: `--background: #fff; --border-radius: 12px; --box-shadow: 0 0 0 1px var(--line); --placeholder-color: var(--muted); --icon-color: var(--muted)`.
    - Pressing Enter only closes the keyboard (blur). Filtering already runs while typing.
  - **Filter `ion-button`**: `height: 44px; margin: 0; --border-radius: 12px; --padding-start: 12px; --padding-end: 12px; text-transform: none; font-weight: 600; font-size: 14px`.
    - Contents: `<ion-icon slot="start" name="options-outline">` and the text `Filter`.
    - **Idle:** `fill="outline"`, `--background: #fff; --border-color: var(--line); --border-width: 1px; --color: var(--ink)`.
    - **Active (≥1 condition):** `--background: var(--green-soft); --border-color: var(--ion-color-primary); --color: #0a5c3b`, followed by an inline `<ion-badge color="primary">N</ion-badge>`.
      - Badge styles: `min-width: 20px; height: 20px; border-radius: 10px; font-size: 12px; margin-left: 6px; padding: 3px 6px`.
    - `aria-label`: `Filter` when idle, `Filter, N active` when active.
    - The badge counts **conditions only**. The search text is not counted, because the search bar already shows it.

### Placeholder

- Format: `Search ` + the headers of the card fields that exist, joined with `, `, in card order: title, subtitle (date), extra, amount.
  - Example: `Search Item, Date, Note, Amount`.
  - If the text is too long, the searchbar cuts it with an ellipsis.
- Fallback when there are no headers: `Search rows`.
- Why: the placeholder tells the user that search covers only the card fields. Columns that are not on the card are reached through Filter.

### Disabled states

- **Table not loaded yet (skeleton showing):** searchbar `[disabled]="true"`, Filter button disabled.
  - Why: the toolbar stays in place, so the layout does not jump when the data arrives.
- **Tab has 0 rows:** searchbar and Filter button both disabled. The existing "No rows yet" empty state shows.

---

## 2. Active-filter chips

- **Container:** `div.chips` inside the same search toolbar, under `.search-row`.
  - Styles: `display: flex; gap: 8px; align-items: center; padding-top: 8px; overflow-x: auto; white-space: nowrap; scrollbar-width: none`.
  - The chips stay on one line and scroll sideways.
- **Shown only when at least 1 condition is applied.** The search text never becomes a chip.
- **Each chip is an `ion-chip`:**
  - Styles: `margin: 0; height: 32px; --background: var(--green-soft); --color: #0a5c3b; font-size: 13px; font-weight: 500; max-width: 240px`.
  - The label is in a `span` with `overflow: hidden; text-overflow: ellipsis`.
  - The remove icon comes last: `<ion-icon name="close-circle">`, 18px.
- **Tapping the chip body** opens the filter modal with that condition's card scrolled into view.
- **Tapping the x** removes only that condition. It has its own click handler with `stopPropagation` and `aria-label="Remove filter <Header>"`.
- **Clear all:** an `ion-button fill="clear" size="small" color="primary"` with `flex-shrink: 0; text-transform: none`, after the last chip.
  - It clears all conditions **and** the search text. "All" means everything that narrows the list.

### Chip text per type

Format: `<Header>: <value>`. Values longer than 20 characters are cut with `…`.

| Type | Condition | Chip text |
|---|---|---|
| text, url, formula (text) | contains | `Note: "bensin"` |
| choice | 1 value | `Category: Food` |
| | 2 values | `Category: Food, Fuel` |
| | 3+ values | `Category: Food +2` |
| number, formula (numeric) | min and max | `Amount: 10.000–50.000` (en dash, no spaces) |
| | min only | `Amount: from 10.000` |
| | max only | `Amount: up to 50.000` |
| date | from and to | `Date: 1 Jun 2026–30 Jun 2026` |
| | from only | `Date: from 1 Jun 2026` |
| | to only | `Date: until 30 Jun 2026` |
| boolean | | `Paid: Yes` / `Paid: No` |
| photo | | `Receipt: has photo` / `Receipt: no photo` |

- **Number formatting:** use the column's own thousands and decimal separators (the same detection as `formatTotal`), with **no** currency prefix or suffix. For example, `10.000` in an Indonesian-style sheet and `10,000` in an English one.
- **Date formatting:** `toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })` gives `1 Jun 2026`. It is fixed to `en-GB` so it reads the same on every phone.

---

## 3. Filter modal (`filter.modal.ts`)

- Opened with `ModalController.create({ component: FilterModal, componentProps: { table, layout, conditions, search } })`. It is a full-screen modal, like `SettingsModal`.
- The modal edits a **draft** copy of the conditions. Nothing changes on the list until the user taps Apply.

### Header (copies the row form)

- `ion-toolbar` with:
  - **start:** `ion-button` with `<ion-icon slot="icon-only" name="close">`, `aria-label="Close"`. It closes the modal and **discards** the draft.
  - **title:** two lines, using the `.t` / `.s` styles of `row-form.page.ts`.
    - `.t` (18px, 700): `Filter`.
    - `.s` (12px, muted): the tab title, for example `Expenses`.
  - **end:** `ion-button fill="clear" color="medium"` with the text `Clear`, `text-transform: none`.
    - It removes all draft conditions. It does not close the modal; the footer button then reads `Show all 120 rows`.
    - It is hidden when the draft has no conditions.
- The Android back button or gesture acts the same as Close. Ionic does this once `@capacitor/app` is added.

### Body (`ion-content`)

- Wrapper: `div.conds` with `padding: 16px 16px 24px; display: flex; flex-direction: column; gap: 12px`.
- **One `.card` per condition** (white, 1px `--line` border, 14px radius), with `padding: 14px; display: flex; flex-direction: column; gap: 10px`.
  - **Card head:** `display: flex; align-items: center; gap: 8px`.
    - Header name: 15px, weight 600, `flex: 1`, ellipsis.
    - Type label: 13px, `--muted`. It uses the same words as `typeLabel()` in the row form: `· number`, `· date`, `· choice`, `· yes / no`, `· photo in Drive`, `· link`, `· text`. Formula columns show `· formula`.
    - Remove button: `ion-button fill="clear" color="medium" size="small"` with an `icon-only` `close` icon and `aria-label="Remove <Header> filter"`.
  - **Card body:** the input for the column type (table below).
- **Add column button:** under the cards. It is an `ion-button expand="block" fill="outline" color="dark"` with `--border-radius: 12px; text-transform: none`, an `add` icon in the `start` slot, and the text `Add column`.
  - It opens an **action sheet** (`ActionSheetController`):
    - header: `Filter by column`;
    - one button per column of the current tab that does **not** have a condition yet, in sheet order, with the text `<Header> · <type label>`;
    - a last button `Cancel` with role `cancel`.
  - Why an action sheet: the app already uses `interface="action-sheet"` for its selects, and an action sheet scrolls when there are many columns.
  - The new card is added **at the bottom** and scrolled into view. A text column focuses its input; a number column focuses Min.
  - The button is hidden when every column already has a condition.
- **Empty draft:** when the draft has no conditions, show `p.empty-state` (with padding reduced to `32px 24px`) with the text `Pick a column to filter by, for example a date range or an amount.`, followed by the Add column button.

### Input per type

All inputs use `fill="outline"; --border-radius: 12px; --background: #fff`, the same as in the row form.

| Column type | Input | Default when added | Details |
|---|---|---|---|
| text, url, formula (text) | `ion-input` | empty | `placeholder="Contains…"`, `[clearInput]="true"`, `inputmode="text"` (`url` for url columns). Matching ignores case. |
| choice | `ion-select [multiple]="true" interface="alert"` | none | `placeholder="Any value"`. Alert header: the column header. Options come from `col.choices`. If a column has no `choices`, use the distinct non-empty values of that column in the tab, sorted A–Z. The select shows the chosen values joined with `, `. Uses `interface="alert"` because `action-sheet` does not support `multiple`. |
| number, formula (numeric) | two `ion-input`s in a row: `display: grid; grid-template-columns: 1fr auto 1fr; gap: 8px; align-items: center` | both empty | Left: `placeholder="Min"`. Middle: an en dash `–` in `--muted`. Right: `placeholder="Max"`. Both use `inputmode="decimal"`. They accept the column's separators (`10.000` or `10000`) and are parsed like the row form's number input. |
| date | **From** and **To**, side by side (`grid-template-columns: 1fr 1fr; gap: 8px`) | both empty | Each has a small label above it (12px, `--muted`): `From` / `To`. Under each label is an `ion-button expand="block" fill="outline" color="dark"` with `--border-radius: 12px; text-transform: none` and `<ion-icon slot="start" name="calendar-outline">`. Its text is the date (`1 Jun 2026`) or `Any` when empty. The button opens an `ion-modal` (the same `keepContentsMounted` + `ng-template` pattern as the row form) with `<ion-datetime presentation="date" [showDefaultButtons]="true" [showClearButton]="true">`. The datetime's Clear empties that side. |
| boolean | `ion-segment` with two `ion-segment-button`s: `Yes`, `No` | `Yes` | Always valid. |
| photo | `ion-segment`: `Has photo`, `No photo` | `Has photo` | Always valid. |

- **Why a plain button for dates, not `ion-datetime-button`:** `ion-datetime-button` always shows a date, so it cannot show the "no limit" state. `Any` makes the open end of a range clear.
- **Formula columns:** a formula column is treated as numeric when all of its non-empty raw values are numbers. Then it uses the number input and the type label `· formula`. Otherwise it uses the text input.
- **Hint under number and date inputs:** 12px, `--muted`, text `Leave one empty for no limit.`. Show it on the first range card only, so it does not repeat.

### Validation

- **Invalid range:**
  - Number condition where Min > Max: error `Min is larger than Max.`
  - Date condition where From is after To: error `From is after To.`
  - Number field text that cannot be read as a number: error `Enter a number.`
- **How an error shows:**
  - The bad input or inputs get the `ion-invalid ion-touched` classes, so Ionic paints them with the danger colour `#a3261a`.
  - The error text appears under the pair (12px, `color: var(--red-ink)`), with `role="alert"`.
  - The Apply button is **disabled** while any card has an error.
- **The two values are never swapped silently.** Why: a swapped range hides a typo, such as 50.000 typed as 5.000, and the user would trust a wrong total.
- **Empty conditions are dropped on Apply:** a text input with no text, a choice select with nothing picked, or a range with both ends empty. They do not count toward the badge.
  - Why: an empty condition matches everything, so keeping it would only make the badge wrong.

### Footer (Apply)

- `ion-footer` > `ion-toolbar` with `--padding-start: 16px; --padding-end: 16px; --padding-bottom: 8px`.
- **Search note:** shown only when there is search text, above the button. Text `Search "bensin" also applies.`, 12px, `--muted`, centred, `margin-bottom: 6px`.
- **Apply button:** `ion-button expand="block" color="primary"` with `--border-radius: 12px; height: 48px; text-transform: none; font-weight: 600`.
  - The text is a live count of the rows that match the draft conditions **and** the current search:
    - `Show 12 rows`
    - `Show 1 row`
    - `Show 0 rows`
    - `Show all 120 rows`, when nothing narrows the list.
  - Why a live count: the user sees "0 rows" before applying, so there is no dead end.
  - The button is disabled only when there is a validation error. `Show 0 rows` stays enabled.
- **After Apply:**
  - the modal closes;
  - empty conditions are dropped;
  - the chips and badge update;
  - the list scrolls to the top (`ion-content.scrollToTop(0)`).

---

## 4. Summary card while filtering

- **The search or filter is "active"** when the search text (trimmed) is not empty or at least one condition is applied.
- **Totals:** while active, the `Total · <Header>` values are the sums of the **visible** rows, formatted the same way as `formatTotal` (prefix, separators). The labels stay as they are.
- **Count:** the `.count` element (`aria-live="polite"`) shows:

| State | Text | Style |
|---|---|---|
| not active | `120 rows` / `1 row` | unchanged: 13px, `#b9c4be` |
| active | `12 of 120 rows` / `1 of 120 rows` | 13px, **`#fff`, weight 600**, so it stands out |

- **No number columns:** the summary card is hidden today, which would hide the count.
  - While active, show a plain line instead: `p.filter-count` with `margin: 12px 16px 0; font-size: 13px; color: var(--muted)`, text `12 of 120 rows`.
- **0 matching rows:** hide the summary card. The empty state in §5 takes its place.
- **Order:** still newest first, the same as today.

---

## 5. States

| State | What the user sees |
|---|---|
| **No rows match** | Instead of the list: `p.empty-state` with the text below, then a centred `ion-button fill="outline" color="dark"` (`--border-radius: 12px; text-transform: none`) with the text `Clear all`. The button clears the search and all conditions. |
| | search only: `No rows match "bensin".` |
| | filter only: `No rows match these filters.` |
| | both: `No rows match "bensin" with these filters.` |
| **Tab has 0 rows** | The existing `No rows yet…` empty state is unchanged. Search and Filter are disabled. |
| **Loading** | The existing 4 skeleton cards. The search toolbar is visible but disabled (§1). No chips. |
| **Offline (cached data)** | The existing amber banner is unchanged. Search, filter, chips and totals all work on the cached rows; no network is needed. |
| **Pull to refresh / Refresh** | Search and conditions are **kept**, and the list re-filters on the new data. A condition whose column no longer exists (same header and position) is dropped without a message. |
| **Read-only sheet** | The existing view-only banner. Search and filter work exactly the same; only the FAB is hidden, as today. |
| **Tab has no column of a type** | Nothing special. The Add column action sheet lists only the tab's real columns, so for example there is no date range on a tab without a date column. |
| **Tab has no columns at all** | Add column is disabled. The modal's empty text becomes `This tab has no columns to filter.` |
| **Tab switch** | Search text and all conditions **reset**. Chips disappear and the badge clears. The summary count goes back to `N rows`. No message. Why: columns differ per tab, so a kept condition could point at the wrong column. |
| **Header row changed in Sheet settings** | Same as a tab switch (reset), because the columns change. |
| **Another sheet opened** | Reset. |
| **Row opened, then back** | Search and conditions are kept, and the scroll position too (Ionic keeps the page alive). |
| **Row added or edited and now hidden by the filter** | Kept as is, with the existing `Row added` / `Row saved` toast. See open decision 3. |

---

## 6. Back button: exit toast

- **When:** the first back press on a root page (`/sheets`, `/login`).
- **Style:** it reuses the existing toast style (`ToastController`, as in `row-form.page.ts`).
  - message: `Press back again to exit`
  - duration: `2000` ms
  - color: `dark`
  - position: `bottom`
  - no buttons, no icon
- **A second back within those 2 s exits the app.** After 2 s, back shows the toast again.
- Back on the sheet page goes to `/sheets`, as today. It does **not** clear the search first. Why: the search is lost anyway when the user leaves the sheet, and an extra step on back would feel like the button is broken.
- Back while the filter modal, a date picker, an alert or an action sheet is open closes only that overlay. Ionic handles this.

---

## Texts (all, English)

- Search placeholder: `Search <headers>` / `Search rows`
- Filter button: `Filter`
- Filter button aria-label: `Filter` / `Filter, N active`
- Chip remove aria-label: `Remove filter <Header>`
- Chips row button: `Clear all`
- Modal header: `Filter`, `<tab title>`, `Clear`, aria-label `Close`
- Card remove aria-label: `Remove <Header> filter`
- Add column: `Add column`
- Action sheet: header `Filter by column`, buttons `<Header> · <type>`, `Cancel`
- Inputs:
  - `Contains…`
  - `Any value`
  - `Min`, `Max`
  - `From`, `To`, `Any`
  - `Yes`, `No`
  - `Has photo`, `No photo`
- Hint: `Leave one empty for no limit.`
- Errors: `Min is larger than Max.`, `From is after To.`, `Enter a number.`
- Modal empty text: `Pick a column to filter by, for example a date range or an amount.` / `This tab has no columns to filter.`
- Footer: `Search "<text>" also applies.`, `Show N rows`, `Show 1 row`, `Show all N rows`
- Count: `N of M rows`, `1 of M rows`
- No match:
  - `No rows match "<text>".`
  - `No rows match these filters.`
  - `No rows match "<text>" with these filters.`
  - button `Clear all`
- Toast: `Press back again to exit`

## Files

- `docs/design/search-filter.md`: this spec. It is the only file the designer changed. There is no design artifact for this project.
- For the engineer to create or change, per the plan:
  - `src/app/pages/sheet.page.ts`
  - `src/app/pages/filter.modal.ts`
  - `src/app/app.ts`
- Icons to register with `addIcons`: `optionsOutline`, `closeCircle`, `calendarOutline` (new), plus `add` and `close` in the modal.

## Open decisions for the manager

1. **Live count on the Apply button (`Show 12 rows`) versus a plain `Apply`.**
   - Recommended: the live count. The modal can run the same `filterRows` on the draft, and it costs little.
   - If it complicates the modal, use `Apply` and nothing else in this spec changes.
2. **Date presets** (for example `This month`, `Last month` chips under From/To).
   - They are not in the plan, so they are left out.
   - They would make the main use case ("this month's total") a one-tap action. Worth a follow-up.
3. **Row added or saved while a filter hides it.** The user may think the save failed.
   - Option: when the saved row does not match the filter, change the toast to `Row added. Hidden by your filters.` / `Row saved. Hidden by your filters.`
   - This needs the sheet page's filter state to be reachable from the form. It is left out unless the manager wants it.
4. **Choice columns without `col.choices`:** the spec falls back to the distinct values in the tab. The engineer should confirm whether `inferType` always fills `choices` for choice columns.

# Search, advanced filter and Android back button

## Goal
- On a sheet's row list, the user can type a keyword and see only the rows whose **shown card fields** contain it.
- Next to the search bar, one **Filter** button opens an advanced filter: the user picks one or more columns and sets a condition for each, with an input that matches the column type (date picker for dates, number inputs for numbers, a range for numbers and dates).
- The Android back button / back gesture goes back one screen instead of closing the app. On the root screen, the first back shows "Press back again to exit"; a second back within 2 seconds closes the app.

## Approach
- **Filtering is pure logic in `core/`**, separate from the page, so it can be unit tested like `table-model.ts`.
  - Reason: the matching rules (case, number parsing, date serials, empty cells) are where bugs hide; tests catch them without a phone.
- **Search matches only the card fields** (`cardLayout`: title, subtitle/date, extra, amount), using the `display` text the user sees.
  - Reason: this is what the request asks, and matching the visible text means "Rp12.000" is found by typing "12.000", exactly as shown.
  - Case-insensitive, trims spaces, all words must match (e.g. "bensin juni" finds rows containing both).
- **Advanced filter works on all columns of the current tab**, one condition per chosen column, conditions combined with AND.
  - Input per type:

    | Column type | Filter input | Matches |
    |---|---|---|
    | text, url, formula (text) | text box | contains (case-insensitive) |
    | choice | multi-select of the dropdown values | any selected value |
    | number, formula (numeric) | **Min** and **Max** number inputs (either may be empty) | `min ≤ raw ≤ max` |
    | date | **From** and **To** date pickers (either may be empty) | `from ≤ date ≤ to` (raw serial) |
    | boolean | Yes / No segment | equals |
    | photo | Has photo / No photo | non-empty / empty |

  - Number and date compare the **raw** value (`Row.raw`), not the formatted text. Reason: "1.500" vs "1,500" formats and date display formats differ per sheet; raw values do not.
  - Rows with an empty cell do not match a range condition on that column.
- **Search + filter together:** a row is shown only if it passes both.
- **Totals and count follow the filter.** The summary shows totals of the visible rows and "N of M rows" while a search or filter is active. Reason: the user filtering by month wants that month's total. (Open question below.)
- **Filter state lives in the sheet page** and resets when the user switches tab or opens another sheet (columns differ). It survives opening a row and coming back, because Ionic keeps the list page alive in its stack.
- **Back button: add the `@capacitor/app` plugin.**
  - Root cause: without `@capacitor/app`, Capacitor does not deliver the Android back event to the web app, so the Activity just finishes → the app closes.
  - With it, Ionic's `ion-router-outlet` handles back automatically (pops the page; closes an open modal, alert or date picker first).
  - On top of that, in `app.ts`, a low-priority `Platform.backButton` handler:
    - If the outlet cannot go back and the page is not a root (`/sheets` or `/login`), e.g. the app was opened straight on a row: go to the parent (`/sheet/:id` or `/sheets`).
    - On a root page: first back → toast "Press back again to exit" (2 s); second back within 2 s → `App.exitApp()`.
  - Reason for a toast, not a dialog: it is the standard Android pattern and matches "press back again" in the request; a Yes/No dialog would need an extra tap.

## Parts and how they connect
- **`src/app/core/row-filter.ts`** (new): types `RowFilter` (search text + list of column conditions) and pure `matchesSearch`, `matchesConditions`, `filterRows(table, layout, filter)`.
- **`src/app/core/row-filter.spec.ts`** (new): unit tests for every type, empty cells, open-ended ranges, multi-word search.
- **`src/app/pages/sheet.page.ts`**: search bar + Filter button under the toolbar; active-filter chips; uses `filterRows` for the list, totals and count; "no rows match" empty state with a Clear action.
- **`src/app/pages/filter.modal.ts`** (new): the advanced filter sheet (choose columns, typed inputs, Apply / Clear).
- **`src/app/core/format.ts`**: `formatTotal` takes the rows to sum (or a filtered table) so totals follow the filter.
- **`src/app/app.ts`**: back button handler + double-back-to-exit toast.
- **`package.json` + `android/`**: `@capacitor/app` (^9, same major as the other Capacitor plugins), then `npx cap sync android`.

## Design needed?
Yes. The search bar, Filter button, the filter modal (column picker + per-type inputs), active-filter chips and the "no rows match" state are new visible UI with no spec in `docs/design/`. The back button toast reuses the existing toast style and needs no design.

## Steps
1. [x] [designer] Write `docs/design/search-filter.md`: search bar + Filter button placement (with the tab segment and summary), filter modal layout and every per-type input, chips for active filters, badge on the Filter button showing the number of active conditions, summary "N of M rows", empty / loading / offline / read-only states, all texts. Ionic components and the colours in `src/styles.scss`. → user approves.
2. [x] [engineer] Add `@capacitor/app` (approved as part of this plan), back button handler in `app.ts`, `npx cap sync android`.
3. [x] [engineer] `core/row-filter.ts` + tests.
4. [x] [engineer] Filter modal, sheet page search/filter UI, totals on filtered rows, per the design spec.
5. [x] [manager] verify: read the diff, `npx ng test --watch=false`, `npx ng build`, check in the browser preview (`npm start`) that search and filter work. Report "not tried on a phone" for the back gesture and exit toast. (Tests + build pass; browser preview not done: it needs Google sign-in and the client id is still REPLACE_ME.)

## Relevant files
- `src/app/pages/sheet.page.ts`: the row list, card layout use, totals.
- `src/app/core/format.ts`: `cardLayout` (which fields are shown), `formatTotal`.
- `src/app/core/table-model.ts`: `Column`, `Row` (`display` vs `raw`), `FieldType`, `serialToIso`.
- `src/app/core/sheet-store.service.ts`: `table`, `tab`, `selectTab` (when to reset filters).
- `src/app/pages/row-form.page.ts`: existing `ion-datetime` usage to copy for the date picker.
- `src/app/app.ts`, `src/app/app.config.ts`, `src/app/app.routes.ts`: shell, routes (roots and parents).
- `android/app/src/main/java/com/fewz/sheeteditor/MainActivity.java`: must stay as is (social-login hook).
- `src/styles.scss`: colours.

## Risks and open questions
- **New package `@capacitor/app`** — CLAUDE.md says ask first. Approving this plan approves adding it. There is no clean fix without it.
- **"If the field was field, advance filter can use range"** — read as "if the field is a **number or date**, use a range". Correct?
- **Totals follow the filter** — recommended; say if you want totals to stay for all rows.
- **Search fields** — only the 4 card fields, as asked. Columns not on the card are reachable through the advanced filter.
- **Unsaved form** — back on the add/edit form will leave it without asking, as today with the on-screen back arrow. A "Discard changes?" prompt is out of scope unless you want it.
- **Formula columns** — treated as numeric if their raw values are numbers, else as text.
- **Not verifiable by agents:** back gesture, exit toast and `exitApp` only on a phone/APK.

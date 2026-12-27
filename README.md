# Sheet Editor

Android app (Ionic + Angular + Capacitor) to view, add, edit and delete rows in any Google Sheet you own or that is shared with you, with receipt photos stored in Google Drive.

- Sign in with Google. The app works with the user's own access: view-only shares are read-only in the app.
- Works with any layout: it finds the header row and the table columns, and guesses each column's type (date, number, photo link, dropdown, yes/no, formula, text).
- Edits and deletes re-check the row first, so a row that someone changed in the meantime is never overwritten.
- Deleting removes only the table's cells (and shifts the cells below up), so totals or notes next to the table stay intact.
- Offline: the last loaded data stays viewable; saving needs internet.

First-time setup (Google Cloud, signing key, GitHub secrets): [docs/google-cloud-setup.md](docs/google-cloud-setup.md).

## Develop

Needs Node 24.

```bash
npm ci
npx ng test --watch=false   # unit tests for header/type detection and input parsing
npx ng build
npx cap sync android        # then open android/ in Android Studio, or let GitHub Actions build the APK
```

## Code map

- `src/app/core/table-model.ts`: header row, table span and column type detection (pure functions, tested).
- `src/app/core/sheets.service.ts`, `drive.service.ts`: Google Sheets and Drive REST calls.
- `src/app/core/sheet-store.service.ts`: the open sheet, tab loading, offline cache, add/edit/delete with the row check.
- `src/app/core/auth.service.ts`: Google sign-in via `@capgo/capacitor-social-login` (needs the modified `MainActivity`).
- `src/app/core/photo-folder.ts`: which Drive folder new photos go to (laundry sheets use the folder in `config.ts` unless sheet settings say otherwise).
- `src/app/pages/`: screens (sign in, sheet list, rows, row detail, add/edit form, sheet settings).

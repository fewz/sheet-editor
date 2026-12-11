# CLAUDE.md — Sheet Editor

Android app (Ionic + Angular + Capacitor) to view and edit rows of any Google Sheet the user can open.

## Stack & commands

- Ionic 9 + Angular 22 (standalone components), Capacitor 9, TypeScript 6, RxJS 7.
- App id `com.fewz.sheeteditor`, app name "Sheet Editor". Web build goes to `dist/google-sheet-editor/browser`; native project in `android/`.
- Tests: Vitest via `ng test` (jsdom). Formatting: prettier. No linter or e2e set up yet.
- Developer OS: Windows. Give commands that run in PowerShell.

```powershell
npm start              # ng serve (browser)
npx ng build           # build to dist/google-sheet-editor/browser
npx ng test --watch=false   # unit tests
npx cap sync android   # after a build, copy web assets to android/
```

## Code map & setup

See `README.md` (code map) and `docs/google-cloud-setup.md` (Google Cloud, signing key, GitHub secrets). The Google Web client id goes in `src/app/core/config.ts` (`GOOGLE_WEB_CLIENT_ID`, still `REPLACE_ME`).

## Agent workflow

Used by `/feature` (manager), `designer` and `engineer`.

- **Plans:** `docs/plans/<slug>.md`.
- **Design specs:** `docs/design/<slug>.md`.

### Who touches what

| Area | Owner |
|---|---|
| `docs/design/**` | designer |
| `src/**`, `android/**`, `docs/google-cloud-setup.md`, `.github/**`, `package.json`, config files | engineer |
| `docs/plans/**` | manager |

### When the designer is needed

- A new screen, or a visible change to an existing one, that no spec in `docs/design/` covers → the designer writes a spec there (layout, texts, empty / loading / error / offline / read-only states), using Ionic components and the colours in `src/styles.scss`. The user approves it before the engineer builds it.
- Logic-only changes (Sheets/Drive API calls, parsing, storage) → no designer.

### Checking a change

- `npx ng test --watch=false`, `npx ng build`.
- Agents cannot test on a phone: report "not tried on a phone" for Google sign-in, camera, and the APK.

### Never do without asking the user

- Add or upgrade npm packages or Capacitor plugins.
- Change `appId`, signing keys, Google Cloud OAuth client ids, or any secret (never commit them).
- Commit, push, or add a git remote.

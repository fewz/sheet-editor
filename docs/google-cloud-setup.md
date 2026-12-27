# Setup: Google Cloud, signing key and GitHub

You do this once. It takes about 20 minutes. Nothing here needs Android Studio.

## 1. Make the signing key (on your computer)

The app must always be signed with the same key, because Google checks the key's SHA-1 fingerprint before it allows sign-in.

You need Java installed (`keytool` comes with it). In a terminal:

```bash
keytool -genkeypair -v -keystore sheet-editor.jks -alias sheeteditor \
  -keyalg RSA -keysize 2048 -validity 10000
```

- Choose a password and remember it. Use the same password for the key when asked.
- **Keep `sheet-editor.jks` safe and never commit it.** If you lose it, you have to make a new key and update Google Cloud.

Get the SHA-1 (you need it in step 2):

```bash
keytool -list -v -keystore sheet-editor.jks -alias sheeteditor | grep SHA1
```

## 2. Google Cloud project

1. Open <https://console.cloud.google.com/> and create a project, for example "Sheet Editor".
2. **APIs & Services → Library**: enable **Google Sheets API** and **Google Drive API**.
3. **Google Auth Platform → Branding** (the OAuth consent screen): app name "Sheet Editor", your email as support and developer contact. Save.
4. **Audience**: user type **External**. Then press **Publish app** so the status is **In production**.
   - Why: in "Testing" mode Google signs everyone out every 7 days.
   - Google will not review the app unless you ask for it. Users will see a "Google hasn't verified this app" screen once; they tap **Advanced → Go to Sheet Editor**. Up to 100 people can use it this way.
5. **Data access → Add or remove scopes**: add `.../auth/spreadsheets` and `.../auth/drive`. Save.
6. **Clients → Create client → Web application**, name "Sheet Editor web". No URLs needed. Copy its **Client ID** (ends with `.apps.googleusercontent.com`).
7. **Clients → Create client → Android**: package name `com.fewz.sheeteditor`, SHA-1 from step 1. (You don't copy anything from this one; it only has to exist.)

## 3. GitHub repository settings

In the repo: **Settings → Secrets and variables → Actions**.

**Variables** tab → New repository variable:

| Name | Value |
|---|---|
| `GOOGLE_WEB_CLIENT_ID` | the Web client ID from step 2.6 |

**Secrets** tab → New repository secret:

| Name | Value |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | the keystore as base64 (command below) |
| `ANDROID_KEYSTORE_PASSWORD` | your keystore password |
| `ANDROID_KEY_ALIAS` | `sheeteditor` |
| `ANDROID_KEY_PASSWORD` | your key password (same as above if you used one password) |
| `MAIL_USERNAME` | your Gmail address; the release email is sent from and to it |
| `MAIL_PASSWORD` | a Gmail [App Password](https://myaccount.google.com/apppasswords) (needs 2-Step Verification), not your normal password |

Make the base64 text:

```bash
# macOS
base64 -i sheet-editor.jks | pbcopy
# Linux
base64 -w0 sheet-editor.jks
# Windows PowerShell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("sheet-editor.jks")) | Set-Clipboard
```

## 4. Build and install

1. **Actions → Android APK → Run workflow** (it also runs on every push to `main`).
2. When it is green, open the run and download **sheet-editor-apk**. Unzip it.
3. Copy the `.apk` to your phone and open it. Android asks to allow installs from that app once.

### Release a version

Push a tag that starts with `v`:

```powershell
git tag v1.1.0
git push origin v1.1.0
```

The workflow builds the APK, publishes it under **Releases** and emails you the download link. The repository is public, so anyone can download a released APK. The newest one is always at <https://github.com/fewz/sheet-editor/releases/latest/download/sheet-editor.apk>.

## If sign-in fails

- "Developer console is not set up correctly" (error 28444): the SHA-1 or package name in the Android client doesn't match, or `GOOGLE_WEB_CLIENT_ID` is the Android client ID instead of the Web one.
- "Access blocked": the scopes from step 2.5 are missing, or the app is still in Testing and your account is not a test user.
- People who only see a sheet but not its photos: share the photo folder with them in Drive too.

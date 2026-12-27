/**
 * Google OAuth "Web application" client ID (NOT the Android one).
 * Credential Manager on Android needs the Web client ID here; the Android client only
 * has to exist in Google Cloud with this app's package name + signing SHA-1.
 * Client IDs are not secrets, so it is fine to commit it. See docs/google-cloud-setup.md.
 */
export const GOOGLE_WEB_CLIENT_ID = '712348549822-3k4o4jgejephi9dvb3vdmpat870pn248.apps.googleusercontent.com';

/**
 * spreadsheets: read and write cells.
 * drive: list sheets shared with the user, read existing photos, upload new photos into any folder
 * the user can edit. drive.readonly + drive.file is not enough: drive.file cannot add a file into
 * a folder the app did not create, and both are "restricted" scopes anyway.
 */
export const GOOGLE_SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive',
];

/** Drive folder for the receipt photos of laundry sheets. Can be changed per sheet in sheet settings. */
export const LAUNDRY_PHOTO_FOLDER = { id: '1_wyshoia8K0Lv4BcLTicKVbEIEyu_zxn', name: 'Nota Transaksi Laundry' };

/** How many rows a tab loads at most. Bigger tabs show a notice. */
export const MAX_ROWS = 3000;

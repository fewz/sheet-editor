import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { IonButton, IonContent, IonIcon, IonSpinner } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { checkmark, gridOutline, logoGoogle } from 'ionicons/icons';
import { AuthService } from '../core/auth.service';
import { errorText } from '../core/sheet-store.service';
import { PrefsService } from '../core/prefs.service';

@Component({
  selector: 'app-login',
  imports: [IonContent, IonButton, IonIcon, IonSpinner],
  template: `
    <ion-content>
      <div class="wrap">
        <div class="top">
          <div class="logo"><ion-icon name="grid-outline" aria-hidden="true"></ion-icon></div>
          <h1>Your Google Sheets, as an app.</h1>
          <p class="lead">See, add, edit and remove rows in any sheet you own or that's shared with you. Receipt photos go straight to Drive.</p>
          <ul>
            <li><ion-icon name="checkmark" aria-hidden="true"></ion-icon>Works with any sheet layout</li>
            <li><ion-icon name="checkmark" aria-hidden="true"></ion-icon>View-only shares stay view-only</li>
            <li><ion-icon name="checkmark" aria-hidden="true"></ion-icon>Snap a receipt, it lands in Drive</li>
          </ul>
        </div>
        <div class="bottom">
          @if (error()) {
            <div class="banner error" role="alert">{{ error() }}</div>
          }
          <ion-button expand="block" fill="outline" color="dark" class="google" (click)="signIn()" [disabled]="busy()">
            @if (busy()) {
              <ion-spinner name="crescent"></ion-spinner>
            } @else {
              <ion-icon slot="start" name="logo-google" aria-hidden="true"></ion-icon>
              Sign in with Google
            }
          </ion-button>
          <p class="note">Google will ask to let the app see your Sheets and Drive files. The app only changes what you already have edit access to.</p>
        </div>
      </div>
    </ion-content>
  `,
  styles: `
    .wrap { min-height: 100%; box-sizing: border-box; display: flex; flex-direction: column; padding: calc(72px + env(safe-area-inset-top)) 28px 40px; }
    .top { flex-grow: 1; display: flex; flex-direction: column; gap: 20px; }
    .logo { width: 64px; height: 64px; border-radius: 18px; background: var(--ion-color-primary); display: flex; align-items: center; justify-content: center; color: #fff; font-size: 34px; }
    h1 { margin: 8px 0 0; font-size: 34px; line-height: 1.15; font-weight: 700; letter-spacing: -0.02em; }
    .lead { margin: 0; font-size: 16px; line-height: 1.5; color: #4a5650; }
    ul { list-style: none; padding: 0; margin: 12px 0 0; display: flex; flex-direction: column; gap: 14px; font-size: 14px; color: #2c3832; }
    li { display: flex; gap: 12px; align-items: center; }
    li ion-icon { color: var(--ion-color-primary); font-size: 20px; }
    .bottom { display: flex; flex-direction: column; gap: 16px; }
    .bottom .banner { margin: 0; }
    .google { --border-radius: 14px; --border-color: #d5dad6; --background: #fff; height: 54px; font-weight: 600; text-transform: none; font-size: 16px; }
    .note { margin: 0; font-size: 12px; line-height: 1.5; color: var(--muted); text-align: center; }
  `,
})
export class LoginPage {
  private auth = inject(AuthService);
  private router = inject(Router);
  private prefs = inject(PrefsService);
  busy = signal(false);
  error = signal<string | null>(null);

  constructor() {
    addIcons({ gridOutline, checkmark, logoGoogle });
  }

  async signIn() {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.auth.signIn();
      const last = await this.prefs.get<string>('lastSheet');
      await this.router.navigateByUrl(last ? `/sheet/${last}` : '/sheets', { replaceUrl: true });
    } catch (e) {
      const msg = errorText(e);
      this.error.set(/cancel/i.test(msg) ? null : `Sign-in failed: ${msg}`);
    } finally {
      this.busy.set(false);
    }
  }
}

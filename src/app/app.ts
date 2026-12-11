import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { App as CapApp } from '@capacitor/app';
import { IonApp, IonRouterOutlet, NavController, Platform, ToastController } from '@ionic/angular';

const EXIT_WINDOW_MS = 2000;

/** Where the back button goes from a non-root page when the router has no history to pop (for example after a deep link). */
export function parentUrl(url: string): string | null {
  const path = url.split(/[?#]/)[0];
  if (path === '/sheets' || path === '/login') return null;
  const m = /^\/sheet\/([^/]+)\/.+/.exec(path);
  return m ? `/sheet/${m[1]}` : '/sheets';
}

@Component({
  selector: 'app-root',
  imports: [IonApp, IonRouterOutlet],
  template: `<ion-app><ion-router-outlet></ion-router-outlet></ion-app>`,
})
export class App {
  private platform = inject(Platform);
  private router = inject(Router);
  private nav = inject(NavController);
  private toasts = inject(ToastController);
  private lastRootBack = 0;

  constructor() {
    // Priority below Ionic's own handlers: overlays (modal, alert, date picker) and the router outlet's "pop one page" run first.
    // This one only runs when nothing above could go back.
    this.platform.backButton.subscribeWithPriority(-1, () => this.onBack());
  }

  private async onBack() {
    const parent = parentUrl(this.router.url);
    if (parent) {
      this.nav.navigateBack(parent);
      return;
    }
    const now = Date.now();
    if (now - this.lastRootBack < EXIT_WINDOW_MS) {
      await CapApp.exitApp();
      return;
    }
    this.lastRootBack = now;
    const t = await this.toasts.create({ message: 'Press back again to exit', duration: EXIT_WINDOW_MS, color: 'dark', position: 'bottom' });
    await t.present();
  }
}

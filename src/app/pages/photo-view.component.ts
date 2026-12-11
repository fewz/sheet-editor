import { Component, effect, inject, input, signal } from '@angular/core';
import { IonIcon, IonSpinner } from '@ionic/angular';
import { Browser } from '@capacitor/browser';
import { addIcons } from 'ionicons';
import { lockClosedOutline, openOutline } from 'ionicons/icons';
import { DriveService } from '../core/drive.service';
import { ApiError } from '../core/google-api.service';
import { driveFileId } from '../core/table-model';

/** Shows a Drive photo with the user's own access, or a clear "no access" message. */
@Component({
  selector: 'app-photo-view',
  imports: [IonIcon, IonSpinner],
  template: `
    @if (state() === 'loading') {
      <div class="box"><ion-spinner name="crescent"></ion-spinner></div>
    } @else if (state() === 'ok') {
      <img class="img" [src]="src()" alt="Photo from Drive" />
      <button class="link" (click)="openInDrive()">Open full photo in Drive <ion-icon name="open-outline" aria-hidden="true"></ion-icon></button>
    } @else if (state() === 'denied') {
      <div class="denied" role="alert">
        <ion-icon name="lock-closed-outline" aria-hidden="true"></ion-icon>
        <strong>You don't have access to this photo</strong>
        <span>The sheet is shared with you, but the photo isn't. Ask the owner to share the Drive folder too.</span>
        <button class="req" (click)="openInDrive()">Request access in Drive</button>
      </div>
    } @else if (state() === 'error') {
      <div class="denied" role="alert">
        <strong>Couldn't load the photo</strong>
        <span>{{ message() }}</span>
        <button class="req" (click)="load()">Try again</button>
      </div>
    } @else {
      <button class="link" (click)="openInDrive()">Open link <ion-icon name="open-outline" aria-hidden="true"></ion-icon></button>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 8px; }
    .box { aspect-ratio: 4 / 3; border-radius: 14px; background: #e3e8e4; display: flex; align-items: center; justify-content: center; }
    .img { width: 100%; max-height: 420px; object-fit: contain; border-radius: 14px; background: #e3e8e4; }
    .link { align-self: flex-start; background: none; border: 0; padding: 6px 0; font: 600 13px inherit; color: var(--ion-color-primary); display: flex; align-items: center; gap: 6px; }
    .denied { border-radius: 14px; background: var(--red-bg); border: 1px solid #f3c4be; padding: 20px; display: flex; flex-direction: column; gap: 10px; align-items: flex-start; color: var(--red-ink); font-size: 13px; line-height: 1.5; }
    .denied ion-icon { font-size: 28px; color: #a3261a; }
    .denied strong { font-size: 15px; }
    .req { margin-top: 4px; height: 40px; padding: 0 14px; border-radius: 10px; background: #fff; border: 1px solid #e3b3ac; color: var(--red-ink); font: 600 13px inherit; }
  `,
})
export class PhotoViewComponent {
  url = input.required<string>();
  private drive = inject(DriveService);
  state = signal<'loading' | 'ok' | 'denied' | 'error' | 'link'>('loading');
  src = signal<string>('');
  message = signal('');

  constructor() {
    addIcons({ lockClosedOutline, openOutline });
    effect(() => {
      this.url();
      this.load();
    });
  }

  async load() {
    const id = driveFileId(this.url());
    if (!id) return this.state.set('link');
    this.state.set('loading');
    try {
      this.src.set(await this.drive.photoUrl(id));
      this.state.set('ok');
    } catch (e) {
      if (e instanceof ApiError && e.noAccess) this.state.set('denied');
      else {
        this.message.set(e instanceof Error ? e.message : '');
        this.state.set('error');
      }
    }
  }

  openInDrive() {
    Browser.open({ url: this.url() });
  }
}

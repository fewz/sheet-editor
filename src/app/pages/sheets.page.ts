import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  ActionSheetController, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInfiniteScroll, IonInfiniteScrollContent,
  IonRefresher, IonRefresherContent, IonSearchbar, IonSegment, IonSegmentButton, IonSkeletonText, IonTitle, IonToolbar,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { gridOutline, personCircleOutline } from 'ionicons/icons';
import { AuthService } from '../core/auth.service';
import { DriveService, SheetFile, SheetFilter } from '../core/drive.service';
import { errorText } from '../core/sheet-store.service';

@Component({
  selector: 'app-sheets',
  imports: [
    IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonIcon, IonContent, IonSearchbar, IonSegment, IonSegmentButton,
    IonRefresher, IonRefresherContent, IonInfiniteScroll, IonInfiniteScrollContent, IonSkeletonText,
  ],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title class="title">My sheets</ion-title>
        <ion-buttons slot="end">
          <ion-button (click)="account()" [attr.aria-label]="'Account: ' + (auth.user()?.email ?? '')">
            @if (auth.user()?.imageUrl; as img) {
              <img class="avatar" [src]="img" alt="" />
            } @else {
              <ion-icon slot="icon-only" name="person-circle-outline"></ion-icon>
            }
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
      <ion-toolbar>
        <ion-searchbar placeholder="Search sheets" [debounce]="350" (ionInput)="search($event.detail.value ?? '')"></ion-searchbar>
      </ion-toolbar>
      <ion-toolbar>
        <ion-segment [value]="filter()" (ionChange)="setFilter($event.detail.value)" [scrollable]="true">
          <ion-segment-button value="all">All</ion-segment-button>
          <ion-segment-button value="mine">Owned by me</ion-segment-button>
          <ion-segment-button value="shared">Shared with me</ion-segment-button>
        </ion-segment>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="load(true).then(() => $any($event.target).complete())">
        <ion-refresher-content></ion-refresher-content>
      </ion-refresher>
      <div class="list">
        @if (error()) {
          <div class="banner error" role="alert">{{ error() }}</div>
        }
        @for (s of sheets(); track s.id) {
          <button class="card item" (click)="open(s)">
            <span class="icon"><ion-icon name="grid-outline" aria-hidden="true"></ion-icon></span>
            <span class="text">
              <span class="name">{{ s.name }}</span>
              <span class="meta">{{ meta(s) }}</span>
            </span>
            <span class="badge" [class.edit]="s.canEdit" [class.view]="!s.canEdit">{{ s.canEdit ? 'Can edit' : 'View only' }}</span>
          </button>
        } @empty {
          @if (loading()) {
            @for (i of [1, 2, 3, 4, 5]; track i) {
              <div class="card item"><ion-skeleton-text [animated]="true" style="height: 44px; width: 100%"></ion-skeleton-text></div>
            }
          } @else if (!error()) {
            <p class="empty-state">No sheets here yet.</p>
          }
        }
      </div>
      <ion-infinite-scroll [disabled]="!next" (ionInfinite)="more().then(() => $any($event.target).complete())">
        <ion-infinite-scroll-content></ion-infinite-scroll-content>
      </ion-infinite-scroll>
    </ion-content>
  `,
  styles: `
    .title { font-size: 24px; font-weight: 700; }
    .avatar { width: 32px; height: 32px; border-radius: 16px; }
    ion-searchbar { --border-radius: 12px; --background: #fff; --box-shadow: none; padding-top: 0; }
    .list { padding: 8px 16px 24px; display: flex; flex-direction: column; gap: 10px; }
    .list .banner { margin: 0; }
    .item { padding: 14px; display: flex; gap: 14px; align-items: center; text-align: left; width: 100%; font: inherit; color: inherit; }
    .icon { width: 44px; height: 44px; flex-shrink: 0; border-radius: 10px; background: var(--green-soft); color: var(--ion-color-primary); display: flex; align-items: center; justify-content: center; font-size: 22px; }
    .text { flex-grow: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
    .name { font-size: 15px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .meta { font-size: 13px; color: var(--muted); }
  `,
})
export class SheetsPage {
  auth = inject(AuthService);
  private drive = inject(DriveService);
  private router = inject(Router);
  private actions = inject(ActionSheetController);

  filter = signal<SheetFilter>('all');
  sheets = signal<SheetFile[]>([]);
  loading = signal(false);
  error = signal<string | null>(null);
  next: string | undefined;
  private query = '';

  constructor() {
    addIcons({ gridOutline, personCircleOutline });
  }

  ionViewWillEnter() {
    if (!this.sheets().length) this.load();
  }

  setFilter(v: unknown) {
    this.filter.set((v as SheetFilter) ?? 'all');
    this.load();
  }

  search(q: string) {
    this.query = q;
    this.load();
  }

  async load(_refresh = false) {
    this.loading.set(true);
    this.error.set(null);
    try {
      const res = await this.drive.listSheets(this.filter(), this.query);
      this.sheets.set(res.files);
      this.next = res.next;
    } catch (e) {
      this.sheets.set([]);
      this.error.set(errorText(e));
    } finally {
      this.loading.set(false);
    }
  }

  async more() {
    if (!this.next) return;
    try {
      const res = await this.drive.listSheets(this.filter(), this.query, this.next);
      this.sheets.update((s) => [...s, ...res.files]);
      this.next = res.next;
    } catch (e) {
      this.error.set(errorText(e));
    }
  }

  meta(s: SheetFile): string {
    const when = relative(s.modifiedTime);
    return s.ownedByMe ? `You · ${when}` : `Shared by ${s.sharedBy ?? s.ownerName ?? 'someone'} · ${when}`;
  }

  open(s: SheetFile) {
    this.router.navigate(['/sheet', s.id]);
  }

  async account() {
    const sheet = await this.actions.create({
      header: this.auth.user()?.email ?? 'Account',
      buttons: [
        { text: 'Sign out', role: 'destructive', handler: () => this.signOut() },
        { text: 'Cancel', role: 'cancel' },
      ],
    });
    await sheet.present();
  }

  private async signOut() {
    await this.auth.signOut();
    await this.router.navigateByUrl('/login', { replaceUrl: true });
  }
}

function relative(iso: string): string {
  const d = new Date(iso);
  const days = Math.floor((Date.now() - d.getTime()) / 86_400_000);
  if (days <= 0) return 'edited today';
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days} days ago`;
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
}

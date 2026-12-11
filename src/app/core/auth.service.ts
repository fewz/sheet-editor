import { Injectable, signal } from '@angular/core';
import { Preferences } from '@capacitor/preferences';
import { SocialLogin } from '@capgo/capacitor-social-login';
import { GOOGLE_SCOPES, GOOGLE_WEB_CLIENT_ID } from './config';

export interface GoogleUser {
  email: string | null;
  name: string | null;
  imageUrl: string | null;
}

interface Session {
  user: GoogleUser;
  token: string;
  /** epoch ms */
  expiresAt: number;
}

const KEY = 'session';

/**
 * Google sign-in through Android Credential Manager (capgo social-login plugin).
 * Access tokens live ~1 hour; when one expires we ask the plugin again with
 * filterByAuthorizedAccounts so the user is not shown the full sign-in again.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly user = signal<GoogleUser | null>(null);
  private session: Session | null = null;
  private initialized: Promise<void> | null = null;
  private renewing: Promise<string> | null = null;

  init(): Promise<void> {
    this.initialized ??= (async () => {
      await SocialLogin.initialize({ google: { webClientId: GOOGLE_WEB_CLIENT_ID, mode: 'online' } });
      const { value } = await Preferences.get({ key: KEY });
      if (value) {
        this.session = JSON.parse(value) as Session;
        this.user.set(this.session.user);
      }
    })();
    return this.initialized;
  }

  get signedIn(): boolean {
    return !!this.session;
  }

  async signIn(): Promise<GoogleUser> {
    await this.init();
    return (await this.login(false)).user;
  }

  /** Returns a valid access token, renewing it when it is about to expire. */
  async token(forceRenew = false): Promise<string> {
    await this.init();
    if (!this.session) throw new Error('NOT_SIGNED_IN');
    if (!forceRenew && this.session.expiresAt - Date.now() > 60_000) return this.session.token;
    this.renewing ??= this.login(true)
      .then((s) => s.token)
      .finally(() => (this.renewing = null));
    return this.renewing;
  }

  async signOut(): Promise<void> {
    try {
      await SocialLogin.logout({ provider: 'google' });
    } catch {
      /* already signed out */
    }
    this.session = null;
    this.user.set(null);
    await Preferences.clear();
  }

  private async login(silent: boolean): Promise<Session> {
    const res = await SocialLogin.login({
      provider: 'google',
      options: { scopes: GOOGLE_SCOPES, filterByAuthorizedAccounts: silent, forcePrompt: false },
    });
    const r = res.result as {
      accessToken: { token: string; expires?: string } | null;
      profile: { email: string | null; name: string | null; imageUrl: string | null };
    };
    if (!r.accessToken?.token) throw new Error('NO_ACCESS_TOKEN');
    const expires = r.accessToken.expires ? Date.parse(r.accessToken.expires) : NaN;
    const session: Session = {
      user: { email: r.profile?.email ?? null, name: r.profile?.name ?? null, imageUrl: r.profile?.imageUrl ?? null },
      token: r.accessToken.token,
      expiresAt: Number.isFinite(expires) ? expires : Date.now() + 55 * 60_000,
    };
    if (silent && this.session) session.user = this.session.user;
    this.session = session;
    this.user.set(session.user);
    await Preferences.set({ key: KEY, value: JSON.stringify(session) });
    return session;
  }
}

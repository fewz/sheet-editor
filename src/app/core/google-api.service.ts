import { Injectable, inject } from '@angular/core';
import { AuthService } from './auth.service';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
  get noAccess(): boolean {
    return this.status === 403 || this.status === 404;
  }
}

/** fetch() with the user's Google token. Retries once with a fresh token on 401. */
@Injectable({ providedIn: 'root' })
export class GoogleApi {
  private auth = inject(AuthService);

  async request(url: string, init: RequestInit = {}, retry = true): Promise<Response> {
    const token = await this.auth.token(!retry);
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${token}`);
    let res: Response;
    try {
      res = await fetch(url, { ...init, headers });
    } catch {
      throw new ApiError(0, 'No internet connection');
    }
    if (res.status === 401 && retry) return this.request(url, init, false);
    if (!res.ok) {
      let msg = res.statusText;
      try {
        const body = await res.json();
        msg = body?.error?.message ?? msg;
      } catch {
        /* not json */
      }
      throw new ApiError(res.status, msg);
    }
    return res;
  }

  async json<T>(url: string, init: RequestInit = {}): Promise<T> {
    const res = await this.request(url, init);
    return (await res.json()) as T;
  }

  post<T>(url: string, body: unknown): Promise<T> {
    return this.json<T>(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  }
}

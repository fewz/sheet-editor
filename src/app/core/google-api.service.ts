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

  /** Like json(), for a file upload. Uses XMLHttpRequest because fetch() cannot report upload progress (0..1). */
  async upload<T>(url: string, body: FormData, onProgress: (fraction: number) => void, retry = true): Promise<T> {
    const token = await this.auth.token(!retry);
    onProgress(0);
    const xhr = await new Promise<XMLHttpRequest>((ok, fail) => {
      const x = new XMLHttpRequest();
      x.open('POST', url);
      x.setRequestHeader('Authorization', `Bearer ${token}`);
      x.upload.onprogress = (e) => {
        if (e.lengthComputable) onProgress(e.loaded / e.total);
      };
      x.onload = () => ok(x);
      x.onerror = () => fail(new ApiError(0, 'No internet connection'));
      x.send(body);
    });
    if (xhr.status === 401 && retry) return this.upload<T>(url, body, onProgress, false);
    if (xhr.status < 200 || xhr.status >= 300) {
      let msg = xhr.statusText || `Upload failed (${xhr.status})`;
      try {
        msg = JSON.parse(xhr.responseText)?.error?.message ?? msg;
      } catch {
        /* not json */
      }
      throw new ApiError(xhr.status, msg);
    }
    return JSON.parse(xhr.responseText) as T;
  }

  post<T>(url: string, body: unknown): Promise<T> {
    return this.json<T>(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  }
}

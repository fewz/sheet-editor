import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service';
import { GoogleApi } from './google-api.service';

/** Minimal XMLHttpRequest: each send() answers with the next queued response. */
class FakeXhr {
  static queue: { status: number; body: string }[] = [];
  static tokens: string[] = [];
  upload: { onprogress?: (e: unknown) => void } = {};
  onload?: () => void;
  onerror?: () => void;
  status = 0;
  statusText = '';
  responseText = '';
  open() {}
  setRequestHeader(_: string, v: string) {
    FakeXhr.tokens.push(v);
  }
  send() {
    const r = FakeXhr.queue.shift();
    if (!r) return this.onerror?.();
    this.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 4 });
    this.status = r.status;
    this.responseText = r.body;
    this.onload?.();
  }
}

describe('GoogleApi.upload', () => {
  const api = () => {
    FakeXhr.tokens = [];
    vi.stubGlobal('XMLHttpRequest', FakeXhr);
    TestBed.configureTestingModule({
      providers: [{ provide: AuthService, useValue: { token: async (renew: boolean) => (renew ? 'new' : 'old') } }],
    });
    return TestBed.inject(GoogleApi);
  };
  afterEach(() => vi.unstubAllGlobals());

  it('reports progress and returns the JSON', async () => {
    FakeXhr.queue = [{ status: 200, body: '{"id":"a"}' }];
    const seen: number[] = [];
    expect(await api().upload('u', new FormData(), (f) => seen.push(f))).toEqual({ id: 'a' });
    expect(seen).toEqual([0, 0.25]);
  });
  it('retries once with a fresh token on 401', async () => {
    FakeXhr.queue = [{ status: 401, body: '' }, { status: 200, body: '{"id":"b"}' }];
    expect(await api().upload('u', new FormData(), () => {})).toEqual({ id: 'b' });
    expect(FakeXhr.tokens).toEqual(['Bearer old', 'Bearer new']);
  });
  it('passes on the Google error message', async () => {
    FakeXhr.queue = [{ status: 404, body: '{"error":{"message":"File not found"}}' }];
    await expect(api().upload('u', new FormData(), () => {})).rejects.toMatchObject({ status: 404, message: 'File not found' });
  });
  it('reports a lost connection', async () => {
    FakeXhr.queue = [];
    await expect(api().upload('u', new FormData(), () => {})).rejects.toMatchObject({ status: 0 });
  });
});

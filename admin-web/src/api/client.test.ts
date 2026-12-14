import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  apiRequest,
  clearAccessToken,
  createIdempotencyKey,
  getAccessToken,
  setAccessToken,
  setAuthCallbacks,
} from './client';
import { ApiError, mapErrorCodeToMessage } from './errors';

describe('api client', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    clearAccessToken();
    setAuthCallbacks({});
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends X-Client: web, credentials: include, and Authorization header', async () => {
    setAccessToken('tok_initial');
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ data: { status: 'ok' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const res = await apiRequest<{ data: { status: string } }>('/health');
    expect(res.data.status).toBe('ok');

    const [, init] = fetchMock.mock.calls[0];
    const headers = init?.headers as Headers;
    expect(init?.credentials).toBe('include');
    expect(headers.get('X-Client')).toBe('web');
    expect(headers.get('Authorization')).toBe('Bearer tok_initial');
  });

  it('shares a single in-flight refresh across concurrent 401 responses', async () => {
    setAccessToken('expired_tok');

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const headers = init?.headers as Headers;
      if (url.endsWith('/auth/refresh')) {
        return new Response(
          JSON.stringify({ data: { accessToken: 'fresh_tok' } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (headers.get('Authorization') === 'Bearer fresh_tok') {
        return new Response(JSON.stringify({ data: { ok: true } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      return new Response(
        JSON.stringify({
          error: { code: 'UNAUTHENTICATED', message: 'Expired', details: [] },
        }),
        { status: 401, headers: { 'Content-Type': 'application/json' } },
      );
    });

    const [r1, r2] = await Promise.all([
      apiRequest<{ data: { ok: boolean } }>('/auth/me'),
      apiRequest<{ data: { ok: boolean } }>('/dashboard/summary'),
    ]);

    expect(r1.data.ok).toBe(true);
    expect(r2.data.ok).toBe(true);
    expect(getAccessToken()).toBe('fresh_tok');

    const refreshCalls = fetchMock.mock.calls.filter(([url]) =>
      String(url).endsWith('/auth/refresh'),
    );
    expect(refreshCalls).toHaveLength(1);
  });

  it('calls onUnauthorized when refresh fails', async () => {
    const onUnauthorized = vi.fn();
    setAuthCallbacks({ onUnauthorized });
    setAccessToken('expired_tok');

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/auth/refresh')) {
        return new Response(
          JSON.stringify({
            error: { code: 'UNAUTHENTICATED', message: 'Invalid refresh', details: [] },
          }),
          { status: 401 },
        );
      }
      return new Response(
        JSON.stringify({
          error: { code: 'UNAUTHENTICATED', message: 'Expired', details: [] },
        }),
        { status: 401 },
      );
    });

    await expect(apiRequest('/auth/me')).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    expect(getAccessToken()).toBeNull();
  });

  it('triggers onPasswordChangeRequired on PASSWORD_CHANGE_REQUIRED error', async () => {
    const onPasswordChangeRequired = vi.fn();
    setAuthCallbacks({ onPasswordChangeRequired });

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: {
            code: 'PASSWORD_CHANGE_REQUIRED',
            message: 'Must change password',
            details: [],
          },
        }),
        { status: 403, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    await expect(apiRequest('/auth/me')).rejects.toMatchObject({
      code: 'PASSWORD_CHANGE_REQUIRED',
    });
    expect(onPasswordChangeRequired).toHaveBeenCalledTimes(1);
  });

  it('attaches Idempotency-Key when provided and maps error codes', async () => {
    const key = createIdempotencyKey();
    fetchMock.mockResolvedValueOnce(
      new Response(null, { status: 204 }),
    );

    await apiRequest('/auth/logout', { method: 'POST', idempotencyKey: key });
    const [, init] = fetchMock.mock.calls[0];
    expect((init?.headers as Headers).get('Idempotency-Key')).toBe(key);
    expect(mapErrorCodeToMessage('ACCOUNT_LOCKED')).toContain('locked');
  });
});

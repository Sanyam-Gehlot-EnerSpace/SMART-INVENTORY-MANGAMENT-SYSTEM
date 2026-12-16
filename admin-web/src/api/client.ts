import { ApiError, type ApiErrorResponse } from './errors';
import type { operations } from './schema';

const rawApiUrl = (import.meta.env.VITE_API_URL as string | undefined)?.trim();
export const API_BASE_URL = (rawApiUrl && rawApiUrl.length > 0 ? rawApiUrl : '/api/v1').replace(/\/+$/, '');

let accessToken: string | null = null;
let inFlightRefresh: Promise<string | null> | null = null;

type AuthCallbacks = {
  onUnauthorized?: () => void;
  onPasswordChangeRequired?: () => void;
};

let authCallbacks: AuthCallbacks = {};

export function setAuthCallbacks(callbacks: AuthCallbacks) {
  authCallbacks = callbacks;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export function clearAccessToken() {
  accessToken = null;
}

export function createIdempotencyKey(): string {
  return crypto.randomUUID();
}

type RefreshResponse =
  operations['refreshToken']['responses']['200']['content']['application/json'];

async function executeRefresh(): Promise<string | null> {
  try {
    const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers: {
        'X-Client': 'web',
      },
      credentials: 'include',
    });

    if (!response.ok) {
      clearAccessToken();
      return null;
    }

    const body = (await response.json()) as RefreshResponse;
    const nextToken = body.data?.accessToken ?? null;
    setAccessToken(nextToken);
    return nextToken;
  } catch {
    clearAccessToken();
    return null;
  }
}

export function refreshAccessToken(): Promise<string | null> {
  if (!inFlightRefresh) {
    inFlightRefresh = executeRefresh().finally(() => {
      inFlightRefresh = null;
    });
  }
  return inFlightRefresh;
}

export interface ApiFetchOptions extends RequestInit {
  idempotencyKey?: string;
  skipAuthRefresh?: boolean;
}

export async function apiFetch(path: string, init: ApiFetchOptions = {}): Promise<Response> {
  const { idempotencyKey, skipAuthRefresh = false, headers: rawHeaders, ...rest } = init;

  const buildHeaders = (token: string | null) => {
    const headers = new Headers(rawHeaders);
    headers.set('X-Client', 'web');
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    if (idempotencyKey) {
      headers.set('Idempotency-Key', idempotencyKey);
    }
    if (rest.body && typeof rest.body === 'string' && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    return headers;
  };

  let response = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    headers: buildHeaders(accessToken),
    credentials: 'include',
  });

  const isAuthEndpoint = path === '/auth/login' || path === '/auth/refresh';
  if (response.status === 401 && !skipAuthRefresh && !isAuthEndpoint) {
    const nextToken = await refreshAccessToken();
    if (nextToken) {
      response = await fetch(`${API_BASE_URL}${path}`, {
        ...rest,
        headers: buildHeaders(nextToken),
        credentials: 'include',
      });
    } else {
      authCallbacks.onUnauthorized?.();
    }
  }

  return response;
}

async function parseErrorResponse(response: Response): Promise<ApiError> {
  let payload: Partial<ApiErrorResponse> | undefined;
  try {
    payload = (await response.json()) as Partial<ApiErrorResponse>;
  } catch {
    payload = undefined;
  }

  const code = payload?.error?.code;
  const message = payload?.error?.message;
  const details = payload?.error?.details;

  if (code === 'PASSWORD_CHANGE_REQUIRED') {
    authCallbacks.onPasswordChangeRequired?.();
  }

  return new ApiError({
    status: response.status,
    code,
    message,
    details,
  });
}

export async function apiRequest<T>(path: string, init: ApiFetchOptions = {}): Promise<T> {
  const response = await apiFetch(path, init);

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

import { apiRequest, clearAccessToken, setAccessToken } from '../../api/client';
import type { components, operations } from '../../api/schema';

export type User = components['schemas']['User'];
export type ThemePreference = components['schemas']['ThemePreference'];

export type LoginInput =
  NonNullable<operations['login']['requestBody']>['content']['application/json'];
export type LoginResponse =
  operations['login']['responses']['200']['content']['application/json'];
export type MeResponse =
  operations['getMe']['responses']['200']['content']['application/json'];
export type ChangePasswordInput =
  NonNullable<operations['changePassword']['requestBody']>['content']['application/json'];
export type UpdatePreferencesInput =
  NonNullable<operations['updateMyPreferences']['requestBody']>['content']['application/json'];

export async function loginApi(input: LoginInput): Promise<User> {
  const response = await apiRequest<LoginResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(input),
    skipAuthRefresh: true,
  });
  setAccessToken(response.data.accessToken);
  return response.data.user;
}

export async function getMeApi(): Promise<User> {
  const response = await apiRequest<MeResponse>('/auth/me');
  return response.data;
}

export async function updatePreferencesApi(
  input: UpdatePreferencesInput,
): Promise<User> {
  const response = await apiRequest<MeResponse>('/auth/me/preferences', {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
  return response.data;
}

export async function changePasswordApi(input: ChangePasswordInput): Promise<void> {
  await apiRequest<void>('/auth/change-password', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function logoutApi(): Promise<void> {
  try {
    await apiRequest<void>('/auth/logout', {
      method: 'POST',
      skipAuthRefresh: true,
    });
  } finally {
    clearAccessToken();
  }
}

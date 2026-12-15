import { apiRequest, clearAccessToken, setAccessToken } from '../../api/client';
import type { components, operations } from '../../api/schema';

export type User = components['schemas']['User'];
export type ThemePreference = components['schemas']['ThemePreference'];

export type LoginInput =
  NonNullable<operations['login']['requestBody']>['content']['application/json'];
export type LoginResponse =
  operations['login']['responses']['200']['content']['application/json'];
export type VerifyTwoFactorInput =
  NonNullable<operations['verifyTwoFactorLogin']['requestBody']>['content']['application/json'];
export type VerifyTwoFactorResponse =
  operations['verifyTwoFactorLogin']['responses']['200']['content']['application/json'];
export type SetupTwoFactorResponse =
  operations['setupTwoFactor']['responses']['200']['content']['application/json'];
export type EnableTwoFactorResponse =
  operations['enableTwoFactor']['responses']['200']['content']['application/json'];
export type DisableTwoFactorInput =
  NonNullable<operations['disableTwoFactor']['requestBody']>['content']['application/json'];
export type MeResponse =
  operations['getMe']['responses']['200']['content']['application/json'];
export type ChangePasswordInput =
  NonNullable<operations['changePassword']['requestBody']>['content']['application/json'];
export type UpdatePreferencesInput =
  NonNullable<operations['updateMyPreferences']['requestBody']>['content']['application/json'];

export type LoginOutcome =
  | { requiresTwoFactor: true; challengeToken: string }
  | { requiresTwoFactor: false; user: User };

export async function loginApi(input: LoginInput): Promise<LoginOutcome> {
  const response = await apiRequest<LoginResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(input),
    skipAuthRefresh: true,
  });
  if (response.data.requiresTwoFactor && response.data.challengeToken) {
    return {
      requiresTwoFactor: true,
      challengeToken: response.data.challengeToken,
    };
  }
  if (!response.data.accessToken || !response.data.user) {
    throw new Error('Unexpected login response');
  }
  setAccessToken(response.data.accessToken);
  return { requiresTwoFactor: false, user: response.data.user };
}

export async function verifyTwoFactorLoginApi(
  input: VerifyTwoFactorInput,
): Promise<User> {
  const response = await apiRequest<VerifyTwoFactorResponse>('/auth/login/2fa', {
    method: 'POST',
    body: JSON.stringify(input),
    skipAuthRefresh: true,
  });
  setAccessToken(response.data.accessToken);
  return response.data.user;
}

export async function setupTwoFactorApi(): Promise<SetupTwoFactorResponse['data']> {
  const response = await apiRequest<SetupTwoFactorResponse>('/auth/2fa/setup', {
    method: 'POST',
  });
  return response.data;
}

export async function enableTwoFactorApi(
  code: string,
): Promise<EnableTwoFactorResponse['data']> {
  const response = await apiRequest<EnableTwoFactorResponse>('/auth/2fa/enable', {
    method: 'POST',
    body: JSON.stringify({ code }),
  });
  return response.data;
}

export async function disableTwoFactorApi(
  input: DisableTwoFactorInput,
): Promise<void> {
  await apiRequest<void>('/auth/2fa/disable', {
    method: 'POST',
    body: JSON.stringify(input),
  });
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

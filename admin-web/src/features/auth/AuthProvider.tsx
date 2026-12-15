import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  clearAccessToken,
  refreshAccessToken,
  setAuthCallbacks,
} from '../../api/client';
import { useTheme } from '../../app/theme';
import {
  changePasswordApi,
  getMeApi,
  loginApi,
  logoutApi,
  verifyTwoFactorLoginApi,
  updatePreferencesApi,
  type ChangePasswordInput,
  type LoginInput,
  type LoginOutcome,
  type ThemePreference,
  type User,
  type VerifyTwoFactorInput,
} from './auth-api';
import { AuthContext, type AuthStatus } from './auth-context';

export interface AuthProviderProps {
  children: ReactNode;
  skipInitialRefresh?: boolean;
}

export function AuthProvider({ children, skipInitialRefresh = false }: AuthProviderProps) {
  const queryClient = useQueryClient();
  const { setPalette } = useTheme();
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<AuthStatus>(
    skipInitialRefresh ? 'unauthenticated' : 'loading',
  );
  const [forcedPasswordChange, setForcedPasswordChange] = useState(false);

  const handleUnauthorized = useCallback(() => {
    clearAccessToken();
    queryClient.clear();
    setUser(null);
    setForcedPasswordChange(false);
    setStatus('unauthenticated');
  }, [queryClient]);

  const handlePasswordChangeRequired = useCallback(() => {
    setForcedPasswordChange(true);
  }, []);

  useEffect(() => {
    setAuthCallbacks({
      onUnauthorized: handleUnauthorized,
      onPasswordChangeRequired: handlePasswordChangeRequired,
    });
    return () => setAuthCallbacks({});
  }, [handleUnauthorized, handlePasswordChangeRequired]);

  useEffect(() => {
    if (skipInitialRefresh) {
      return;
    }

    let cancelled = false;

    async function restoreSession() {
      const token = await refreshAccessToken();
      if (!token) {
        if (!cancelled) {
          setUser(null);
          setStatus('unauthenticated');
        }
        return;
      }

      try {
        const me = await getMeApi();
        if (!cancelled) {
          setUser(me);
          setPalette(me.theme ?? 'CLASSIC');
          setForcedPasswordChange(me.mustChangePassword);
          setStatus('authenticated');
        }
      } catch {
        if (!cancelled) {
          clearAccessToken();
          setUser(null);
          setStatus('unauthenticated');
        }
      }
    }

    void restoreSession();

    return () => {
      cancelled = true;
    };
  }, [skipInitialRefresh, setPalette]);

  const login = useCallback(async (input: LoginInput): Promise<LoginOutcome> => {
    const outcome = await loginApi(input);
    if (!outcome.requiresTwoFactor) {
      setUser(outcome.user);
      setPalette(outcome.user.theme ?? 'CLASSIC');
      setForcedPasswordChange(outcome.user.mustChangePassword);
      setStatus('authenticated');
    }
    return outcome;
  }, [setPalette]);

  const verifyTwoFactor = useCallback(
    async (input: VerifyTwoFactorInput): Promise<User> => {
      const loggedInUser = await verifyTwoFactorLoginApi(input);
      setUser(loggedInUser);
      setPalette(loggedInUser.theme ?? 'CLASSIC');
      setForcedPasswordChange(loggedInUser.mustChangePassword);
      setStatus('authenticated');
      return loggedInUser;
    },
    [setPalette],
  );

  const refreshUser = useCallback(async (): Promise<void> => {
    const me = await getMeApi();
    setUser(me);
    setPalette(me.theme ?? 'CLASSIC');
    setForcedPasswordChange(me.mustChangePassword);
  }, [setPalette]);

  const changePassword = useCallback(async (input: ChangePasswordInput): Promise<void> => {
    await changePasswordApi(input);
    setForcedPasswordChange(false);
    setUser((prev) => (prev ? { ...prev, mustChangePassword: false } : prev));
  }, []);

  const updatePreferences = useCallback(async (theme: ThemePreference): Promise<User> => {
    const updatedUser = await updatePreferencesApi({ theme });
    setUser(updatedUser);
    setPalette(updatedUser.theme ?? theme);
    return updatedUser;
  }, [setPalette]);

  const logout = useCallback(async (): Promise<void> => {
    try {
      await logoutApi();
    } finally {
      clearAccessToken();
      queryClient.clear();
      setUser(null);
      setForcedPasswordChange(false);
      setStatus('unauthenticated');
    }
  }, [queryClient]);

  const mustChangePassword = Boolean(user?.mustChangePassword || forcedPasswordChange);

  return (
    <AuthContext.Provider
      value={{
        user,
        status,
        mustChangePassword,
        login,
        verifyTwoFactor,
        refreshUser,
        changePassword,
        updatePreferences,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  clearAccessToken,
  refreshAccessToken,
  setAuthCallbacks,
} from '../../api/client';
import {
  changePasswordApi,
  getMeApi,
  loginApi,
  logoutApi,
  verifyTwoFactorLoginApi,
  type ChangePasswordInput,
  type LoginInput,
  type LoginOutcome,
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
  }, [skipInitialRefresh]);

  const login = useCallback(async (input: LoginInput): Promise<LoginOutcome> => {
    const outcome = await loginApi(input);
    if (!outcome.requiresTwoFactor) {
      setUser(outcome.user);
      setForcedPasswordChange(outcome.user.mustChangePassword);
      setStatus('authenticated');
    }
    return outcome;
  }, []);

  const verifyTwoFactor = useCallback(
    async (input: VerifyTwoFactorInput): Promise<User> => {
      const loggedInUser = await verifyTwoFactorLoginApi(input);
      setUser(loggedInUser);
      setForcedPasswordChange(loggedInUser.mustChangePassword);
      setStatus('authenticated');
      return loggedInUser;
    },
    [],
  );

  const refreshUser = useCallback(async (): Promise<void> => {
    const me = await getMeApi();
    setUser(me);
    setForcedPasswordChange(me.mustChangePassword);
  }, []);

  const changePassword = useCallback(async (input: ChangePasswordInput): Promise<void> => {
    await changePasswordApi(input);
    setForcedPasswordChange(false);
    setUser((prev) => (prev ? { ...prev, mustChangePassword: false } : prev));
  }, []);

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
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

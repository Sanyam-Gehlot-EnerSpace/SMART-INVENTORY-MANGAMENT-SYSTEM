import { createContext } from 'react';
import type { ChangePasswordInput, LoginInput, ThemePreference, User } from './auth-api';

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

export interface AuthContextValue {
  user: User | null;
  status: AuthStatus;
  mustChangePassword: boolean;
  login: (input: LoginInput) => Promise<User>;
  changePassword: (input: ChangePasswordInput) => Promise<void>;
  updatePreferences: (theme: ThemePreference) => Promise<User>;
  logout: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

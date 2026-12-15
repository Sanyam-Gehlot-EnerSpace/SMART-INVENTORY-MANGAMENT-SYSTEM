import { createContext } from 'react';
import type {
  ChangePasswordInput,
  LoginInput,
  LoginOutcome,
  User,
  VerifyTwoFactorInput,
} from './auth-api';

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

export interface AuthContextValue {
  user: User | null;
  status: AuthStatus;
  mustChangePassword: boolean;
  login: (input: LoginInput) => Promise<LoginOutcome>;
  verifyTwoFactor?: (input: VerifyTwoFactorInput) => Promise<User>;
  refreshUser?: () => Promise<void>;
  changePassword: (input: ChangePasswordInput) => Promise<void>;
  logout: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

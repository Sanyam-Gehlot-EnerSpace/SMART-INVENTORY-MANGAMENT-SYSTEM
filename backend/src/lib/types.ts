import type { Role, ThemePreference, UserStatus } from '@prisma/client';

export interface UserPermissions {
  viewCost: boolean;
  editItems: boolean;
  createTransfers: boolean;
  exportData: boolean;
  printLabels: boolean;
  approveSmallAdjustments: boolean;
  approvalLimitQty: number;
}

export type BooleanPermissionKey = Exclude<keyof UserPermissions, 'approvalLimitQty'>;

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: Role;
  status: UserStatus;
  mustChangePassword: boolean;
  twoFactorEnabled?: boolean;
  theme: ThemePreference;
  permissions: UserPermissions;
  locationIds: string[];
  sessionVersion: number;
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthUser;
    authErrorCode?: string;
    locationPurpose?: string;
    idempotency?: {
      key: string;
      requestHash: string;
    };
  }
}

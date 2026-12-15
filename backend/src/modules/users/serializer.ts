import type { Role, ThemePreference, UserStatus } from '@prisma/client';
import type { AuthUser, UserPermissions } from '../../lib/types.js';

export interface SerializedUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: Role;
  status: UserStatus;
  mustChangePassword: boolean;
  twoFactorEnabled: boolean;
  theme: ThemePreference;
  permissions: UserPermissions;
  locationIds: string[];
}

export function normalizePermissions(raw: unknown): UserPermissions {
  const obj = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  return {
    viewCost: Boolean(obj.viewCost),
    editItems: Boolean(obj.editItems),
    createTransfers: Boolean(obj.createTransfers),
    exportData: Boolean(obj.exportData),
    printLabels: Boolean(obj.printLabels),
    approveSmallAdjustments: Boolean(obj.approveSmallAdjustments),
    approvalLimitQty:
      typeof obj.approvalLimitQty === 'number' && Number.isFinite(obj.approvalLimitQty)
        ? obj.approvalLimitQty
        : 0,
  };
}

export interface UserRecordWithLocations {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: Role;
  status: UserStatus;
  mustChangePassword: boolean;
  twoFactorEnabled?: boolean;
  theme: ThemePreference;
  permissions: unknown;
  userLocations: Array<{ locationId: string }>;
}

export function serializeUser(user: UserRecordWithLocations | AuthUser): SerializedUser {
  const locationIds =
    'locationIds' in user
      ? user.locationIds
      : user.userLocations.map((ul) => ul.locationId);

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    ...(user.phone ? { phone: user.phone } : {}),
    role: user.role,
    status: user.status,
    mustChangePassword: user.mustChangePassword,
    twoFactorEnabled: Boolean(user.twoFactorEnabled),
    theme: user.theme,
    permissions: normalizePermissions(user.permissions),
    locationIds,
  };
}

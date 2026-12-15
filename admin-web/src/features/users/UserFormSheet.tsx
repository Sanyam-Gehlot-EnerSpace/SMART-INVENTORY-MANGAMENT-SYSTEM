import { useState } from 'react';
import { KeyRound, LogOut } from 'lucide-react';
import { extractFieldErrors, isApiError } from '../../api/errors';
import {
  Button,
  DialogHeader,
  FormField,
  Input,
  Select,
} from '../../components/ui';
import type { Location } from '../warehouses';
import {
  useCreateUser,
  useForceLogoutUser,
  useResetUserPassword,
  useUpdateUser,
  type Permissions,
  type Role,
  type User,
  type UserStatus,
} from './users-api';

const DEFAULT_PERMISSIONS: Permissions = {
  viewCost: false,
  editItems: false,
  createTransfers: true,
  exportData: false,
  printLabels: true,
  approveSmallAdjustments: false,
  approvalLimitQty: 5,
};

const PERMISSION_FLAGS: Array<{ key: Exclude<keyof Permissions, 'approvalLimitQty'>; label: string }> = [
  { key: 'viewCost', label: 'View cost prices' },
  { key: 'editItems', label: 'Create & edit items' },
  { key: 'createTransfers', label: 'Create stock transfers' },
  { key: 'exportData', label: 'Export CSV reports' },
  { key: 'printLabels', label: 'Print barcode labels' },
  { key: 'approveSmallAdjustments', label: 'Approve small adjustments' },
];

const USER_STATUSES: UserStatus[] = ['ACTIVE', 'INACTIVE', 'BLOCKED', 'LOCKED'];

export function UserFormSheet({
  user,
  locations,
  onClose,
  onTempPassword,
}: {
  user: User | null;
  locations: Location[];
  onClose: () => void;
  onTempPassword: (info: { email: string; tempPassword: string }) => void;
}) {
  const createUser = useCreateUser();
  const updateUser = useUpdateUser();
  const resetPassword = useResetUserPassword();
  const forceLogout = useForceLogoutUser();

  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [role, setRole] = useState<Role>(user?.role ?? 'STAFF');
  const [status, setStatus] = useState<UserStatus>(user?.status ?? 'ACTIVE');
  const [permissions, setPermissions] = useState<Permissions>(
    user?.permissions ?? DEFAULT_PERMISSIONS,
  );
  const [locationIds, setLocationIds] = useState<string[]>(user?.locationIds ?? []);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const toggleLocation = (id: string) => {
    setLocationIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFieldErrors({});
    const nextErrors: Record<string, string> = {};
    if (!name.trim()) nextErrors.name = 'Full name is required.';
    if (!email.trim()) nextErrors.email = 'Email is required.';
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setFormError('Name and email are required.');
      return;
    }

    try {
      if (user) {
        await updateUser.mutateAsync({
          id: user.id,
          input: {
            name: name.trim(),
            email: email.trim(),
            phone: phone.trim() || undefined,
            role,
            status,
            permissions,
            locationIds,
          },
        });
        onClose();
      } else {
        const res = await createUser.mutateAsync({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim() || undefined,
          role,
          permissions,
          locationIds,
        });
        onTempPassword({ email: res.data.email, tempPassword: res.data.tempPassword });
        onClose();
      }
    } catch (err) {
      if (isApiError(err)) {
        setFieldErrors(extractFieldErrors(err));
        setFormError(err.message);
      } else {
        setFormError('Unable to save user.');
      }
    }
  };

  const handleResetPassword = async () => {
    if (!user) return;
    setFormError(null);
    try {
      const res = await resetPassword.mutateAsync(user.id);
      onTempPassword({ email: user.email, tempPassword: res.data.tempPassword });
    } catch (err) {
      setFormError(isApiError(err) ? err.message : 'Unable to reset password.');
    }
  };

  const handleForceLogout = async () => {
    if (!user) return;
    setFormError(null);
    setActionNotice(null);
    try {
      await forceLogout.mutateAsync(user.id);
      setActionNotice('All active sessions for this user have been revoked.');
    } catch (err) {
      setFormError(isApiError(err) ? err.message : 'Unable to force logout.');
    }
  };

  return (
    <div className="space-y-5">
      <DialogHeader
        title={user ? `Edit ${user.name}` : 'Add User'}
        description={
          user
            ? 'Update role, status, permissions, and assigned locations.'
            : 'Create an account; a temporary password will be generated.'
        }
      />

      {formError && (
        <div
          role="alert"
          className="rounded-[var(--radius-inner)] bg-[var(--critical-bg)] px-4 py-2.5 text-xs text-[var(--critical)]"
        >
          {formError}
        </div>
      )}

      {actionNotice && (
        <div className="rounded-[var(--radius-inner)] bg-[var(--healthy-bg)] px-4 py-2.5 text-xs text-[var(--healthy)]">
          {actionNotice}
        </div>
      )}

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <FormField
          label="Full name"
          error={fieldErrors.name}
          hint="2-50 letters (A-Z) and single spaces only"
          required
        >
          {({ id, describedBy, hasError }) => (
            <Input
              id={id}
              value={name}
              maxLength={50}
              onChange={(e) => setName(e.target.value)}
              placeholder="Sanyam Gehlot"
              hasError={hasError}
              aria-describedby={describedBy}
            />
          )}
        </FormField>

        <FormField label="Email" error={fieldErrors.email} required>
          {({ id, describedBy, hasError }) => (
            <Input
              id={id}
              type="email"
              maxLength={254}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="staff@smartinventory.local"
              hasError={hasError}
              aria-describedby={describedBy}
            />
          )}
        </FormField>

        <FormField
          label="Phone"
          error={fieldErrors.phone}
          hint="10-digit Indian mobile (6-9...). Spaces, +91, or leading 0 are stripped."
        >
          {({ id, describedBy, hasError }) => (
            <Input
              id={id}
              value={phone}
              maxLength={24}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="9876543210"
              hasError={hasError}
              aria-describedby={describedBy}
            />
          )}
        </FormField>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormField label="Role" error={fieldErrors.role} required>
            {({ id, describedBy, hasError }) => (
              <Select
                id={id}
                value={role}
                hasError={hasError}
                aria-describedby={describedBy}
                onChange={(e) => setRole(e.target.value as Role)}
              >
                <option value="ADMIN">ADMIN</option>
                <option value="STAFF">STAFF</option>
              </Select>
            )}
          </FormField>

          {user && (
            <FormField label="Status" required>
              {({ id }) => (
                <Select
                  id={id}
                  value={status}
                  onChange={(e) => setStatus(e.target.value as UserStatus)}
                >
                  {USER_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </Select>
              )}
            </FormField>
          )}
        </div>

        {/* Permissions */}
        <div className="space-y-2 rounded-[var(--radius-inner)] border border-[var(--border-hairline)] bg-[var(--bg-card-raised)] p-4">
          <p className="text-xs font-medium text-[var(--text-secondary)]">Permissions</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {PERMISSION_FLAGS.map((flag) => (
              <label
                key={flag.key}
                className="flex items-center gap-2 text-xs text-[var(--text-primary)]"
              >
                <input
                  type="checkbox"
                  checked={permissions[flag.key]}
                  onChange={(e) =>
                    setPermissions((prev) => ({
                      ...prev,
                      [flag.key]: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 rounded accent-[var(--brand-500)]"
                />
                {flag.label}
              </label>
            ))}
          </div>
          <FormField
            label="Approval limit qty"
            error={fieldErrors['permissions.approvalLimitQty']}
          >
            {({ id, describedBy, hasError }) => (
              <Input
                id={id}
                type="number"
                min={0}
                hasError={hasError}
                aria-describedby={describedBy}
                value={permissions.approvalLimitQty}
                onChange={(e) =>
                  setPermissions((prev) => ({
                    ...prev,
                    approvalLimitQty: Number(e.target.value) || 0,
                  }))
                }
              />
            )}
          </FormField>
        </div>

        {/* Location Scope */}
        <div className="space-y-2 rounded-[var(--radius-inner)] border border-[var(--border-hairline)] bg-[var(--bg-card-raised)] p-4">
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            Assigned Locations <span className="text-[var(--critical)]">*</span>
          </p>
          {locations.length === 0 ? (
            <p className="text-xs text-[var(--text-tertiary)]">
              No locations available yet.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {locations.map((loc) => (
                <label
                  key={loc.id}
                  className="flex items-center gap-2 text-xs text-[var(--text-primary)]"
                >
                  <input
                    type="checkbox"
                    checked={locationIds.includes(loc.id)}
                    onChange={() => toggleLocation(loc.id)}
                    className="h-4 w-4 rounded accent-[var(--brand-500)]"
                  />
                  <span>
                    {loc.name}{' '}
                    <span className="font-mono text-[var(--text-tertiary)]">
                      ({loc.code})
                    </span>
                  </span>
                </label>
              ))}
            </div>
          )}
          {fieldErrors.locationIds && (
            <p role="alert" className="text-xs text-[var(--critical)]">
              {fieldErrors.locationIds}
            </p>
          )}
        </div>

        {user && (
          <div className="flex flex-wrap gap-2 border-t border-[var(--border-hairline)] pt-3">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={resetPassword.isPending}
              onClick={() => void handleResetPassword()}
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              Reset Password
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              loading={forceLogout.isPending}
              onClick={() => void handleForceLogout()}
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              Force Logout
            </Button>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            showArrow
            loading={createUser.isPending || updateUser.isPending}
          >
            {user ? 'Save Changes' : 'Create User'}
          </Button>
        </div>
      </form>
    </div>
  );
}

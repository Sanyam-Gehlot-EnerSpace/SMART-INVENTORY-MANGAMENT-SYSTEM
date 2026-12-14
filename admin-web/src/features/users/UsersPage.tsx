import { useState } from 'react';
import { Copy, Pencil, Plus, Users } from 'lucide-react';
import { isApiError } from '../../api/errors';
import {
  Badge,
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  Pagination,
  SheetContent,
  Skeleton,
  useToast,
  type BadgeVariant,
} from '../../components/ui';
import { useLocations } from '../warehouses';
import { UserFormSheet } from './UserFormSheet';
import { useUsers, type User, type UserStatus } from './users-api';

const STATUS_VARIANT: Record<UserStatus, BadgeVariant> = {
  ACTIVE: 'healthy',
  INACTIVE: 'neutral',
  BLOCKED: 'critical',
  LOCKED: 'warning',
};

export function UsersPage() {
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, error, refetch } = useUsers(
    search || undefined,
    page,
  );
  const { data: locationsData } = useLocations();

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [tempPasswordBanner, setTempPasswordBanner] = useState<{
    email: string;
    tempPassword: string;
  } | null>(null);

  const openCreate = () => {
    setEditingUser(null);
    setSheetOpen(true);
  };

  const openEdit = (u: User) => {
    setEditingUser(u);
    setSheetOpen(true);
  };

  const users = data?.data ?? [];
  const locations = locationsData?.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[28px] leading-[34px] font-medium tracking-tight text-[var(--text-primary)]">
            Users & Permissions
          </h1>
          <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
            Manage team accounts, roles, location access, and security sessions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="w-full sm:w-64">
            <Input
              shape="pill"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search users..."
              aria-label="Search users"
            />
          </div>
          <Button onClick={openCreate} showArrow>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add User
          </Button>
        </div>
      </div>

      {tempPasswordBanner && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-card)] border border-[var(--healthy)]/30 bg-[var(--healthy-bg)] px-5 py-3.5 text-sm text-[var(--text-primary)]"
        >
          <div>
            Temporary password for <strong>{tempPasswordBanner.email}</strong>:{' '}
            <code className="rounded bg-[var(--bg-card-raised)] px-2 py-0.5 font-mono text-xs font-medium">
              {tempPasswordBanner.tempPassword}
            </code>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                void navigator.clipboard?.writeText(tempPasswordBanner.tempPassword);
                showToast('Temporary password copied.', 'info');
              }}
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              Copy
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setTempPasswordBanner(null)}
            >
              Dismiss
            </Button>
          </div>
        </div>
      )}

      {isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : isError ? (
        <ErrorState
          message={isApiError(error) ? error.message : 'Unable to load users.'}
          onRetry={() => void refetch()}
        />
      ) : users.length === 0 ? (
        <EmptyState
          title="No users found"
          description="Add team members to grant access to warehouses and stock workflows."
          icon={<Users className="h-5 w-5" aria-hidden="true" />}
          action={
            <Button onClick={openCreate} showArrow>
              Add User
            </Button>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--border-hairline)] text-xs font-medium text-[var(--text-secondary)]">
                <tr>
                  <th className="px-6 py-3.5">User</th>
                  <th className="px-6 py-3.5">Role</th>
                  <th className="px-6 py-3.5">Status</th>
                  <th className="px-6 py-3.5">Locations</th>
                  <th className="px-6 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {users.map((u) => (
                  <tr
                    key={u.id}
                    className="h-14 transition-colors hover:bg-[var(--bg-card-raised)]"
                  >
                    <td className="px-6 py-2">
                      <div className="font-medium text-[var(--text-primary)]">{u.name}</div>
                      <div className="text-xs text-[var(--text-secondary)]">{u.email}</div>
                    </td>
                    <td className="px-6">
                      <Badge variant={u.role === 'ADMIN' ? 'info' : 'neutral'}>
                        {u.role}
                      </Badge>
                    </td>
                    <td className="px-6">
                      <Badge variant={STATUS_VARIANT[u.status]} dot>
                        {u.status}
                      </Badge>
                    </td>
                    <td className="px-6 font-mono text-xs text-[var(--text-secondary)]">
                      {u.locationIds.length}
                    </td>
                    <td className="px-6 text-right">
                      <Button variant="ghost" size="sm" onClick={() => openEdit(u)}>
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        Manage
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {data?.meta && (
        <Pagination
          page={data.meta.page}
          limit={data.meta.limit}
          total={data.meta.total}
          onPageChange={setPage}
        />
      )}

      <Dialog open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent>
          {sheetOpen && (
            <UserFormSheet
              user={editingUser}
              locations={locations}
              onClose={() => setSheetOpen(false)}
              onTempPassword={(info) => setTempPasswordBanner(info)}
            />
          )}
        </SheetContent>
      </Dialog>
    </div>
  );
}

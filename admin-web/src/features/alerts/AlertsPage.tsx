import { useState } from 'react';
import { Bell, Check } from 'lucide-react';
import { isApiError } from '../../api/errors';
import {
  Badge,
  Button,
  Card,
  cn,
  EmptyState,
  ErrorState,
  Skeleton,
  useToast,
  type BadgeVariant,
} from '../../components/ui';
import {
  useMarkNotificationRead,
  useNotifications,
  type NotificationType,
} from './alerts-api';

const TYPE_VARIANT: Record<NotificationType, BadgeVariant> = {
  TRANSFER_MISMATCH: 'critical',
  LOW_STOCK: 'warning',
  REQUEST_PENDING: 'warning',
  TRANSFER_INCOMING: 'info',
  MANUAL_RECEIPT: 'info',
  REQUEST_DECIDED: 'healthy',
};

export function AlertsPage() {
  const { showToast } = useToast();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const notificationsQuery = useNotifications(unreadOnly);
  const markRead = useMarkNotificationRead();

  const notifications = notificationsQuery.data?.data ?? [];
  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[28px] leading-[34px] font-medium tracking-tight text-[var(--text-primary)]">
              Alerts & Notifications
            </h1>
            {unreadCount > 0 && (
              <Badge variant="warning" className="font-mono">
                {unreadCount} unread
              </Badge>
            )}
          </div>
          <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
            Automatically refreshes every 60 seconds.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Filter notifications"
          className="inline-flex rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-1 shadow-[var(--shadow-card)]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={!unreadOnly}
            onClick={() => setUnreadOnly(false)}
            className={cn(
              'h-9 max-lg:min-h-[44px] rounded-[var(--radius-pill)] px-4 text-xs font-medium transition-all duration-[var(--dur-fast)] ease-[var(--ease-soft)] active:scale-[0.98] cursor-pointer',
              !unreadOnly
                ? 'bg-[var(--bg-card-raised)] text-[var(--text-primary)] shadow-[var(--shadow-card)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            )}
          >
            All
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={unreadOnly}
            onClick={() => setUnreadOnly(true)}
            className={cn(
              'h-9 max-lg:min-h-[44px] rounded-[var(--radius-pill)] px-4 text-xs font-medium transition-all duration-[var(--dur-fast)] ease-[var(--ease-soft)] active:scale-[0.98] cursor-pointer',
              unreadOnly
                ? 'bg-[var(--bg-card-raised)] text-[var(--text-primary)] shadow-[var(--shadow-card)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            )}
          >
            Unread
          </button>
        </div>
      </div>

      {notificationsQuery.isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full" />
          ))}
        </div>
      ) : notificationsQuery.isError ? (
        <ErrorState
          message={
            isApiError(notificationsQuery.error)
              ? notificationsQuery.error.message
              : 'Unable to load alerts.'
          }
          onRetry={() => void notificationsQuery.refetch()}
        />
      ) : notifications.length === 0 ? (
        <EmptyState
          title="No alerts"
          description={
            unreadOnly
              ? 'You have read all your notifications.'
              : 'Low stock, pending requests, and transfer alerts will appear here.'
          }
          icon={<Bell className="h-5 w-5" aria-hidden="true" />}
        />
      ) : (
        <Card className="divide-y divide-[var(--border-hairline)] overflow-hidden">
          {notifications.map((n) => (
            <div
              key={n.id}
              className={cn(
                'flex flex-wrap items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-[var(--bg-card-raised)]',
                !n.read && 'bg-[var(--bg-card-raised)]/60',
              )}
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  {!n.read && (
                    <span
                      aria-label="Unread"
                      className="h-2 w-2 rounded-full bg-[var(--brand-500)]"
                    />
                  )}
                  <Badge variant={TYPE_VARIANT[n.type]} dot>
                    {n.type}
                  </Badge>
                  <span className="font-medium text-[var(--text-primary)]">
                    {n.title}
                  </span>
                </div>
                <p className="text-sm text-[var(--text-secondary)]">{n.body}</p>
                <p className="text-xs text-[var(--text-tertiary)]">
                  {new Date(n.createdAt).toLocaleString()}
                </p>
              </div>

              {!n.read && (
                <Button
                  variant="secondary"
                  size="sm"
                  loading={markRead.isPending}
                  onClick={() => {
                    void markRead
                      .mutateAsync(n.id)
                      .then(() => showToast('Notification marked as read.', 'info'))
                      .catch(() =>
                        showToast('Unable to update notification.', 'error'),
                      );
                  }}
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Mark read
                </Button>
              )}
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}

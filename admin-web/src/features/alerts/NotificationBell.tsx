import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Check, Volume2 } from 'lucide-react';
import { Button, useToast } from '../../components/ui';
import { cn } from '../../components/ui/cn';
import { useAuth } from '../auth';
import {
  useMarkNotificationRead,
  useUnreadNotifications,
} from './alerts-api';

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.max(0, Math.floor(diffMs / 60_000));
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return new Date(iso).toLocaleDateString();
}

export function NotificationBell({
  enabledOverride,
}: {
  enabledOverride?: boolean;
} = {}) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const enabled = enabledOverride ?? Boolean(user);

  const [open, setOpen] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported';
    }
    return window.Notification.permission;
  });

  const containerRef = useRef<HTMLDivElement | null>(null);
  const seenIdsRef = useRef<Set<string> | null>(null);

  const unreadQuery = useUnreadNotifications(enabled);
  const markRead = useMarkNotificationRead();

  const items = unreadQuery.data?.data ?? [];
  const unreadTotal = unreadQuery.data?.meta.total ?? items.length;

  useEffect(() => {
    if (!enabled) {
      seenIdsRef.current = null;
      return;
    }
    if (!unreadQuery.isSuccess) return;

    const currentItems = unreadQuery.data?.data ?? [];
    if (seenIdsRef.current === null) {
      seenIdsRef.current = new Set(currentItems.map((item) => item.id));
      return;
    }

    const newlyArrived = currentItems.filter(
      (item) => !seenIdsRef.current!.has(item.id),
    );
    for (const item of currentItems) {
      seenIdsRef.current.add(item.id);
    }

    if (newlyArrived.length > 0) {
      const top = newlyArrived[0]!;
      showToast(
        newlyArrived.length === 1
          ? `${top.title}: ${top.body}`
          : `${newlyArrived.length} new notifications — ${top.title}`,
        'info',
      );

      if (
        typeof window !== 'undefined' &&
        'Notification' in window &&
        window.Notification.permission === 'granted'
      ) {
        for (const item of newlyArrived.slice(0, 3)) {
          try {
            new window.Notification(item.title, {
              body: item.body,
              tag: item.id,
            });
          } catch {
            // Browser rejected notification constructor in restricted context.
          }
        }
      }
    }
  }, [enabled, showToast, unreadQuery.data, unreadQuery.isSuccess]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const handleEnableBrowserNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const next = await window.Notification.requestPermission();
      setPermission(next);
      if (next === 'granted') {
        showToast('Desktop notifications enabled.', 'success');
      }
    } catch {
      showToast('Unable to enable browser notifications.', 'error');
    }
  };

  if (!enabled) {
    return null;
  }

  return (
    <div className="relative" ref={containerRef}>
      <Button
        variant="icon"
        size="md"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={
          unreadTotal > 0
            ? `Notifications (${unreadTotal} unread)`
            : 'Notifications'
        }
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Notifications"
        className="relative"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadTotal > 0 && (
          <span
            data-testid="notification-badge"
            className="absolute -right-1 -top-1 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[var(--critical)] px-1 text-[10px] font-semibold leading-none text-white shadow-sm"
          >
            {unreadTotal > 99 ? '99+' : unreadTotal}
          </span>
        )}
      </Button>

      {open && (
        <div
          role="dialog"
          aria-label="Unread notifications"
          className="absolute right-0 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-card-raised)] shadow-[var(--shadow-float)]"
        >
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                Notifications
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                {unreadTotal} unread
              </p>
            </div>
            {permission === 'default' && (
              <button
                type="button"
                onClick={() => void handleEnableBrowserNotifications()}
                className="inline-flex items-center gap-1 rounded-[var(--radius-pill)] bg-[var(--bg-muted)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--brand-tint)] hover:text-[var(--brand-text)] cursor-pointer"
              >
                <Volume2 className="h-3 w-3" aria-hidden="true" />
                Enable alerts
              </button>
            )}
            {permission === 'granted' && (
              <span className="text-[11px] font-medium text-[var(--healthy)]">
                Browser alerts on
              </span>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-[var(--border-subtle)]">
            {items.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-[var(--text-secondary)]">
                You are all caught up.
              </div>
            ) : (
              items.map((n) => (
                <div
                  key={n.id}
                  className={cn(
                    'flex items-start justify-between gap-2 px-4 py-3 transition-colors hover:bg-[var(--bg-muted)]/50',
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                      {n.title}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)] line-clamp-2">
                      {n.body}
                    </p>
                    <p className="mt-1 text-[10px] text-[var(--text-muted)]">
                      {formatRelativeTime(n.createdAt)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      markRead.mutate(n.id, {
                        onError: () =>
                          showToast('Unable to mark notification read.', 'error'),
                      })
                    }
                    disabled={markRead.isPending}
                    aria-label={`Mark ${n.title} read`}
                    title="Mark read"
                    className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--bg-muted)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--ink-900)] hover:text-[var(--text-on-ink)] cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 px-4 py-2.5 text-center">
            <Link
              to="/alerts"
              onClick={() => setOpen(false)}
              className="text-xs font-medium text-[var(--brand-text)] hover:underline"
            >
              View all alerts
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

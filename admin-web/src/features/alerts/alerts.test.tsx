import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../../app/providers';
import { ALERTS_POLL_INTERVAL_MS } from './alerts-api';
import { AlertsPage } from './AlertsPage';
import { NotificationBell } from './NotificationBell';

describe('AlertsPage', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('lists notifications and marks an alert as read', async () => {
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/read') && init?.method === 'POST') {
        return new Response(
          JSON.stringify({
            data: {
              id: 'notif-1',
              type: 'LOW_STOCK',
              title: 'Low stock alert',
              body: 'Safety Helmet is below reorder level',
              read: true,
              createdAt: '2026-12-14T10:30:00.000Z',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({
          data: [
            {
              id: 'notif-1',
              type: 'LOW_STOCK',
              title: 'Low stock alert',
              body: 'Safety Helmet is below reorder level',
              read: false,
              createdAt: '2026-12-14T10:30:00.000Z',
            },
          ],
          meta: { page: 1, limit: 50, total: 1 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    render(
      <AppProviders skipInitialRefresh>
        <AlertsPage />
      </AppProviders>,
    );

    expect(await screen.findByText('Low stock alert')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Mark read/i }));

    await waitFor(() => {
      const readCalls = fetchMock.mock.calls.filter(
        ([url, init]) => String(url).includes('/read') && init?.method === 'POST',
      );
      expect(readCalls).toHaveLength(1);
    });
  });

  it('NotificationBell polls every 30s, shows badge/dropdown, requests permission only on click, and marks read', async () => {
    expect(ALERTS_POLL_INTERVAL_MS).toBe(30_000);

    const requestPermission = vi.fn().mockResolvedValue('granted');
    const NotificationMock = vi.fn();
    Object.assign(NotificationMock, {
      permission: 'default',
      requestPermission,
    });
    vi.stubGlobal('Notification', NotificationMock);

    let unreadItems = [
      {
        id: 'notif-1',
        type: 'REQUEST_PENDING',
        title: 'New DAMAGE request',
        body: 'Sanyam submitted a DAMAGE request',
        read: false,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'notif-2',
        type: 'MANUAL_RECEIPT',
        title: 'Manual stock receipt',
        body: 'Received 5 units',
        read: false,
        createdAt: new Date().toISOString(),
      },
    ];

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/read') && init?.method === 'POST') {
        const targetId = url.split('/notifications/')[1]?.split('/read')[0];
        unreadItems = unreadItems.filter((n) => n.id !== targetId);
        return new Response(
          JSON.stringify({
            data: {
              id: targetId,
              type: 'REQUEST_PENDING',
              title: 'New DAMAGE request',
              body: 'Sanyam submitted a DAMAGE request',
              read: true,
              createdAt: new Date().toISOString(),
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({
          data: unreadItems,
          meta: { page: 1, limit: 20, total: unreadItems.length },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    render(
      <AppProviders skipInitialRefresh>
        <MemoryRouter>
          <NotificationBell enabledOverride />
        </MemoryRouter>
      </AppProviders>,
    );

    expect(await screen.findByTestId('notification-badge')).toHaveTextContent('2');
    expect(requestPermission).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Notifications \(2 unread\)/i }));
    expect(await screen.findByText('New DAMAGE request')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Enable alerts/i }));
    await waitFor(() => expect(requestPermission).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole('button', { name: 'Mark New DAMAGE request read' }));
    await waitFor(() => {
      expect(screen.getByTestId('notification-badge')).toHaveTextContent('1');
    });
  });
});

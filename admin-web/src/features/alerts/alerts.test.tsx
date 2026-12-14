import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../../app/providers';
import { AlertsPage } from './AlertsPage';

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
});

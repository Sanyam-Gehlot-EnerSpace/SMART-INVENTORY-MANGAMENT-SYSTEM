import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../../app/providers';
import { DashboardPage } from './DashboardPage';

describe('DashboardPage', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('renders API-provided KPIs, stock health donut, and low-stock cards', async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/dashboard/summary')) {
        return new Response(
          JSON.stringify({
            data: {
              stockValue: '125430.50',
              skuCount: 20,
              health: { healthy: 16, low: 3, out: 1 },
              pendingApprovals: 4,
              movementsByDay: [
                { date: '2026-12-14', inQty: 45, outQty: 18 },
              ],
              lowStock: [
                {
                  itemId: '77777777-7777-4777-8777-777777777771',
                  itemName: 'Safety Helmet',
                  sku: 'SKU-002',
                  locationId: '22222222-2222-4222-8222-222222222221',
                  onHand: 4,
                  reserved: 0,
                  available: 4,
                  damaged: 0,
                  inTransit: 0,
                  reorderLevel: 10,
                  health: 'LOW',
                },
              ],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({ data: [], meta: { page: 1, limit: 100, total: 0 } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    render(
      <AppProviders skipInitialRefresh>
        <MemoryRouter>
          <DashboardPage />
        </MemoryRouter>
      </AppProviders>,
    );

    expect(await screen.findByText('125430.50')).toBeInTheDocument();
    expect(screen.getByText('4')).toBeInTheDocument();
    expect(screen.getByText('Safety Helmet')).toBeInTheDocument();
    expect(screen.getByText('80%')).toBeInTheDocument();
  });
});

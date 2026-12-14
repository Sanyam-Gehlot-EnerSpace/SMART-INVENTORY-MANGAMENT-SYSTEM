import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../../app/providers';
import { WarehousesPage } from './WarehousesPage';

describe('WarehousesPage', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('renders locations and switches to categories/brands/units tabs', async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/locations')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: '22222222-2222-4222-8222-222222222221',
                name: 'Main Warehouse',
                code: 'WH-MAIN',
                type: 'WAREHOUSE',
                active: true,
                allowNegative: false,
              },
            ],
            meta: { page: 1, limit: 100, total: 1 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/categories')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: '44444444-4444-4444-8444-444444444441',
                name: 'Power Tools',
              },
            ],
            meta: { page: 1, limit: 100, total: 1 },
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
        <WarehousesPage />
      </AppProviders>,
    );

    expect(await screen.findByText('Main Warehouse')).toBeInTheDocument();
    expect(screen.getByText('WH-MAIN')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Categories' }));
    await waitFor(() => {
      expect(screen.getByText('Power Tools')).toBeInTheDocument();
    });
  });
});

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../../app/providers';
import { InventoryPage } from './InventoryPage';

describe('InventoryPage', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('renders inventory items with stock levels and opens detail sheet on row click', async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/items')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: '77777777-7777-4777-8777-777777777771',
                sku: 'SKU-001',
                name: 'Cordless Drill 18V',
                barcode: '8901234567890',
                categoryId: '44444444-4444-4444-8444-444444444441',
                brandId: '55555555-5555-4555-8555-555555555551',
                unitId: '66666666-6666-4666-8666-666666666661',
                sellingPrice: '1250.50',
                archived: false,
              },
            ],
            meta: { page: 1, limit: 50, total: 1 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/stock')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                itemId: '77777777-7777-4777-8777-777777777771',
                itemName: 'Cordless Drill 18V',
                sku: 'SKU-001',
                locationId: '22222222-2222-4222-8222-222222222221',
                onHand: 25,
                reserved: 2,
                available: 23,
                damaged: 0,
                inTransit: 5,
                reorderLevel: 10,
                health: 'HEALTHY',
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
              { id: '44444444-4444-4444-8444-444444444441', name: 'Power Tools' },
            ],
            meta: { page: 1, limit: 100, total: 1 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/units')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: '66666666-6666-4666-8666-666666666661',
                name: 'Piece',
                symbol: 'pcs',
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
        <InventoryPage />
      </AppProviders>,
    );

    const itemCell = await screen.findByText('Cordless Drill 18V');
    expect(itemCell).toBeInTheDocument();
    expect(screen.getByText('SKU-001')).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'Power Tools' })).toBeInTheDocument();

    fireEvent.click(itemCell);
    expect(await screen.findByText('Total On-Hand')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Stock by Location' })).toBeInTheDocument();
  });
});

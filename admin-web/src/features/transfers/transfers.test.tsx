import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../../app/providers';
import { TransfersPage } from './TransfersPage';

describe('TransfersPage', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('lists transfers and submits receive action with Idempotency-Key', async () => {
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/receive') && init?.method === 'POST') {
        const headers = init.headers as Headers;
        expect(headers.get('Idempotency-Key')).toBeTruthy();
        return new Response(
          JSON.stringify({
            data: {
              id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
              number: 'TRF-0001',
              fromLocationId: '22222222-2222-4222-8222-222222222221',
              toLocationId: '22222222-2222-4222-8222-222222222222',
              status: 'RECEIVED',
              lines: [
                {
                  itemId: '77777777-7777-4777-8777-777777777771',
                  itemName: 'Cordless Drill 18V',
                  sentQty: 15,
                  receivedQty: 15,
                },
              ],
              createdBy: { id: '1', name: 'Admin' },
              createdAt: '2026-12-14T10:00:00.000Z',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/transfers')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
                number: 'TRF-0001',
                fromLocationId: '22222222-2222-4222-8222-222222222221',
                toLocationId: '22222222-2222-4222-8222-222222222222',
                status: 'IN_TRANSIT',
                lines: [
                  {
                    itemId: '77777777-7777-4777-8777-777777777771',
                    itemName: 'Cordless Drill 18V',
                    sentQty: 15,
                  },
                ],
                createdBy: { id: '1', name: 'Admin' },
                createdAt: '2026-12-14T10:00:00.000Z',
              },
            ],
            meta: { page: 1, limit: 50, total: 1 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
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
              {
                id: '22222222-2222-4222-8222-222222222222',
                name: 'Retail Store',
                code: 'ST-01',
                type: 'STORE',
                active: true,
                allowNegative: false,
              },
            ],
            meta: { page: 1, limit: 100, total: 2 },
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
        <TransfersPage />
      </AppProviders>,
    );

    const trfCell = await screen.findByText('TRF-0001');
    expect(trfCell).toBeInTheDocument();

    fireEvent.click(trfCell);
    expect(await screen.findByText('Receive Transfer')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Confirm Receipt/i }));

    await waitFor(() => {
      const receiveCalls = fetchMock.mock.calls.filter(
        ([url, init]) => String(url).includes('/receive') && init?.method === 'POST',
      );
      expect(receiveCalls).toHaveLength(1);
    });
  });
});

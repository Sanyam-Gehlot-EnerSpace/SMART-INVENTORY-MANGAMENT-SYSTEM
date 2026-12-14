import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../../app/providers';
import { MovementsPage } from './MovementsPage';

describe('MovementsPage', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('renders movements grouped by day and posts Stock In with Idempotency-Key', async () => {
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/stock/in') && init?.method === 'POST') {
        const headers = init.headers as Headers;
        expect(headers.get('Idempotency-Key')).toBeTruthy();
        return new Response(JSON.stringify({ data: [] }), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/stock/movements')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: '88888888-8888-4888-8888-888888888881',
                type: 'STOCK_IN',
                itemId: '77777777-7777-4777-8777-777777777771',
                itemName: 'Cordless Drill 18V',
                locationId: '22222222-2222-4222-8222-222222222221',
                qty: 10,
                userId: '11111111-1111-4111-8111-111111111111',
                userName: 'Sanyam Gehlot',
                createdAt: '2026-12-14T10:15:00.000Z',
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
            ],
            meta: { page: 1, limit: 100, total: 1 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/items')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: '77777777-7777-4777-8777-777777777771',
                sku: 'SKU-001',
                name: 'Cordless Drill 18V',
                categoryId: '44444444-4444-4444-8444-444444444441',
                unitId: '66666666-6666-4666-8666-666666666661',
                archived: false,
              },
            ],
            meta: { page: 1, limit: 50, total: 1 },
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
        <MovementsPage />
      </AppProviders>,
    );

    expect(await screen.findByText('Cordless Drill 18V')).toBeInTheDocument();
    expect(screen.getByText('+10')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Stock In/i }));
    fireEvent.click(screen.getByRole('button', { name: /Post Stock In/i }));

    await waitFor(() => {
      const postCalls = fetchMock.mock.calls.filter(
        ([url, init]) => String(url).includes('/stock/in') && init?.method === 'POST',
      );
      expect(postCalls).toHaveLength(1);
    });
  });

  it('requires reasonCode when Stock Out purpose is OTHER', async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/locations')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: 'loc-1',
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
      if (url.includes('/items')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: 'item-1',
                sku: 'SKU-001',
                name: 'Cordless Drill 18V',
                categoryId: 'cat-1',
                unitId: 'unit-1',
                archived: false,
              },
            ],
            meta: { page: 1, limit: 50, total: 1 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({ data: [], meta: { page: 1, limit: 50, total: 0 } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    render(
      <AppProviders skipInitialRefresh>
        <MovementsPage />
      </AppProviders>,
    );

    fireEvent.click(await screen.findByRole('button', { name: /Stock Out/i }));
    fireEvent.change(await screen.findByLabelText(/Purpose/i), {
      target: { value: 'OTHER' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Post Stock Out/i }));

    expect(
      await screen.findByText('Reason code is required when purpose is OTHER.'),
    ).toBeInTheDocument();
  });
});

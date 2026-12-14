import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../../app/providers';
import { ApprovalsPage } from './ApprovalsPage';

describe('ApprovalsPage', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('lists pending requests and supports bulk approve (one call each)', async () => {
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/decision') && init?.method === 'POST') {
        expect((init.headers as Headers).get('Idempotency-Key')).toBeTruthy();
        return new Response(
          JSON.stringify({
            data: {
              id: 'req-1',
              type: 'DAMAGE',
              status: 'APPROVED',
              locationId: 'loc-1',
              photoUrls: [],
              requestedBy: { id: 'u1', name: 'Riya' },
              createdAt: '2026-12-14T10:00:00.000Z',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/requests')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: 'req-1',
                type: 'DAMAGE',
                status: 'PENDING',
                locationId: 'loc-1',
                qtyDelta: -2,
                systemQty: 25,
                note: 'Dropped on floor',
                photoUrls: [],
                requestedBy: { id: 'u1', name: 'Riya' },
                createdAt: '2026-12-14T10:00:00.000Z',
              },
              {
                id: 'req-2',
                type: 'ADJUSTMENT',
                status: 'PENDING',
                locationId: 'loc-1',
                qtyDelta: 3,
                photoUrls: [],
                requestedBy: { id: 'u2', name: 'Karan' },
                createdAt: '2026-12-14T10:05:00.000Z',
              },
            ],
            meta: { page: 1, limit: 50, total: 2 },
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
        <ApprovalsPage />
      </AppProviders>,
    );

    expect(await screen.findByText('Riya')).toBeInTheDocument();
    expect(screen.getByText('Karan')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Select request req-1'));
    fireEvent.click(screen.getByLabelText('Select request req-2'));

    fireEvent.click(screen.getByRole('button', { name: /Bulk Approve \(2\)/i }));

    await waitFor(() => {
      const decisionCalls = fetchMock.mock.calls.filter(
        ([url, init]) => String(url).includes('/decision') && init?.method === 'POST',
      );
      expect(decisionCalls).toHaveLength(2);
    });
  });

  it('requires comment when rejecting a request', async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/requests')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: 'req-1',
                type: 'DAMAGE',
                status: 'PENDING',
                locationId: 'loc-1',
                qtyDelta: 2,
                photoUrls: [],
                requestedBy: { id: 'u1', name: 'Riya' },
                createdAt: '2026-12-14T10:00:00.000Z',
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
        <ApprovalsPage />
      </AppProviders>,
    );

    const reviewButtons = await screen.findAllByRole('button', {
      name: /Review Request/i,
    });
    fireEvent.click(reviewButtons[0]);
    fireEvent.click(await screen.findByRole('button', { name: /Reject/i }));

    expect(
      await screen.findByText('A comment is required when rejecting or sending back a request.'),
    ).toBeInTheDocument();
  });
});

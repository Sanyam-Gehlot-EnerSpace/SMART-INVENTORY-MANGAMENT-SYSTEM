import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../../app/providers';
import { AuthContext, type AuthContextValue } from '../auth/auth-context';
import { ApprovalsPage } from './ApprovalsPage';

const ADMIN_CONTEXT: AuthContextValue = {
  user: {
    id: 'a-1',
    name: 'Admin',
    email: 'admin@smartinventory.local',
    role: 'ADMIN',
    status: 'ACTIVE',
    mustChangePassword: false,
    twoFactorEnabled: false,
    theme: 'CLASSIC',
    permissions: {
      viewCost: true,
      editItems: true,
      createTransfers: true,
      exportData: true,
      printLabels: true,
      approveSmallAdjustments: true,
      approvalLimitQty: 100,
    },
    locationIds: [],
  },
  status: 'authenticated',
  mustChangePassword: false,
  login: vi.fn(),
  changePassword: vi.fn(),
  updatePreferences: vi.fn(),
  logout: vi.fn(),
};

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

  it('displays PENDING_APPROVAL transfers in Approvals Inbox and allows admin approval', async () => {
    let approvedTransferId: string | null = null;
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/transfers/trf-1/decision') && init?.method === 'POST') {
        approvedTransferId = 'trf-1';
        return new Response(
          JSON.stringify({
            data: {
              id: 'trf-1',
              number: 'TRF-2026-0099',
              fromLocationId: 'loc-1',
              toLocationId: 'loc-2',
              status: 'IN_TRANSIT',
              lines: [{ itemId: 'item-1', itemName: 'Safety Helmet', sentQty: 4 }],
              createdBy: { id: 'u1', name: 'Sanyam' },
              createdAt: '2026-12-16T08:00:00.000Z',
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
                id: 'trf-1',
                number: 'TRF-2026-0099',
                fromLocationId: 'loc-1',
                toLocationId: 'loc-2',
                status: 'PENDING_APPROVAL',
                lines: [{ itemId: 'item-1', itemName: 'Safety Helmet', sentQty: 4 }],
                createdBy: { id: 'u1', name: 'Sanyam' },
                createdAt: '2026-12-16T08:00:00.000Z',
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
        <AuthContext.Provider value={ADMIN_CONTEXT}>
          <ApprovalsPage />
        </AuthContext.Provider>
      </AppProviders>,
    );

    expect(await screen.findByText('Transfer Approvals')).toBeInTheDocument();
    expect(screen.getByText('TRF-2026-0099')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Review Transfer/i }));
    fireEvent.click(await screen.findByRole('button', { name: /^Approve$/i }));

    await waitFor(() => expect(approvedTransferId).toBe('trf-1'));
  });
});

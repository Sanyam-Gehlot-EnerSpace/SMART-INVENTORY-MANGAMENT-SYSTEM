import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../../app/providers';
import { AuthContext, type AuthContextValue } from '../auth/auth-context';
import { ReportsPage } from './ReportsPage';

const ADMIN_CONTEXT: AuthContextValue = {
  user: {
    id: 'u-1',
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

describe('ReportsPage', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL: vi.fn(() => 'blob:mock-csv'),
      revokeObjectURL: vi.fn(),
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('downloads CSV using authenticated fetch and blob', async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/reports/stock.csv')) {
        return new Response('sku,itemName\nSKU-001,Drill', {
          status: 200,
          headers: { 'Content-Type': 'text/csv' },
        });
      }
      return new Response(
        JSON.stringify({ data: [], meta: { page: 1, limit: 100, total: 0 } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    render(
      <AppProviders skipInitialRefresh>
        <AuthContext.Provider value={ADMIN_CONTEXT}>
          <ReportsPage />
        </AuthContext.Provider>
      </AppProviders>,
    );

    const downloadButtons = await screen.findAllByRole('button', {
      name: /Download CSV/i,
    });
    fireEvent.click(downloadButtons[0]);

    await waitFor(() => {
      const csvCalls = fetchMock.mock.calls.filter(([url]) =>
        String(url).includes('/reports/stock.csv'),
      );
      expect(csvCalls).toHaveLength(1);
      const [, init] = csvCalls[0];
      expect(init?.credentials).toBe('include');
      expect((init?.headers as Headers).get('X-Client')).toBe('web');
    });
  });
});

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../../app/providers';
import { AuthContext, type AuthContextValue } from '../auth/auth-context';
import { SettingsPage } from './SettingsPage';

const ADMIN_CONTEXT: AuthContextValue = {
  user: {
    id: 'u-1',
    name: 'Admin',
    email: 'admin@smartinventory.local',
    role: 'ADMIN',
    status: 'ACTIVE',
    mustChangePassword: false,
    twoFactorEnabled: false,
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
  logout: vi.fn(),
};

describe('SettingsPage', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('loads thresholds and reason codes without Billing and saves updates', async () => {
    fetchMock.mockImplementation(async (_input, init) => {
      const payload = {
        data: {
          transferApprovalQty: 20,
          adjustmentApprovalQty: 5,
          photoRequiredAboveQty: 3,
          reasonCodes: [
            {
              code: 'BROKEN_IN_HANDLING',
              label: 'Broken during handling',
              appliesTo: ['DAMAGE', 'ADJUSTMENT'],
            },
          ],
        },
      };
      if (init?.method === 'PUT') {
        return new Response(JSON.stringify(payload), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify(payload), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    render(
      <AppProviders skipInitialRefresh>
        <AuthContext.Provider value={ADMIN_CONTEXT}>
          <SettingsPage />
        </AuthContext.Provider>
      </AppProviders>,
    );

    expect(await screen.findByLabelText(/Transfer approval qty/i)).toHaveValue(20);
    expect(screen.queryByText(/Billing/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Save Settings/i }));
    await waitFor(() => {
      expect(screen.getByText('Settings saved.')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Reason Codes' }));
    expect(screen.getByText('BROKEN_IN_HANDLING')).toBeInTheDocument();
  });
});

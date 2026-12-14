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
  updatePreferences: vi.fn().mockResolvedValue({
    id: 'u-1',
    name: 'Admin',
    email: 'admin@smartinventory.local',
    role: 'ADMIN',
    status: 'ACTIVE',
    mustChangePassword: false,
    theme: 'OCEAN',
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
  }),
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

  it('displays 6 color themes in Appearance, updates document palette, and saves per-user preference', async () => {
    window.localStorage.removeItem('smart-inventory-theme-palette');
    document.documentElement.removeAttribute('data-theme-palette');

    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            transferApprovalQty: 20,
            adjustmentApprovalQty: 5,
            photoRequiredAboveQty: 3,
            reasonCodes: [],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    render(
      <AppProviders skipInitialRefresh>
        <AuthContext.Provider value={ADMIN_CONTEXT}>
          <SettingsPage />
        </AuthContext.Provider>
      </AppProviders>,
    );

    await screen.findByLabelText(/Transfer approval qty/i);
    fireEvent.click(screen.getByRole('button', { name: 'Appearance' }));

    for (const label of ['Classic', 'Ocean', 'Teal', 'Lavender', 'Sand', 'Slate']) {
      expect(screen.getByRole('radio', { name: label })).toBeInTheDocument();
    }

    fireEvent.click(screen.getByRole('radio', { name: 'Ocean' }));

    await waitFor(() => {
      expect(ADMIN_CONTEXT.updatePreferences).toHaveBeenCalledWith('OCEAN');
    });
    expect(document.documentElement.getAttribute('data-theme-palette')).toBe('OCEAN');
    expect(screen.getByText('Theme updated to Ocean.')).toBeInTheDocument();
  });
});

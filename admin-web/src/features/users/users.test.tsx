import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../../app/providers';
import { UsersPage } from './UsersPage';

describe('UsersPage', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('lists users and displays temporary password after creating a user', async () => {
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/locations')) {
        return new Response(
          JSON.stringify({ data: [], meta: { page: 1, limit: 100, total: 0 } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/users') && init?.method === 'POST') {
        return new Response(
          JSON.stringify({
            data: {
              id: '11111111-1111-4111-8111-111111111112',
              name: 'New Staff',
              email: 'newstaff@smartinventory.local',
              role: 'STAFF',
              status: 'ACTIVE',
              mustChangePassword: true,
              twoFactorEnabled: false,
              theme: 'CLASSIC',
              permissions: {
                viewCost: false,
                editItems: false,
                createTransfers: true,
                exportData: false,
                printLabels: true,
                approveSmallAdjustments: false,
                approvalLimitQty: 5,
              },
              locationIds: [],
              tempPassword: 'Tmp#8294xQ',
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({
          data: [
            {
              id: '11111111-1111-4111-8111-111111111111',
              name: 'Sanyam Gehlot',
              email: 'staff@smartinventory.local',
              role: 'STAFF',
              status: 'ACTIVE',
              mustChangePassword: false,
              twoFactorEnabled: false,
              theme: 'CLASSIC',
              permissions: {
                viewCost: false,
                editItems: false,
                createTransfers: true,
                exportData: false,
                printLabels: true,
                approveSmallAdjustments: false,
                approvalLimitQty: 5,
              },
              locationIds: [],
            },
          ],
          meta: { page: 1, limit: 50, total: 1 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    render(
      <AppProviders skipInitialRefresh>
        <UsersPage />
      </AppProviders>,
    );

    expect(await screen.findByText('Sanyam Gehlot')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Add User/i }));
    fireEvent.change(screen.getByLabelText(/Full name/i), {
      target: { value: 'New Staff' },
    });
    fireEvent.change(screen.getByLabelText(/Email/i), {
      target: { value: 'newstaff@smartinventory.local' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Create User/i }));

    expect(await screen.findByText('Tmp#8294xQ')).toBeInTheDocument();
  });
});

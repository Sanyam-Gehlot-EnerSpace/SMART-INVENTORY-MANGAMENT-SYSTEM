import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../../app/providers';
import type { User } from './auth-api';
import { ChangePasswordPage } from './ChangePasswordPage';
import { LoginPage } from './LoginPage';

const MOCK_USER: User = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Admin User',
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
  locationIds: ['22222222-2222-4222-8222-222222222221'],
};

describe('Auth pages', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('validates login fields and navigates to dashboard on success', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: { accessToken: 'tok_123', user: MOCK_USER },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    render(
      <AppProviders skipInitialRefresh>
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/" element={<div>Dashboard Home</div>} />
          </Routes>
        </MemoryRouter>
      </AppProviders>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Email or phone number is required.')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Email or phone/i), {
      target: { value: 'admin@smartinventory.local' },
    });
    fireEvent.change(screen.getByLabelText(/^Password/i), {
      target: { value: 'Admin@1234' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => {
      expect(screen.getByText('Dashboard Home')).toBeInTheDocument();
    });
  });

  it('redirects to /change-password when mustChangePassword is true', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            accessToken: 'tok_123',
            user: { ...MOCK_USER, mustChangePassword: true },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    render(
      <AppProviders skipInitialRefresh>
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/change-password" element={<ChangePasswordPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>,
    );

    fireEvent.change(screen.getByLabelText(/Email or phone/i), {
      target: { value: 'admin@smartinventory.local' },
    });
    fireEvent.change(screen.getByLabelText(/^Password/i), {
      target: { value: 'Temp@1234' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => {
      expect(
        screen.getByText('You must set a new password before accessing the admin portal.'),
      ).toBeInTheDocument();
    });
  });

  it('displays friendly error message on ACCOUNT_LOCKED', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: {
            code: 'ACCOUNT_LOCKED',
            message: 'Account locked',
            details: [],
          },
        }),
        { status: 423, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    render(
      <AppProviders skipInitialRefresh>
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
          </Routes>
        </MemoryRouter>
      </AppProviders>,
    );

    fireEvent.change(screen.getByLabelText(/Email or phone/i), {
      target: { value: 'admin@smartinventory.local' },
    });
    fireEvent.change(screen.getByLabelText(/^Password/i), {
      target: { value: 'WrongPass' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(
      await screen.findByText(
        'Your account is locked due to repeated failed sign-in attempts.',
      ),
    ).toBeInTheDocument();
  });

  it('completes two-factor OTP challenge after password login', async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: { requiresTwoFactor: true, challengeToken: 'chal_abc' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              accessToken: 'tok_2fa',
              user: { ...MOCK_USER, twoFactorEnabled: true },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    render(
      <AppProviders skipInitialRefresh>
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/" element={<div>Dashboard 2FA</div>} />
          </Routes>
        </MemoryRouter>
      </AppProviders>,
    );

    fireEvent.change(screen.getByLabelText(/Email or phone/i), {
      target: { value: 'admin@smartinventory.local' },
    });
    fireEvent.change(screen.getByLabelText(/^Password/i), {
      target: { value: 'Admin@1234' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    const otpInput = await screen.findByLabelText(/Verification code/i);
    fireEvent.change(otpInput, { target: { value: '654321' } });
    fireEvent.click(screen.getByRole('button', { name: /Verify & Sign in/i }));

    await waitFor(() => {
      expect(screen.getByText('Dashboard 2FA')).toBeInTheDocument();
    });
    const twoFactorCall = fetchMock.mock.calls.find(([url]) =>
      String(url).includes('/auth/login/2fa'),
    );
    expect(twoFactorCall).toBeTruthy();
    expect(String(twoFactorCall?.[1]?.body)).toContain('chal_abc');
  });
});

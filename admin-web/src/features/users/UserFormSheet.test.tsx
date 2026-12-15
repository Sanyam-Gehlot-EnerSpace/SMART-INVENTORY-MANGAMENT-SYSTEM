import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../../app/providers';
import { Dialog } from '../../components/ui';
import { UserFormSheet } from './UserFormSheet';

describe('UserFormSheet field-level validation', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('displays server field-level validation errors under the matching fields', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Validation failed',
            details: [
              { field: 'email', message: 'Email is already in use' },
              { field: 'phone', message: 'Must be 7-20 digits and valid phone characters' },
            ],
          },
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    render(
      <AppProviders skipInitialRefresh>
        <Dialog open onOpenChange={vi.fn()}>
          <UserFormSheet
            user={null}
            locations={[]}
            onClose={vi.fn()}
            onTempPassword={vi.fn()}
          />
        </Dialog>
      </AppProviders>,
    );

    fireEvent.change(screen.getByLabelText(/Full name/i), {
      target: { value: 'Test Staff' },
    });
    fireEvent.change(screen.getByLabelText(/Email/i), {
      target: { value: 'taken@smartinventory.local' },
    });
    fireEvent.change(screen.getByLabelText(/Phone/i), {
      target: { value: 'abc' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Create User/i }));

    await waitFor(() => {
      expect(screen.getByText('Email is already in use')).toBeInTheDocument();
      expect(
        screen.getByText('Must be 7-20 digits and valid phone characters'),
      ).toBeInTheDocument();
    });
  });

  it('displays 409 duplicate and missing location inline errors from backend', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: {
            code: 'DUPLICATE_PHONE',
            message: 'Phone number is already in use',
            details: [
              { field: 'phone', message: 'Phone number is already in use' },
              { field: 'locationIds', message: 'At least one location is required' },
            ],
          },
        }),
        { status: 409, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    render(
      <AppProviders skipInitialRefresh>
        <Dialog open onOpenChange={vi.fn()}>
          <UserFormSheet
            user={null}
            locations={[]}
            onClose={vi.fn()}
            onTempPassword={vi.fn()}
          />
        </Dialog>
      </AppProviders>,
    );

    fireEvent.change(screen.getByLabelText(/Full name/i), {
      target: { value: 'Aarav Sharma' },
    });
    fireEvent.change(screen.getByLabelText(/Email/i), {
      target: { value: 'aarav@smartinventory.local' },
    });
    fireEvent.change(screen.getByLabelText(/Phone/i), {
      target: { value: '+91 9876543210' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Create User/i }));

    await waitFor(() => {
      expect(screen.getByText('Phone number is already in use')).toBeInTheDocument();
      expect(screen.getByText('At least one location is required')).toBeInTheDocument();
    });
  });
});

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { AppProviders } from './providers';
import { AppShell } from './shell';

describe('AppShell', () => {
  afterEach(() => {
    cleanup();
  });
  it('renders Phase 1 pill navigation and hides later-phase pills', () => {
    const testRouter = createMemoryRouter(
      [
        {
          path: '/',
          element: <AppShell />,
          children: [{ index: true, element: <div>Dashboard Content</div> }],
        },
      ],
      { initialEntries: ['/'] },
    );

    render(
      <AppProviders skipInitialRefresh>
        <RouterProvider router={testRouter} />
      </AppProviders>,
    );

    expect(screen.getByText('Stockwise')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Inventory' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Approvals' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Orders' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Suppliers' })).not.toBeInTheDocument();
  });

  it('toggles light and dark theme class on documentElement', () => {
    document.documentElement.classList.remove('dark');
    const testRouter = createMemoryRouter(
      [{ path: '/', element: <AppShell /> }],
      { initialEntries: ['/'] },
    );

    render(
      <AppProviders skipInitialRefresh>
        <RouterProvider router={testRouter} />
      </AppProviders>,
    );

    const toggle = screen.getByRole('button', { name: /Switch to dark mode/i });
    fireEvent.click(toggle);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });
});

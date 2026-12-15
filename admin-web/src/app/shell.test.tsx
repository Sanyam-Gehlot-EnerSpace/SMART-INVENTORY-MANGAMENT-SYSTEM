import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, RouterProvider, createMemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from './providers';
import { AppShell } from './shell';

function LocationEcho() {
  const loc = useLocation();
  return <div data-testid="location-echo">{`${loc.pathname}${loc.search}`}</div>;
}

describe('AppShell', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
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

  it('opens global search via button or Ctrl+K and navigates to selected SKU', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: [
            {
              id: 'item-drill-1',
              name: 'Cordless Drill 18V',
              sku: 'SKU-DRILL-18',
              barcode: '2000000000123',
              reorderThreshold: 5,
              archived: false,
            },
          ],
          meta: { page: 1, limit: 8, total: 1 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter initialEntries={['/']}>
        <AppProviders skipInitialRefresh>
          <Routes>
            <Route path="/" element={<AppShell />}>
              <Route index element={<div>Dashboard</div>} />
              <Route path="inventory" element={<LocationEcho />} />
            </Route>
          </Routes>
        </AppProviders>
      </MemoryRouter>,
    );

    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const searchInput = await screen.findByLabelText(/Search items by name, SKU, or barcode/i);
    fireEvent.change(searchInput, { target: { value: 'DRILL' } });

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([url]) =>
          String(url).includes('/items?page=1&limit=8&q=DRILL&archived=false'),
        ),
      ).toBe(true);
    });

    const matchButton = await screen.findByText('Cordless Drill 18V');
    fireEvent.click(matchButton);

    await waitFor(() => {
      expect(screen.getByTestId('location-echo')).toHaveTextContent(
        '/inventory?q=SKU-DRILL-18&itemId=item-drill-1',
      );
    });
  });
});

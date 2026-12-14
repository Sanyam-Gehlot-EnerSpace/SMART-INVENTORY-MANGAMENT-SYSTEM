import { render, screen } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AppProviders } from './providers';
import { AppShell } from './shell';

describe('AppShell', () => {
  it('renders the admin shell header', () => {
    const testRouter = createMemoryRouter(
      [{ path: '/', element: <AppShell /> }],
      { initialEntries: ['/'] },
    );

    render(
      <AppProviders>
        <RouterProvider router={testRouter} />
      </AppProviders>,
    );

    expect(screen.getByText('Smart Inventory Admin')).toBeInTheDocument();
  });
});

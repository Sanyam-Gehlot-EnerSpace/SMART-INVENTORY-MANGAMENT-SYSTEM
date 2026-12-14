import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from './ErrorBoundary';

let failRender = true;

function Bomb() {
  if (failRender) {
    throw new Error('Test render failure');
  }
  return <div>Recovered content</div>;
}

describe('ErrorBoundary', () => {
  it('renders fallback UI on child crash and recovers on Try again', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    failRender = true;

    render(
      <ErrorBoundary
        onReset={() => {
          failRender = false;
        }}
      >
        <Bomb />
      </ErrorBoundary>,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Test render failure');

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(screen.getByText('Recovered content')).toBeInTheDocument();
    consoleSpy.mockRestore();
  });
});

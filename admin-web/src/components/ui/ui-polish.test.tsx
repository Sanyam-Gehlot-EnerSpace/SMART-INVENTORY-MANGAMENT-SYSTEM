import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Button, Skeleton, ToastProvider, useToast } from './index';

function ToastTrigger() {
  const { showToast } = useToast();
  return (
    <Button onClick={() => showToast('Inventory saved.', 'success')}>
      Trigger Toast
    </Button>
  );
}

describe('Shared UI design polish', () => {
  it('ToastProvider shows success feedback toast and allows dismissing it', () => {
    render(
      <ToastProvider>
        <ToastTrigger />
      </ToastProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Trigger Toast' }));
    expect(screen.getByRole('status')).toHaveTextContent('Inventory saved.');

    fireEvent.click(
      screen.getByRole('button', { name: 'Dismiss notification' }),
    );
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('Button preserves >=44px mobile touch target utility and Skeleton renders radius variants', () => {
    const { container } = render(
      <div>
        <Button size="sm">Compact Action</Button>
        <Skeleton data-testid="skel-card" />
        <Skeleton data-testid="skel-pill" variant="pill" />
      </div>,
    );

    expect(screen.getByRole('button', { name: 'Compact Action' }).className).toContain(
      'max-lg:min-h-[44px]',
    );
    expect(
      container.querySelector('[data-testid="skel-card"]')?.className,
    ).toContain('rounded-[var(--radius-card)]');
    expect(
      container.querySelector('[data-testid="skel-pill"]')?.className,
    ).toContain('rounded-[var(--radius-pill)]');
  });
});

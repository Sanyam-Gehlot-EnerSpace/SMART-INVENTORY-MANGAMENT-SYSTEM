import type { HTMLAttributes } from 'react';
import { cn } from './cn';

export function Skeleton({
  className,
  variant = 'card',
  ...props
}: HTMLAttributes<HTMLDivElement> & { variant?: 'card' | 'inner' | 'pill' }) {
  const radiusClass =
    variant === 'pill'
      ? 'rounded-[var(--radius-pill)]'
      : variant === 'inner'
        ? 'rounded-[var(--radius-inner)]'
        : 'rounded-[var(--radius-card)]';

  return (
    <div
      aria-hidden="true"
      className={cn(
        'animate-pulse bg-[var(--bg-muted)]',
        radiusClass,
        className,
      )}
      {...props}
    />
  );
}

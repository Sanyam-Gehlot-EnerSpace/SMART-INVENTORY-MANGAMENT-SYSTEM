import type { HTMLAttributes } from 'react';
import { cn } from './cn';

export type BadgeVariant =
  | 'healthy'
  | 'warning'
  | 'critical'
  | 'info'
  | 'neutral'
  | 'outline';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  dot?: boolean;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  healthy: 'bg-[var(--healthy-bg)] text-[var(--healthy)]',
  warning: 'bg-[var(--warning-bg)] text-[var(--warning)]',
  critical: 'bg-[var(--critical-bg)] text-[var(--critical)]',
  info: 'bg-[var(--info-bg)] text-[var(--info)]',
  neutral: 'bg-[var(--bg-muted)] text-[var(--text-secondary)]',
  outline:
    'border border-[var(--border-hairline)] bg-[var(--bg-card-raised)] text-[var(--text-secondary)]',
};

const DOT_CLASSES: Record<BadgeVariant, string> = {
  healthy: 'bg-[var(--healthy)]',
  warning: 'bg-[var(--warning)]',
  critical: 'bg-[var(--critical)]',
  info: 'bg-[var(--info)]',
  neutral: 'bg-[var(--text-tertiary)]',
  outline: 'bg-[var(--text-tertiary)]',
};

export function Badge({
  className,
  variant = 'neutral',
  dot = false,
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex min-h-6 items-center gap-1.5 rounded-[var(--radius-pill)] px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        VARIANT_CLASSES[variant],
        className,
      )}
      {...props}
    >
      {dot && (
        <span
          aria-hidden="true"
          className={cn('h-1.5 w-1.5 rounded-full shrink-0', DOT_CLASSES[variant])}
        />
      )}
      {children}
    </span>
  );
}

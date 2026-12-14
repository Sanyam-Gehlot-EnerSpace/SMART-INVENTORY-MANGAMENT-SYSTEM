import { forwardRef, type SelectHTMLAttributes } from 'react';
import { cn } from './cn';

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  hasError?: boolean;
  shape?: 'form' | 'pill';
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { className, hasError = false, shape = 'form', children, ...props },
  ref,
) {
  return (
    <select
      ref={ref}
      aria-invalid={hasError || undefined}
      className={cn(
        'flex h-11 w-full border bg-[var(--bg-card-raised)] px-3.5 py-2 text-[14px] text-[var(--text-primary)] shadow-[inset_0_1px_2px_rgba(20,30,60,0.04)] transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        shape === 'pill' ? 'rounded-[var(--radius-pill)]' : 'rounded-[var(--radius-inner)]',
        hasError
          ? 'border-[var(--critical)] ring-1 ring-[var(--critical)]'
          : 'border-[var(--border-hairline)] hover:border-[var(--text-tertiary)]',
        className,
      )}
      {...props}
    >
      {children}
    </select>
  );
});

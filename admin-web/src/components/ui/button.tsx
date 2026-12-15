import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { ArrowUpRight, Loader2 } from 'lucide-react';
import { cn } from './cn';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'icon' | 'danger' | 'outline';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  showArrow?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--ink-900)] text-[var(--text-on-ink)] hover:opacity-90 rounded-[var(--radius-pill)] shadow-[var(--shadow-card)]',
  secondary:
    'bg-[var(--bg-card-raised)] text-[var(--text-primary)] border border-[var(--border-hairline)] hover:bg-[var(--bg-muted)] rounded-[var(--radius-pill)] shadow-[var(--shadow-card)]',
  outline:
    'bg-transparent text-[var(--text-primary)] border border-[var(--border-hairline)] hover:bg-[var(--bg-muted)] rounded-[var(--radius-pill)]',
  ghost:
    'bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] rounded-[var(--radius-pill)]',
  icon:
    'bg-[var(--bg-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card-raised)] rounded-full',
  danger:
    'bg-[var(--critical-bg)] text-[var(--critical)] hover:opacity-90 rounded-[var(--radius-pill)]',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-8 max-lg:min-h-[44px] px-3.5 text-xs gap-1.5',
  md: 'h-10 max-lg:min-h-[44px] px-5 text-sm gap-2',
  lg: 'h-12 px-6 text-[15px] gap-2',
};

const ICON_SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-8 w-8 max-lg:h-11 max-lg:w-11 p-0',
  md: 'h-10 w-10 max-lg:h-11 max-lg:w-11 p-0',
  lg: 'h-12 w-12 p-0',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    className,
    variant = 'primary',
    size = 'md',
    loading = false,
    showArrow = false,
    disabled,
    type = 'button',
    children,
    ...props
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center font-medium transition-all duration-[var(--dur-fast)] ease-[var(--ease-soft)] active:scale-[0.97] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 whitespace-nowrap',
        VARIANT_CLASSES[variant],
        variant === 'icon' ? ICON_SIZE_CLASSES[size] : SIZE_CLASSES[size],
        className,
      )}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {children}
      {showArrow && !loading && (
        <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
      )}
    </button>
  );
});

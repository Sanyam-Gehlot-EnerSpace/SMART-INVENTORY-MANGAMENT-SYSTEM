import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { AlertCircle } from 'lucide-react';
import { cn } from './cn';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
  shape?: 'form' | 'pill';
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, hasError = false, shape = 'form', type = 'text', ...props },
  ref,
) {
  return (
    <input
      ref={ref}
      type={type}
      aria-invalid={hasError || undefined}
      className={cn(
        'flex h-11 w-full border bg-[var(--bg-card-raised)] px-4 py-2 text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] shadow-[inset_0_1px_2px_rgba(20,30,60,0.04)] transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        shape === 'pill' ? 'rounded-[var(--radius-pill)]' : 'rounded-[var(--radius-inner)]',
        hasError
          ? 'border-[var(--critical)] ring-1 ring-[var(--critical)] focus-visible:outline-[var(--critical)]'
          : 'border-[var(--border-hairline)] hover:border-[var(--text-tertiary)]',
        className,
      )}
      {...props}
    />
  );
});

export interface FormFieldProps {
  label: string;
  htmlFor?: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: (props: { id: string; describedBy?: string; hasError: boolean }) => ReactNode;
}

export function FormField({
  label,
  htmlFor,
  error,
  hint,
  required = false,
  children,
}: FormFieldProps) {
  const generatedId = useId();
  const id = htmlFor ?? generatedId;
  const errorId = error ? `${id}-error` : undefined;
  const hintId = hint ? `${id}-hint` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;

  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className="block pl-1 text-xs font-medium text-[var(--text-secondary)]"
      >
        {label}
        {required && (
          <span className="ml-0.5 text-[var(--critical)]" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children({ id, describedBy, hasError: Boolean(error) })}
      {hint && !error && (
        <p id={hintId} className="pl-1 text-xs text-[var(--text-tertiary)]">
          {hint}
        </p>
      )}
      {error && (
        <p
          id={errorId}
          role="alert"
          className="flex items-center gap-1.5 pl-1 text-xs text-[var(--critical)]"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

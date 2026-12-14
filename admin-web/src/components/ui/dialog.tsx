import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { ComponentPropsWithoutRef, ReactNode } from 'react';
import { cn } from './cn';

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

export function DialogContent({
  className,
  children,
  ...props
}: ComponentPropsWithoutRef<typeof DialogPrimitive.Content>) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[var(--ink-900)]/30 backdrop-blur-xs transition-opacity duration-[var(--dur-fast)]" />
      <DialogPrimitive.Content
        aria-describedby={undefined}
        className={cn(
          'fixed left-1/2 top-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-card-raised)] p-5 sm:p-6 text-[var(--text-primary)] shadow-[var(--shadow-float)] backdrop-blur-xl animate-[modalEnter_var(--dur-base)_var(--ease-soft)]',
          className,
        )}
        {...props}
      >
        {children}
        <DialogPrimitive.Close
          aria-label="Close"
          className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full bg-[var(--bg-muted)] text-[var(--text-secondary)] transition-all duration-[var(--dur-fast)] hover:text-[var(--text-primary)] active:scale-[0.97] cursor-pointer"
        >
          <X className="h-4 w-4" />
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

export function SheetContent({
  className,
  children,
  ...props
}: ComponentPropsWithoutRef<typeof DialogPrimitive.Content>) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[var(--ink-900)]/30 backdrop-blur-xs transition-opacity duration-[var(--dur-fast)]" />
      <DialogPrimitive.Content
        aria-describedby={undefined}
        className={cn(
          'fixed inset-y-3 right-3 z-50 flex w-[calc(100%-1.5rem)] max-w-[480px] flex-col rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 sm:p-6 text-[var(--text-primary)] shadow-[var(--shadow-float)] backdrop-blur-xl overflow-y-auto animate-[sheetEnter_var(--dur-base)_var(--ease-soft)]',
          className,
        )}
        {...props}
      >
        {children}
        <DialogPrimitive.Close
          aria-label="Close"
          className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full bg-[var(--bg-muted)] text-[var(--text-secondary)] transition-all duration-[var(--dur-fast)] hover:text-[var(--text-primary)] active:scale-[0.97] cursor-pointer"
        >
          <X className="h-4 w-4" />
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

export function DialogHeader({
  title,
  description,
}: {
  title: string;
  description?: ReactNode;
}) {
  return (
    <div className="mb-5 space-y-1 pr-12">
      <DialogPrimitive.Title className="text-[22px] leading-[28px] font-medium text-[var(--text-primary)]">
        {title}
      </DialogPrimitive.Title>
      {description && (
        <DialogPrimitive.Description className="text-[13px] leading-[18px] text-[var(--text-secondary)]">
          {description}
        </DialogPrimitive.Description>
      )}
    </div>
  );
}

import { cn } from './cn';

export interface MiniStockBarProps {
  available: number;
  reorderLevel?: number;
  segments?: number;
  className?: string;
}

export function MiniStockBar({
  available,
  reorderLevel,
  segments = 10,
  className,
}: MiniStockBarProps) {
  const target = reorderLevel && reorderLevel > 0 ? reorderLevel * 2 : Math.max(available, 1);
  const ratio = Math.max(0, Math.min(1, available / target));
  const filled = Math.round(ratio * segments);

  const fillColor =
    available <= 0
      ? 'bg-[var(--critical)]'
      : reorderLevel !== undefined && available <= reorderLevel
        ? 'bg-[var(--warning)]'
        : 'bg-[var(--healthy)]';

  return (
    <div
      className={cn('inline-flex items-center gap-[3px]', className)}
      aria-label={`Stock fill ${Math.round(ratio * 100)}%`}
    >
      {Array.from({ length: segments }).map((_, index) => (
        <span
          key={index}
          className={cn(
            'h-3.5 w-1.5 rounded-full transition-colors',
            index < filled ? fillColor : 'bg-[var(--bg-muted)]',
          )}
        />
      ))}
    </div>
  );
}

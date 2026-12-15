import { useEffect, useState } from 'react';
import { Command } from 'cmdk';
import { ArrowRight, Barcode, Package2, Search, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Skeleton } from '../../components/ui';
import { useSearchItems, type Item } from './inventory-api';

export function GlobalSearchDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const [rawQuery, setRawQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');

  useEffect(() => {
    if (!open) {
      setRawQuery('');
      setDebouncedQuery('');
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedQuery(rawQuery.trim());
    }, 150);
    return () => window.clearTimeout(timer);
  }, [open, rawQuery]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const trimmed = rawQuery.trim();
  const searchQuery = useSearchItems(debouncedQuery, open);
  const results = searchQuery.data?.data ?? [];

  if (!open) return null;

  const selectItem = (item: Item) => {
    onClose();
    navigate(
      `/inventory?q=${encodeURIComponent(item.sku)}&itemId=${encodeURIComponent(item.id)}`,
    );
  };

  const viewAllInInventory = () => {
    onClose();
    navigate(trimmed ? `/inventory?q=${encodeURIComponent(trimmed)}` : '/inventory');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-4 pt-16 backdrop-blur-sm sm:pt-24"
      role="dialog"
      aria-modal="true"
      aria-label="Global search for items and SKUs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-card-raised)] shadow-[var(--shadow-float)]">
        <Command shouldFilter={false} label="Search items and SKUs">
          <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
            <Search
              className="h-4 w-4 shrink-0 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <Command.Input
              autoFocus
              value={rawQuery}
              onValueChange={setRawQuery}
              placeholder="Search items by name, SKU, or barcode..."
              aria-label="Search items by name, SKU, or barcode"
              className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            <button
              type="button"
              onClick={onClose}
              aria-label="Close global search"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <Command.List className="max-h-96 overflow-y-auto p-2">
            {!trimmed ? (
              <div className="px-3 py-6 text-center text-xs text-[var(--text-secondary)]">
                Type an item name, SKU, or barcode to jump straight to its stock details.
              </div>
            ) : searchQuery.isLoading || debouncedQuery !== trimmed ? (
              <div className="space-y-2 p-2" aria-label="Searching items">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : searchQuery.isError ? (
              <div className="px-3 py-6 text-center text-xs text-[var(--danger)]">
                Unable to search items right now. Try again shortly.
              </div>
            ) : results.length === 0 ? (
              <Command.Empty className="px-3 py-6 text-center text-xs text-[var(--text-secondary)]">
                No items match &ldquo;{trimmed}&rdquo;.
              </Command.Empty>
            ) : (
              <Command.Group
                heading="Matching items"
                className="px-1 py-1 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]"
              >
                {results.map((item) => (
                  <Command.Item
                    key={item.id}
                    value={`${item.name} ${item.sku} ${item.barcode ?? ''}`}
                    onSelect={() => selectItem(item)}
                    className="mt-1 flex cursor-pointer items-center justify-between gap-3 rounded-[var(--radius-md)] px-3 py-2.5 text-left text-[var(--text-primary)] aria-selected:bg-[var(--bg-muted)]"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--bg-muted)] text-[var(--text-secondary)]">
                        <Package2 className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                          {item.name}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                          <span className="font-mono">{item.sku}</span>
                          {item.barcode && (
                            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--text-muted)]">
                              <Barcode className="h-3 w-3" aria-hidden="true" />
                              {item.barcode}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <ArrowRight
                      className="h-4 w-4 shrink-0 text-[var(--text-muted)]"
                      aria-hidden="true"
                    />
                  </Command.Item>
                ))}
              </Command.Group>
            )}

            {trimmed && (
              <div className="mt-1 border-t border-[var(--border-subtle)] pt-1">
                <Command.Item
                  value={`search-all-${trimmed}`}
                  onSelect={viewAllInInventory}
                  className="flex cursor-pointer items-center justify-between rounded-[var(--radius-md)] px-3 py-2 text-xs font-medium text-[var(--accent)] aria-selected:bg-[var(--bg-muted)]"
                >
                  <span>Search full inventory for &ldquo;{trimmed}&rdquo;</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Command.Item>
              </div>
            )}
          </Command.List>
        </Command>
      </div>
    </div>
  );
}

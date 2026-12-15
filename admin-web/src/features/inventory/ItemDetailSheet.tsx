import { useState } from 'react';
import { Archive, ArchiveRestore, Pencil, Printer } from 'lucide-react';
import { isApiError } from '../../api/errors';
import {
  Badge,
  Button,
  cn,
  DialogHeader,
  EmptyState,
  ErrorState,
  MiniStockBar,
  Skeleton,
  type BadgeVariant,
} from '../../components/ui';
import { useAuth } from '../auth';
import type { Brand, Category, Location, Unit } from '../warehouses';
import {
  useItemMovements,
  useStock,
  useUpdateItem,
  type Item,
  type StockHealth,
} from './inventory-api';

type SheetTab = 'overview' | 'locations' | 'movements';

const HEALTH_VARIANT: Record<StockHealth, BadgeVariant> = {
  HEALTHY: 'healthy',
  LOW: 'warning',
  OUT: 'critical',
};

export function ItemDetailSheet({
  item,
  categories,
  brands,
  units,
  locations,
  onEdit,
  onPrintLabel,
  onClose,
}: {
  item: Item;
  categories: Category[];
  brands: Brand[];
  units: Unit[];
  locations: Location[];
  onEdit: (item: Item) => void;
  onPrintLabel?: (item: Item) => void;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const [tab, setTab] = useState<SheetTab>('overview');
  const updateItem = useUpdateItem();

  const stockQuery = useStock({ itemId: item.id });
  const movementsQuery = useItemMovements(tab === 'movements' ? item.id : null);

  const canEdit = user?.role === 'ADMIN' || user?.permissions.editItems;
  const canPrintLabels = user?.role === 'ADMIN' || user?.permissions.printLabels;
  const canViewCost = user?.permissions.viewCost;

  const categoryName = categories.find((c) => c.id === item.categoryId)?.name ?? '—';
  const brandName = item.brandId
    ? (brands.find((b) => b.id === item.brandId)?.name ?? '—')
    : '—';
  const unit = units.find((u) => u.id === item.unitId);
  const locationById = new Map(locations.map((l) => [l.id, l.name]));

  const stockLevels = stockQuery.data?.data ?? [];
  const totalOnHand = stockLevels.reduce((acc, s) => acc + s.onHand, 0);
  const totalAvailable = stockLevels.reduce((acc, s) => acc + s.available, 0);
  const totalReserved = stockLevels.reduce((acc, s) => acc + s.reserved, 0);

  const handleToggleArchive = async () => {
    await updateItem.mutateAsync({
      id: item.id,
      input: { archived: !item.archived },
    });
    onClose();
  };

  return (
    <div className="space-y-5">
      <DialogHeader
        title={item.name}
        description={
          <span className="inline-flex flex-wrap items-center gap-2 pt-1">
            <span className="font-mono text-xs text-[var(--text-secondary)]">
              {item.sku}
            </span>
            {item.barcode && (
              <span className="font-mono text-xs text-[var(--text-tertiary)]">
                · {item.barcode}
              </span>
            )}
            <Badge variant={item.archived ? 'neutral' : 'healthy'} dot>
              {item.archived ? 'Archived' : 'Active'}
            </Badge>
          </span>
        }
      />

      {(canEdit || (canPrintLabels && onPrintLabel)) && (
        <div className="flex flex-wrap gap-2">
          {canEdit && (
            <>
              <Button variant="secondary" size="sm" onClick={() => onEdit(item)}>
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                Edit Item
              </Button>
              <Button
                variant="ghost"
                size="sm"
                loading={updateItem.isPending}
                onClick={() => void handleToggleArchive()}
              >
                {item.archived ? (
                  <>
                    <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
                    Restore
                  </>
                ) : (
                  <>
                    <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                    Archive
                  </>
                )}
              </Button>
            </>
          )}
          {canPrintLabels && onPrintLabel && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onPrintLabel(item)}
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              Print Label
            </Button>
          )}
        </div>
      )}

      {/* Pill Tabs */}
      <div
        role="tablist"
        aria-label="Item details"
        className="inline-flex rounded-[var(--radius-pill)] bg-[var(--bg-muted)] p-1"
      >
        {(
          [
            ['overview', 'Overview'],
            ['locations', 'Stock by Location'],
            ['movements', 'Movements'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cn(
              'h-8 rounded-[var(--radius-pill)] px-3 text-xs font-medium transition-colors cursor-pointer',
              tab === id
                ? 'bg-[var(--bg-card-raised)] text-[var(--text-primary)] shadow-[var(--shadow-card)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="space-y-4">
          {item.imageUrl && (
            <div className="overflow-hidden rounded-[var(--radius-inner)] border border-[var(--border-hairline)] bg-[var(--bg-card-raised)]">
              <img
                src={item.imageUrl}
                alt={item.name}
                width={640}
                height={176}
                loading="lazy"
                className="h-44 w-full object-cover"
              />
            </div>
          )}
          <div className="rounded-[var(--radius-inner)] border border-[var(--border-hairline)] bg-[var(--bg-card-raised)] p-4">
            <p className="text-xs text-[var(--text-secondary)]">Total On-Hand</p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-[48px] leading-[52px] font-light tracking-[-0.02em] tabular-nums">
                {stockQuery.isLoading ? '—' : totalOnHand}
              </span>
              {unit && (
                <span className="text-sm text-[var(--text-tertiary)]">{unit.symbol}</span>
              )}
            </div>
            <div className="mt-3 flex gap-4 text-xs text-[var(--text-secondary)]">
              <span>Available: {totalAvailable}</span>
              <span>Reserved: {totalReserved}</span>
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-3 rounded-[var(--radius-inner)] border border-[var(--border-hairline)] bg-[var(--bg-card-raised)] p-4 text-sm">
            <div>
              <dt className="text-xs text-[var(--text-tertiary)]">Category</dt>
              <dd className="mt-0.5 font-medium">{categoryName}</dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--text-tertiary)]">Brand</dt>
              <dd className="mt-0.5 font-medium">{brandName}</dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--text-tertiary)]">Unit</dt>
              <dd className="mt-0.5 font-medium">
                {unit ? `${unit.name} (${unit.symbol})` : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--text-tertiary)]">Selling Price</dt>
              <dd className="mt-0.5 font-mono font-medium">
                {item.sellingPrice ?? '—'}
              </dd>
            </div>
            {canViewCost && (
              <div>
                <dt className="text-xs text-[var(--text-tertiary)]">Cost Price</dt>
                <dd className="mt-0.5 font-mono font-medium">
                  {item.costPrice ?? '—'}
                </dd>
              </div>
            )}
          </dl>
        </div>
      )}

      {tab === 'locations' && (
        <div className="space-y-3">
          {stockQuery.isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : stockQuery.isError ? (
            <ErrorState
              message={
                isApiError(stockQuery.error)
                  ? stockQuery.error.message
                  : 'Unable to load stock levels.'
              }
              onRetry={() => void stockQuery.refetch()}
            />
          ) : stockLevels.length === 0 ? (
            <EmptyState
              title="No stock recorded"
              description="Post opening stock or a stock-in movement to see location balances."
            />
          ) : (
            stockLevels.map((lvl) => (
              <div
                key={`${lvl.locationId}-${lvl.binId ?? 'none'}`}
                className="rounded-[var(--radius-inner)] border border-[var(--border-hairline)] bg-[var(--bg-card-raised)] p-4 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium">
                      {locationById.get(lvl.locationId) ?? lvl.locationId}
                    </p>
                    {lvl.binCode && (
                      <p className="font-mono text-xs text-[var(--text-tertiary)]">
                        Bin {lvl.binCode}
                      </p>
                    )}
                  </div>
                  <Badge variant={HEALTH_VARIANT[lvl.health]} dot>
                    {lvl.health}
                  </Badge>
                </div>
                <MiniStockBar available={lvl.available} reorderLevel={lvl.reorderLevel} />
                <div className="flex flex-wrap gap-3 font-mono text-xs text-[var(--text-secondary)]">
                  <span>On-hand: {lvl.onHand}</span>
                  <span>Avail: {lvl.available}</span>
                  <span>Res: {lvl.reserved}</span>
                  {lvl.reorderLevel !== undefined && (
                    <span>Reorder: {lvl.reorderLevel}</span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'movements' && (
        <div className="space-y-2">
          {movementsQuery.isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : movementsQuery.isError ? (
            <ErrorState
              message={
                isApiError(movementsQuery.error)
                  ? movementsQuery.error.message
                  : 'Unable to load movements.'
              }
              onRetry={() => void movementsQuery.refetch()}
            />
          ) : (movementsQuery.data?.data ?? []).length === 0 ? (
            <EmptyState
              title="No movements yet"
              description="Stock movements for this item will appear here."
            />
          ) : (
            (movementsQuery.data?.data ?? []).map((mov) => (
              <div
                key={mov.id}
                className="flex items-center justify-between rounded-[var(--radius-inner)] border border-[var(--border-hairline)] bg-[var(--bg-card-raised)] px-4 py-3 text-xs"
              >
                <div>
                  <Badge variant="neutral">{mov.type}</Badge>
                  <p className="mt-1 text-[var(--text-secondary)]">
                    {new Date(mov.createdAt).toLocaleString()}
                  </p>
                </div>
                <span className="font-mono text-sm font-medium tabular-nums">
                  {mov.qty}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

import { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  History,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { useIdempotencyKey } from '../../api/use-idempotency-key';
import { isApiError } from '../../api/errors';
import {
  Badge,
  Button,
  Card,
  Dialog,
  DialogContent,
  DialogHeader,
  EmptyState,
  ErrorState,
  FormField,
  Input,
  Pagination,
  Select,
  SheetContent,
  Skeleton,
  type BadgeVariant,
} from '../../components/ui';
import { useAuth } from '../auth';
import { useItems } from '../inventory/inventory-api';
import { useLocations } from '../warehouses';
import {
  useMovements,
  useReverseMovement,
  type Movement,
  type MovementType,
} from './movements-api';
import {
  StockOperationSheet,
  type StockOperationMode,
} from './StockOperationSheet';

const MOVEMENT_TYPES: MovementType[] = [
  'OPENING',
  'STOCK_IN',
  'STOCK_OUT',
  'TRANSFER_IN',
  'TRANSFER_OUT',
  'ADJUSTMENT',
  'BIN_MOVE',
  'DAMAGE',
  'WRITE_OFF',
  'REVERSAL',
];

const MOVEMENT_VARIANT: Record<MovementType, BadgeVariant> = {
  OPENING: 'healthy',
  STOCK_IN: 'healthy',
  TRANSFER_IN: 'healthy',
  STOCK_OUT: 'info',
  TRANSFER_OUT: 'info',
  ADJUSTMENT: 'warning',
  BIN_MOVE: 'warning',
  DAMAGE: 'critical',
  WRITE_OFF: 'critical',
  REVERSAL: 'critical',
};

function groupByDay(movements: Movement[]): Array<{ day: string; items: Movement[] }> {
  const groups = new Map<string, Movement[]>();
  for (const m of movements) {
    const day = new Date(m.createdAt).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
    const list = groups.get(day) ?? [];
    list.push(m);
    groups.set(day, list);
  }
  return Array.from(groups.entries()).map(([day, items]) => ({ day, items }));
}

export function MovementsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const canDirectAdjust =
    isAdmin || Boolean(user?.permissions.approveSmallAdjustments);

  const [search, setSearch] = useState('');
  const [locationId, setLocationId] = useState('');
  const [type, setType] = useState<MovementType | ''>('');
  const [page, setPage] = useState(1);

  const [operationMode, setOperationMode] = useState<StockOperationMode | null>(null);
  const [reversing, setReversing] = useState<Movement | null>(null);
  const [reverseNote, setReverseNote] = useState('');
  const [reverseError, setReverseError] = useState<string | null>(null);
  const reverseKey = useIdempotencyKey(
    JSON.stringify({ id: reversing?.id ?? '', reverseNote }),
  );

  const movementsQuery = useMovements({
    q: search || undefined,
    locationId: locationId || undefined,
    type,
    page,
  });
  const reverseMovement = useReverseMovement();
  const { data: locationsData } = useLocations();
  const { data: itemsData } = useItems({ archived: false });

  const locations = locationsData?.data ?? [];
  const items = itemsData?.data ?? [];
  const locationById = new Map(locations.map((l) => [l.id, l.name]));

  const openReverse = (m: Movement) => {
    setReversing(m);
    setReverseNote('');
    setReverseError(null);
    reverseKey.resetKey();
  };

  const handleReverse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reversing) return;
    setReverseError(null);
    if (!reverseNote.trim()) {
      setReverseError('Please enter a reason for reversing this movement.');
      return;
    }
    try {
      await reverseMovement.mutateAsync({
        id: reversing.id,
        note: reverseNote.trim(),
        idempotencyKey: reverseKey.getKey(),
      });
      reverseKey.resetKey();
      setReversing(null);
    } catch (err) {
      if (isApiError(err)) {
        reverseKey.markServerRejected();
        setReverseError(err.message);
      } else {
        setReverseError('Unable to reverse movement. You can safely retry.');
      }
    }
  };

  const movements = movementsQuery.data?.data ?? [];
  const grouped = groupByDay(movements);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[28px] leading-[34px] font-medium tracking-tight text-[var(--text-primary)]">
            Stock Movements
          </h1>
          <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
            Audit ledger of receipts, issues, adjustments, transfers, and reversals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <Button variant="secondary" onClick={() => setOperationMode('opening')}>
              Opening Stock
            </Button>
          )}
          <Button variant="secondary" onClick={() => setOperationMode('in')}>
            <ArrowDownLeft className="h-4 w-4 text-[var(--healthy)]" aria-hidden="true" />
            Stock In
          </Button>
          <Button variant="secondary" onClick={() => setOperationMode('out')}>
            <ArrowUpRight className="h-4 w-4 text-[var(--info)]" aria-hidden="true" />
            Stock Out
          </Button>
          {canDirectAdjust && (
            <Button onClick={() => setOperationMode('adjust')} showArrow>
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              Direct Adjust
            </Button>
          )}
        </div>
      </div>

      {/* Pill Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="w-full sm:w-64">
          <Input
            shape="pill"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search item, user, note..."
            aria-label="Search movements"
          />
        </div>

        <div className="w-full sm:w-44">
          <Select
            shape="pill"
            aria-label="Filter by location"
            value={locationId}
            onChange={(e) => setLocationId(e.target.value)}
          >
            <option value="">All Locations</option>
            {locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </Select>
        </div>

        <div className="w-full sm:w-44">
          <Select
            shape="pill"
            aria-label="Filter by movement type"
            value={type}
            onChange={(e) => setType(e.target.value as MovementType | '')}
          >
            <option value="">All Types</option>
            {MOVEMENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {movementsQuery.isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full" />
          ))}
        </div>
      ) : movementsQuery.isError ? (
        <ErrorState
          message={
            isApiError(movementsQuery.error)
              ? movementsQuery.error.message
              : 'Unable to load movements.'
          }
          onRetry={() => void movementsQuery.refetch()}
        />
      ) : grouped.length === 0 ? (
        <EmptyState
          title="No movements recorded"
          description="Post a stock in, stock out, or adjustment to start the ledger."
          icon={<History className="h-5 w-5" aria-hidden="true" />}
        />
      ) : (
        <div className="space-y-6">
          {grouped.map((group) => (
            <section key={group.day} className="space-y-2.5">
              <h2 className="pl-1 text-xs font-medium uppercase tracking-wider text-[var(--text-tertiary)]">
                {group.day}
              </h2>
              <Card className="divide-y divide-[var(--border-hairline)] overflow-hidden">
                {group.items.map((mov) => (
                  <div
                    key={mov.id}
                    className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-[var(--bg-card-raised)]"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={MOVEMENT_VARIANT[mov.type]} dot>
                          {mov.type}
                        </Badge>
                        <span className="font-medium text-[var(--text-primary)]">
                          {mov.itemName}
                        </span>
                        <span className="text-xs text-[var(--text-secondary)]">
                          · {locationById.get(mov.locationId) ?? mov.locationId}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--text-secondary)]">
                        By {mov.userName} ·{' '}
                        {new Date(mov.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                        {mov.reasonCode ? ` · ${mov.reasonCode}` : ''}
                        {mov.note ? ` — ${mov.note}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <span
                        className={`font-mono text-base font-medium tabular-nums ${
                          mov.qty >= 0 ? 'text-[var(--healthy)]' : 'text-[var(--critical)]'
                        }`}
                      >
                        {mov.qty > 0 ? `+${mov.qty}` : mov.qty}
                      </span>

                      {isAdmin && mov.type !== 'REVERSAL' && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openReverse(mov)}
                          aria-label={`Reverse movement for ${mov.itemName}`}
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          Reverse
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </Card>
            </section>
          ))}
        </div>
      )}

      {movementsQuery.data?.meta && (
        <Pagination
          page={movementsQuery.data.meta.page}
          limit={movementsQuery.data.meta.limit}
          total={movementsQuery.data.meta.total}
          onPageChange={setPage}
        />
      )}

      {/* Stock In / Out / Adjust Sheet */}
      <Dialog
        open={Boolean(operationMode)}
        onOpenChange={(open) => {
          if (!open) setOperationMode(null);
        }}
      >
        <SheetContent>
          {operationMode && (
            <StockOperationSheet
              initialMode={operationMode}
              locations={locations}
              items={items}
              onClose={() => setOperationMode(null)}
            />
          )}
        </SheetContent>
      </Dialog>

      {/* Reverse Movement Dialog */}
      <Dialog
        open={Boolean(reversing)}
        onOpenChange={(open) => {
          if (!open) setReversing(null);
        }}
      >
        <DialogContent>
          <DialogHeader
            title="Reverse Movement"
            description={
              reversing
                ? `Create a counter-movement for ${reversing.itemName} (${reversing.qty}).`
                : undefined
            }
          />
          <form onSubmit={(e) => void handleReverse(e)} className="space-y-4">
            {reverseError && (
              <div
                role="alert"
                className="rounded-[var(--radius-inner)] bg-[var(--critical-bg)] px-4 py-2.5 text-xs text-[var(--critical)]"
              >
                {reverseError}
              </div>
            )}
            <FormField label="Reversal reason" required>
              {({ id }) => (
                <Input
                  id={id}
                  value={reverseNote}
                  onChange={(e) => setReverseNote(e.target.value)}
                  placeholder="Wrong SKU scanned during receipt"
                />
              )}
            </FormField>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={() => setReversing(null)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="danger"
                loading={reverseMovement.isPending}
              >
                Confirm Reversal
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

import { useState } from 'react';
import { ArrowLeftRight, Plus } from 'lucide-react';
import { isApiError } from '../../api/errors';
import {
  Badge,
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorState,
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
import { TransferDetailSheet } from './TransferDetailSheet';
import { TransferFormSheet } from './TransferFormSheet';
import {
  useTransfers,
  type Transfer,
  type TransferStatus,
} from './transfers-api';

const STATUSES: TransferStatus[] = [
  'PENDING_APPROVAL',
  'IN_TRANSIT',
  'RECEIVED',
  'MISMATCH',
  'REJECTED',
  'CANCELLED',
];

const STATUS_VARIANT: Record<TransferStatus, BadgeVariant> = {
  PENDING_APPROVAL: 'warning',
  IN_TRANSIT: 'info',
  RECEIVED: 'healthy',
  MISMATCH: 'critical',
  REJECTED: 'critical',
  CANCELLED: 'neutral',
};

export function TransfersPage() {
  const { user } = useAuth();
  const canCreate = user?.role === 'ADMIN' || user?.permissions.createTransfers;

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<TransferStatus | ''>('');
  const [locationId, setLocationId] = useState('');
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [selectedTransfer, setSelectedTransfer] = useState<Transfer | null>(null);

  const transfersQuery = useTransfers({
    q: search || undefined,
    status,
    locationId: locationId || undefined,
    page,
  });
  const { data: locationsData } = useLocations();
  const { data: itemsData } = useItems({ archived: false });

  const locations = locationsData?.data ?? [];
  const items = itemsData?.data ?? [];
  const locationById = new Map(locations.map((l) => [l.id, l.name]));
  const transfers = transfersQuery.data?.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[28px] leading-[34px] font-medium tracking-tight text-[var(--text-primary)]">
            Transfers
          </h1>
          <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
            Track inter-warehouse transfers, approvals, receipts, and mismatch resolution.
          </p>
        </div>

        {canCreate && (
          <Button onClick={() => setCreateOpen(true)} showArrow>
            <Plus className="h-4 w-4" aria-hidden="true" />
            New Transfer
          </Button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="w-full sm:w-64">
          <Input
            shape="pill"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search transfer number..."
            aria-label="Search transfers"
          />
        </div>

        <div className="w-full sm:w-48">
          <Select
            shape="pill"
            aria-label="Filter by status"
            value={status}
            onChange={(e) => setStatus(e.target.value as TransferStatus | '')}
          >
            <option value="">All Statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Select>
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
      </div>

      {transfersQuery.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : transfersQuery.isError ? (
        <ErrorState
          message={
            isApiError(transfersQuery.error)
              ? transfersQuery.error.message
              : 'Unable to load transfers.'
          }
          onRetry={() => void transfersQuery.refetch()}
        />
      ) : transfers.length === 0 ? (
        <EmptyState
          title="No transfers found"
          description="Create a transfer to move stock between warehouses or stores."
          icon={<ArrowLeftRight className="h-5 w-5" aria-hidden="true" />}
          action={
            canCreate ? (
              <Button onClick={() => setCreateOpen(true)} showArrow>
                New Transfer
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--border-hairline)] text-xs font-medium text-[var(--text-secondary)]">
                <tr>
                  <th className="px-6 py-3.5">Transfer #</th>
                  <th className="px-4 py-3.5">Route</th>
                  <th className="px-4 py-3.5 text-right">Lines</th>
                  <th className="px-4 py-3.5">Created By</th>
                  <th className="px-6 py-3.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {transfers.map((tr) => (
                  <tr
                    key={tr.id}
                    onClick={() => setSelectedTransfer(tr)}
                    className="h-14 cursor-pointer transition-colors hover:bg-[var(--bg-card-raised)]"
                  >
                    <td className="px-6 font-mono text-xs font-medium text-[var(--text-primary)]">
                      {tr.number}
                    </td>
                    <td className="px-4 text-[var(--text-primary)]">
                      {locationById.get(tr.fromLocationId) ?? tr.fromLocationId} →{' '}
                      {locationById.get(tr.toLocationId) ?? tr.toLocationId}
                    </td>
                    <td className="px-4 text-right font-mono tabular-nums">
                      {tr.lines.length}
                    </td>
                    <td className="px-4 text-xs text-[var(--text-secondary)]">
                      {tr.createdBy.name}
                    </td>
                    <td className="px-6">
                      <Badge variant={STATUS_VARIANT[tr.status]} dot>
                        {tr.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {transfersQuery.data?.meta && (
        <Pagination
          page={transfersQuery.data.meta.page}
          limit={transfersQuery.data.meta.limit}
          total={transfersQuery.data.meta.total}
          onPageChange={setPage}
        />
      )}

      {/* Create Transfer Sheet */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <SheetContent>
          {createOpen && (
            <TransferFormSheet
              locations={locations}
              items={items}
              onClose={() => setCreateOpen(false)}
            />
          )}
        </SheetContent>
      </Dialog>

      {/* Transfer Detail / Decision / Receive / Resolve Sheet */}
      <Dialog
        open={Boolean(selectedTransfer)}
        onOpenChange={(open) => {
          if (!open) setSelectedTransfer(null);
        }}
      >
        <SheetContent>
          {selectedTransfer && (
            <TransferDetailSheet
              transfer={selectedTransfer}
              locations={locations}
              onClose={() => setSelectedTransfer(null)}
            />
          )}
        </SheetContent>
      </Dialog>
    </div>
  );
}

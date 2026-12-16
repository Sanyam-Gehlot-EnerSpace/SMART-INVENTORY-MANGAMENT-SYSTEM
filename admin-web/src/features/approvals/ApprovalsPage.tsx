import { useState } from 'react';
import { Check, CheckSquare } from 'lucide-react';
import { createIdempotencyKey } from '../../api/client';
import { isApiError } from '../../api/errors';
import {
  Badge,
  Button,
  Card,
  CardContent,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  Pagination,
  Select,
  SheetContent,
  Skeleton,
  useToast,
  type BadgeVariant,
} from '../../components/ui';
import { useLocations } from '../warehouses';
import { TransferDetailSheet } from '../transfers/TransferDetailSheet';
import { useTransfers, type Transfer } from '../transfers/transfers-api';
import { ApprovalDetailSheet } from './ApprovalDetailSheet';
import {
  useDecideRequest,
  useRequests,
  type ApprovalRequest,
  type RequestStatus,
  type RequestType,
} from './approvals-api';

const STATUSES: RequestStatus[] = [
  'PENDING',
  'APPROVED',
  'REJECTED',
  'SENT_BACK',
  'CANCELLED',
];

const TYPES: RequestType[] = [
  'ADJUSTMENT',
  'DAMAGE',
  'EXPIRED',
  'WRITE_OFF',
  'NEW_ITEM',
];

const STATUS_VARIANT: Record<RequestStatus, BadgeVariant> = {
  PENDING: 'warning',
  APPROVED: 'healthy',
  REJECTED: 'critical',
  SENT_BACK: 'info',
  CANCELLED: 'neutral',
};

export function ApprovalsPage() {
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<RequestStatus | ''>('PENDING');
  const [type, setType] = useState<RequestType | ''>('');
  const [page, setPage] = useState(1);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [activeRequest, setActiveRequest] = useState<ApprovalRequest | null>(null);
  const [activeTransfer, setActiveTransfer] = useState<Transfer | null>(null);

  const requestsQuery = useRequests({
    q: search || undefined,
    status,
    type,
    page,
  });
  const pendingTransfersQuery = useTransfers({
    status: 'PENDING_APPROVAL',
    q: search || undefined,
    page: 1,
  });
  const decideRequest = useDecideRequest();
  const { data: locationsData } = useLocations();

  const locations = locationsData?.data ?? [];
  const locationById = new Map(locations.map((l) => [l.id, l.name]));
  const requests = requestsQuery.data?.data ?? [];
  const pendingRequests = requests.filter((r) => r.status === 'PENDING');
  const pendingTransfers = pendingTransfersQuery.data?.data ?? [];

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleBulkApprove = async () => {
    if (selectedIds.size === 0) return;
    setBulkBusy(true);
    setBulkError(null);

    try {
      // One API call per selected request per 02_ADMIN_WEB_UGAM.md
      for (const id of Array.from(selectedIds)) {
        await decideRequest.mutateAsync({
          id,
          input: { decision: 'APPROVE' },
          idempotencyKey: createIdempotencyKey(),
        });
        setSelectedIds((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
      }
      showToast('Selected requests approved.', 'success');
    } catch (err) {
      setBulkError(
        isApiError(err)
          ? err.message
          : 'One or more approvals failed. Please review remaining items.',
      );
    } finally {
      setBulkBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[28px] leading-[34px] font-medium tracking-tight text-[var(--text-primary)]">
              Approvals Inbox
            </h1>
            <Badge variant="warning" className="font-mono">
              {pendingRequests.length} pending
            </Badge>
          </div>
          <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
            Review staff adjustment, damage, write-off, and new-item requests.
          </p>
        </div>

        {selectedIds.size > 0 && (
          <Button onClick={() => void handleBulkApprove()} loading={bulkBusy} showArrow>
            <Check className="h-4 w-4" aria-hidden="true" />
            Bulk Approve ({selectedIds.size})
          </Button>
        )}
      </div>

      {bulkError && (
        <div
          role="alert"
          className="rounded-[var(--radius-inner)] bg-[var(--critical-bg)] px-4 py-3 text-xs text-[var(--critical)]"
        >
          {bulkError}
        </div>
      )}

      {requestsQuery.data?.meta && (
        <Pagination
          page={requestsQuery.data.meta.page}
          limit={requestsQuery.data.meta.limit}
          total={requestsQuery.data.meta.total}
          onPageChange={setPage}
        />
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="w-full sm:w-64">
          <Input
            shape="pill"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search requester, reason, note..."
            aria-label="Search approvals"
          />
        </div>

        <div className="w-full sm:w-44">
          <Select
            shape="pill"
            aria-label="Filter by status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as RequestStatus | '');
              setSelectedIds(new Set());
            }}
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
            aria-label="Filter by request type"
            value={type}
            onChange={(e) => setType(e.target.value as RequestType | '')}
          >
            <option value="">All Types</option>
            {TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {pendingTransfers.length > 0 && (
        <section className="space-y-3" aria-label="Pending transfer approvals">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Transfer Approvals
            </h2>
            <Badge variant="warning" className="font-mono">
              {pendingTransfers.length} pending
            </Badge>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {pendingTransfers.map((tr) => (
              <Card
                key={tr.id}
                className="flex flex-col justify-between transition-colors hover:bg-[var(--bg-card-raised)]"
              >
                <CardContent className="space-y-3 pt-5">
                  <div className="flex items-start justify-between gap-2">
                    <Badge variant="info" className="font-mono">
                      {tr.number}
                    </Badge>
                    <Badge variant="warning" dot>
                      {tr.status}
                    </Badge>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-[var(--text-primary)]">
                      {locationById.get(tr.fromLocationId) ?? tr.fromLocationId} →{' '}
                      {locationById.get(tr.toLocationId) ?? tr.toLocationId}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Requested by {tr.createdBy.name} · {tr.lines.length} line(s)
                    </p>
                  </div>
                  <div className="pt-1">
                    <Button
                      variant="secondary"
                      size="sm"
                      className="w-full"
                      onClick={() => setActiveTransfer(tr)}
                    >
                      Review Transfer
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      )}

      {requestsQuery.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-44 w-full" />
          ))}
        </div>
      ) : requestsQuery.isError ? (
        <ErrorState
          message={
            isApiError(requestsQuery.error)
              ? requestsQuery.error.message
              : 'Unable to load approvals.'
          }
          onRetry={() => void requestsQuery.refetch()}
        />
      ) : requests.length === 0 ? (
        <EmptyState
          title="Inbox is clear"
          description="No requests match your active filters."
          icon={<CheckSquare className="h-5 w-5" aria-hidden="true" />}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {requests.map((req) => {
            const isPending = req.status === 'PENDING';
            const isSelected = selectedIds.has(req.id);

            return (
              <Card
                key={req.id}
                className="flex flex-col justify-between transition-colors hover:bg-[var(--bg-card-raised)]"
              >
                <CardContent className="space-y-3 pt-5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {isPending && (
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelect(req.id)}
                          aria-label={`Select request ${req.id}`}
                          className="h-5 w-5 rounded accent-[var(--brand-500)] cursor-pointer"
                        />
                      )}
                      <Badge variant="info">{req.type}</Badge>
                    </div>
                    <Badge variant={STATUS_VARIANT[req.status]} dot>
                      {req.status}
                    </Badge>
                  </div>

                  <div>
                    <p className="text-sm font-medium text-[var(--text-primary)]">
                      {req.requestedBy.name}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {locationById.get(req.locationId) ?? req.locationId}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-3 font-mono text-xs text-[var(--text-secondary)]">
                    {req.qtyDelta !== undefined && (
                      <span>
                        Delta:{' '}
                        <strong className="text-[var(--text-primary)]">
                          {req.qtyDelta}
                        </strong>
                      </span>
                    )}
                    {req.systemQty !== undefined && (
                      <span>System: {req.systemQty}</span>
                    )}
                  </div>

                  {req.note && (
                    <p className="line-clamp-2 text-xs text-[var(--text-secondary)]">
                      {req.note}
                    </p>
                  )}

                  <div className="pt-1">
                    <Button
                      variant="secondary"
                      size="sm"
                      className="w-full"
                      onClick={() => setActiveRequest(req)}
                    >
                      Review Request
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {requestsQuery.data?.meta && (
        <Pagination
          page={requestsQuery.data.meta.page}
          limit={requestsQuery.data.meta.limit}
          total={requestsQuery.data.meta.total}
          onPageChange={setPage}
        />
      )}

      <Dialog
        open={Boolean(activeRequest)}
        onOpenChange={(open) => {
          if (!open) setActiveRequest(null);
        }}
      >
        <SheetContent>
          {activeRequest && (
            <ApprovalDetailSheet
              request={activeRequest}
              locations={locations}
              onClose={() => setActiveRequest(null)}
            />
          )}
        </SheetContent>
      </Dialog>

      <Dialog
        open={Boolean(activeTransfer)}
        onOpenChange={(open) => {
          if (!open) setActiveTransfer(null);
        }}
      >
        <SheetContent>
          {activeTransfer && (
            <TransferDetailSheet
              transfer={activeTransfer}
              locations={locations}
              onClose={() => setActiveTransfer(null)}
            />
          )}
        </SheetContent>
      </Dialog>
    </div>
  );
}

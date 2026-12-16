import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { useIdempotencyKey } from '../../api/use-idempotency-key';
import { isApiError } from '../../api/errors';
import {
  acceptNumericChange,
  Badge,
  Button,
  DialogHeader,
  FormField,
  handleNumericKeyDown,
  handleNumericPaste,
  Input,
  Select,
  validateQuantityString,
  type BadgeVariant,
} from '../../components/ui';
import { useAuth } from '../auth';
import type { Location } from '../warehouses';
import {
  useDecideTransfer,
  useReceiveTransfer,
  useResolveTransfer,
  type ResolveTransferInput,
  type Transfer,
  type TransferStatus,
} from './transfers-api';

const STATUS_VARIANT: Record<TransferStatus, BadgeVariant> = {
  PENDING_APPROVAL: 'warning',
  IN_TRANSIT: 'info',
  RECEIVED: 'healthy',
  MISMATCH: 'critical',
  REJECTED: 'critical',
  CANCELLED: 'neutral',
};

export function TransferDetailSheet({
  transfer,
  locations,
  onClose,
}: {
  transfer: Transfer;
  locations: Location[];
  onClose: () => void;
}) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const decideTransfer = useDecideTransfer();
  const receiveTransfer = useReceiveTransfer();
  const resolveTransfer = useResolveTransfer();

  const [comment, setComment] = useState('');
  const [receivedQtys, setReceivedQtys] = useState<Record<string, string>>(() =>
    Object.fromEntries(transfer.lines.map((l) => [l.itemId, String(l.sentQty)])),
  );
  const [resolveAction, setResolveAction] =
    useState<ResolveTransferInput['action']>('ADJUST_SOURCE');
  const [resolveNote, setResolveNote] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const decisionKey = useIdempotencyKey(JSON.stringify({ id: transfer.id, comment }));
  const receiveKey = useIdempotencyKey(JSON.stringify({ id: transfer.id, receivedQtys }));
  const resolveKey = useIdempotencyKey(
    JSON.stringify({ id: transfer.id, resolveAction, resolveNote }),
  );

  const locationById = new Map(locations.map((l) => [l.id, l.name]));

  const handleDecision = async (decision: 'APPROVE' | 'REJECT') => {
    setActionError(null);
    try {
      await decideTransfer.mutateAsync({
        id: transfer.id,
        input: { decision, comment: comment.trim() || undefined },
        idempotencyKey: decisionKey.getKey(decision),
      });
      decisionKey.resetKey();
      onClose();
    } catch (err) {
      if (isApiError(err)) {
        decisionKey.markServerRejected(decision);
        setActionError(err.message);
      } else {
        setActionError('Unable to decide transfer. You can safely retry.');
      }
    }
  };

  const receiveChecks = transfer.lines.map((l) => ({
    itemId: l.itemId,
    check: validateQuantityString(receivedQtys[l.itemId] ?? '', 'Received quantity', {
      allowZero: true,
      required: true,
    }),
  }));
  const receiveHasError = receiveChecks.some((c) => Boolean(c.check.error));

  const handleReceive = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    const firstErr = receiveChecks.find((c) => c.check.error);
    if (firstErr) {
      setActionError(firstErr.check.error ?? 'Received quantities must be 0 or greater.');
      return;
    }
    const parsedLines = receiveChecks.map((c) => ({
      itemId: c.itemId,
      receivedQty: c.check.numeric!,
    }));
    try {
      await receiveTransfer.mutateAsync({
        id: transfer.id,
        input: { lines: parsedLines },
        idempotencyKey: receiveKey.getKey(),
      });
      receiveKey.resetKey();
      onClose();
    } catch (err) {
      if (isApiError(err)) {
        receiveKey.markServerRejected();
        setActionError(err.message);
      } else {
        setActionError('Unable to receive transfer. You can safely retry.');
      }
    }
  };

  const handleResolve = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    if (!resolveNote.trim()) {
      setActionError('Resolution note is required.');
      return;
    }
    try {
      await resolveTransfer.mutateAsync({
        id: transfer.id,
        input: { action: resolveAction, note: resolveNote.trim() },
        idempotencyKey: resolveKey.getKey(),
      });
      resolveKey.resetKey();
      onClose();
    } catch (err) {
      if (isApiError(err)) {
        resolveKey.markServerRejected();
        setActionError(err.message);
      } else {
        setActionError('Unable to resolve mismatch. You can safely retry.');
      }
    }
  };

  return (
    <div className="space-y-5">
      <DialogHeader
        title={transfer.number}
        description={
          <span className="inline-flex flex-wrap items-center gap-2 pt-1">
            <span>
              {locationById.get(transfer.fromLocationId) ?? transfer.fromLocationId} →{' '}
              {locationById.get(transfer.toLocationId) ?? transfer.toLocationId}
            </span>
            <Badge variant={STATUS_VARIANT[transfer.status]} dot>
              {transfer.status}
            </Badge>
          </span>
        }
      />

      {actionError && (
        <div
          role="alert"
          className="rounded-[var(--radius-inner)] bg-[var(--critical-bg)] px-4 py-2.5 text-xs text-[var(--critical)]"
        >
          {actionError}
        </div>
      )}

      {/* Lines */}
      <div className="space-y-2 rounded-[var(--radius-inner)] border border-[var(--border-hairline)] bg-[var(--bg-card-raised)] p-4">
        <p className="text-xs font-medium text-[var(--text-secondary)]">Transfer Lines</p>
        <div className="divide-y divide-[var(--border-hairline)]">
          {transfer.lines.map((line) => (
            <div
              key={line.itemId}
              className="flex items-center justify-between gap-3 py-2.5 text-sm"
            >
              <span className="font-medium text-[var(--text-primary)]">
                {line.itemName}
              </span>
              <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
                <span>Sent: {line.sentQty}</span>
                {line.receivedQty !== undefined && (
                  <span
                    className={
                      line.receivedQty !== line.sentQty
                        ? 'text-[var(--critical)] font-medium'
                        : 'text-[var(--healthy)]'
                    }
                  >
                    Rec: {line.receivedQty}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Approval (PENDING_APPROVAL, admin only) */}
      {transfer.status === 'PENDING_APPROVAL' && isAdmin && (
        <div className="space-y-3 rounded-[var(--radius-inner)] border border-[var(--border-hairline)] bg-[var(--bg-card-raised)] p-4">
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            Admin Decision
          </p>
          <FormField label="Comment (optional)">
            {({ id }) => (
              <Input
                id={id}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Approved for store replenishment"
              />
            )}
          </FormField>
          <div className="flex gap-2">
            <Button
              variant="primary"
              size="sm"
              loading={decideTransfer.isPending}
              onClick={() => void handleDecision('APPROVE')}
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Approve
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={decideTransfer.isPending}
              onClick={() => void handleDecision('REJECT')}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Reject
            </Button>
          </div>
        </div>
      )}

      {/* Receive (IN_TRANSIT) */}
      {transfer.status === 'IN_TRANSIT' && (
        <form
          onSubmit={(e) => void handleReceive(e)}
          className="space-y-3 rounded-[var(--radius-inner)] border border-[var(--border-hairline)] bg-[var(--bg-card-raised)] p-4"
        >
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            Receive Transfer
          </p>
          <div className="space-y-2">
            {transfer.lines.map((line) => (
              <div key={line.itemId} className="flex items-center justify-between gap-2">
                <span className="text-xs text-[var(--text-primary)]">
                  {line.itemName} (sent {line.sentQty})
                </span>
                <Input
                  type="text"
                  inputMode="decimal"
                  aria-label={`Received qty for ${line.itemName}`}
                  value={receivedQtys[line.itemId] ?? ''}
                  onKeyDown={(e) => handleNumericKeyDown(e)}
                  onPaste={(e) => handleNumericPaste(e, { maxDecimals: 3 })}
                  onChange={(e) => {
                    const accepted = acceptNumericChange(e.target.value, {
                      maxDecimals: 3,
                    });
                    if (accepted === null) return;
                    setReceivedQtys((prev) => ({
                      ...prev,
                      [line.itemId]: accepted,
                    }));
                  }}
                  className="h-9 w-24 font-mono"
                />
              </div>
            ))}
          </div>
          <Button
            type="submit"
            size="sm"
            showArrow
            loading={receiveTransfer.isPending}
            disabled={receiveTransfer.isPending || receiveHasError}
          >
            Confirm Receipt
          </Button>
        </form>
      )}

      {/* Resolve Mismatch (MISMATCH, admin only) */}
      {transfer.status === 'MISMATCH' && isAdmin && (
        <form
          onSubmit={(e) => void handleResolve(e)}
          className="space-y-3 rounded-[var(--radius-inner)] border border-[var(--critical)]/30 bg-[var(--critical-bg)]/40 p-4"
        >
          <p className="text-xs font-medium text-[var(--critical)]">
            Resolve Mismatch
          </p>
          <FormField label="Resolution Action" required>
            {({ id }) => (
              <Select
                id={id}
                value={resolveAction}
                onChange={(e) =>
                  setResolveAction(e.target.value as ResolveTransferInput['action'])
                }
              >
                <option value="ADJUST_SOURCE">ADJUST_SOURCE</option>
                <option value="ACCEPT">ACCEPT</option>
              </Select>
            )}
          </FormField>
          <FormField label="Resolution Note" required>
            {({ id }) => (
              <Input
                id={id}
                value={resolveNote}
                onChange={(e) => setResolveNote(e.target.value)}
                placeholder="1 unit damaged in transit, adjusted source"
              />
            )}
          </FormField>
          <Button
            type="submit"
            size="sm"
            showArrow
            loading={resolveTransfer.isPending}
          >
            Resolve Mismatch
          </Button>
        </form>
      )}
    </div>
  );
}

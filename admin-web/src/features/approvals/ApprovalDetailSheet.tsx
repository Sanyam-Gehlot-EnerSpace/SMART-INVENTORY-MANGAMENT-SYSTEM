import { useState } from 'react';
import { Check, CornerUpLeft, X } from 'lucide-react';
import { useIdempotencyKey } from '../../api/use-idempotency-key';
import { isApiError } from '../../api/errors';
import {
  Badge,
  Button,
  DialogHeader,
  FormField,
  Input,
  type BadgeVariant,
} from '../../components/ui';
import type { Location } from '../warehouses';
import {
  useDecideRequest,
  type ApprovalRequest,
  type DecideRequestInput,
  type RequestStatus,
} from './approvals-api';

const STATUS_VARIANT: Record<RequestStatus, BadgeVariant> = {
  PENDING: 'warning',
  APPROVED: 'healthy',
  REJECTED: 'critical',
  SENT_BACK: 'info',
  CANCELLED: 'neutral',
};

export function ApprovalDetailSheet({
  request,
  locations,
  onClose,
}: {
  request: ApprovalRequest;
  locations: Location[];
  onClose: () => void;
}) {
  const decideRequest = useDecideRequest();

  const [qtyDelta, setQtyDelta] = useState(
    request.qtyDelta !== undefined ? String(request.qtyDelta) : '',
  );
  const [comment, setComment] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const { getKey, markServerRejected, resetKey } = useIdempotencyKey(
    JSON.stringify({ id: request.id, qtyDelta, comment }),
  );

  const locationName =
    locations.find((l) => l.id === request.locationId)?.name ?? request.locationId;

  const handleDecision = async (decision: DecideRequestInput['decision']) => {
    setFormError(null);

    const parsedQty = qtyDelta.trim() !== '' ? Number(qtyDelta) : undefined;
    if (parsedQty !== undefined && !Number.isFinite(parsedQty)) {
      setFormError('Quantity delta must be a valid number.');
      return;
    }

    try {
      await decideRequest.mutateAsync({
        id: request.id,
        input: {
          decision,
          qtyDelta: decision === 'APPROVE' ? parsedQty : undefined,
          comment: comment.trim() || undefined,
        },
        idempotencyKey: getKey(),
      });
      resetKey();
      onClose();
    } catch (err) {
      if (isApiError(err)) {
        markServerRejected();
        setFormError(err.message);
      } else {
        setFormError('Unable to submit decision. You can safely retry.');
      }
    }
  };

  return (
    <div className="space-y-5">
      <DialogHeader
        title={`${request.type} Request`}
        description={
          <span className="inline-flex flex-wrap items-center gap-2 pt-1">
            <span>Requested by {request.requestedBy.name}</span>
            <Badge variant={STATUS_VARIANT[request.status]} dot>
              {request.status}
            </Badge>
          </span>
        }
      />

      {formError && (
        <div
          role="alert"
          className="rounded-[var(--radius-inner)] bg-[var(--critical-bg)] px-4 py-2.5 text-xs text-[var(--critical)]"
        >
          {formError}
        </div>
      )}

      <dl className="grid grid-cols-2 gap-3 rounded-[var(--radius-inner)] border border-[var(--border-hairline)] bg-[var(--bg-card-raised)] p-4 text-sm">
        <div>
          <dt className="text-xs text-[var(--text-tertiary)]">Location</dt>
          <dd className="mt-0.5 font-medium">{locationName}</dd>
        </div>
        <div>
          <dt className="text-xs text-[var(--text-tertiary)]">Created</dt>
          <dd className="mt-0.5 text-xs text-[var(--text-secondary)]">
            {new Date(request.createdAt).toLocaleString()}
          </dd>
        </div>
        {request.qtyDelta !== undefined && (
          <div>
            <dt className="text-xs text-[var(--text-tertiary)]">Requested Delta</dt>
            <dd className="mt-0.5 font-mono font-medium">{request.qtyDelta}</dd>
          </div>
        )}
        {request.systemQty !== undefined && (
          <div>
            <dt className="text-xs text-[var(--text-tertiary)]">System Qty</dt>
            <dd className="mt-0.5 font-mono font-medium">{request.systemQty}</dd>
          </div>
        )}
        {request.reasonCode && (
          <div className="col-span-2">
            <dt className="text-xs text-[var(--text-tertiary)]">Reason Code</dt>
            <dd className="mt-0.5 font-mono text-xs">{request.reasonCode}</dd>
          </div>
        )}
        {request.note && (
          <div className="col-span-2">
            <dt className="text-xs text-[var(--text-tertiary)]">Note</dt>
            <dd className="mt-0.5 text-xs text-[var(--text-secondary)]">
              {request.note}
            </dd>
          </div>
        )}
        {request.newItem && (
          <div className="col-span-2">
            <dt className="text-xs text-[var(--text-tertiary)]">New Item Draft</dt>
            <dd className="mt-0.5 text-xs font-medium">
              {request.newItem.name}
              {request.newItem.barcode ? ` · ${request.newItem.barcode}` : ''}
            </dd>
          </div>
        )}
      </dl>

      {request.photoUrls.length > 0 && (
        <div className="space-y-2 rounded-[var(--radius-inner)] border border-[var(--border-hairline)] bg-[var(--bg-card-raised)] p-4">
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            Attached Photos ({request.photoUrls.length})
          </p>
          <div className="flex flex-wrap gap-2">
            {request.photoUrls.map((url) => (
              <a
                key={url}
                href={url}
                target="_blank"
                rel="noreferrer"
                className="rounded-[var(--radius-pill)] bg-[var(--bg-muted)] px-3 py-1 font-mono text-xs text-[var(--brand-500)] hover:underline"
              >
                {url}
              </a>
            ))}
          </div>
        </div>
      )}

      {request.status === 'PENDING' && (
        <div className="space-y-4 rounded-[var(--radius-inner)] border border-[var(--border-hairline)] bg-[var(--bg-card-raised)] p-4">
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            Review & Decide
          </p>

          {request.qtyDelta !== undefined && (
            <FormField
              label="Approved Quantity Delta"
              hint="Adjust quantity before approving if needed"
            >
              {({ id }) => (
                <Input
                  id={id}
                  type="number"
                  step="0.001"
                  value={qtyDelta}
                  onChange={(e) => setQtyDelta(e.target.value)}
                  className="font-mono"
                />
              )}
            </FormField>
          )}

          <FormField label="Comment">
            {({ id }) => (
              <Input
                id={id}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Approved based on attached photo"
              />
            )}
          </FormField>

          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              size="sm"
              loading={decideRequest.isPending}
              onClick={() => void handleDecision('APPROVE')}
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Approve
            </Button>
            <Button
              variant="secondary"
              size="sm"
              loading={decideRequest.isPending}
              onClick={() => void handleDecision('SEND_BACK')}
            >
              <CornerUpLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Send Back
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={decideRequest.isPending}
              onClick={() => void handleDecision('REJECT')}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Reject
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

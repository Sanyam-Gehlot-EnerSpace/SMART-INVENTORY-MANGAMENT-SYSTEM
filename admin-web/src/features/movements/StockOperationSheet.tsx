import { useState } from 'react';
import { useIdempotencyKey } from '../../api/use-idempotency-key';
import { extractFieldErrors, isApiError } from '../../api/errors';
import {
  Button,
  cn,
  DialogHeader,
  FormField,
  Input,
  Select,
} from '../../components/ui';
import type { Item } from '../inventory/inventory-api';
import { useBins, type Location } from '../warehouses';
import {
  usePostBinMove,
  usePostStockAdjustment,
  usePostStockIn,
  usePostStockOut,
  type StockOutInput,
} from './movements-api';

export type StockOperationMode = 'in' | 'out' | 'adjust' | 'bin-move';

const PURPOSES: Array<StockOutInput['purpose']> = ['SALE', 'INTERNAL', 'SAMPLE', 'OTHER'];

export function StockOperationSheet({
  initialMode,
  locations,
  items,
  onClose,
}: {
  initialMode: StockOperationMode;
  locations: Location[];
  items: Item[];
  onClose: () => void;
}) {
  const [mode, setMode] = useState<StockOperationMode>(initialMode);
  const [locationId, setLocationId] = useState(locations[0]?.id ?? '');
  const [itemId, setItemId] = useState(items[0]?.id ?? '');
  const [binId, setBinId] = useState('');
  const [fromBinId, setFromBinId] = useState('');
  const [toBinId, setToBinId] = useState('');
  const [qty, setQty] = useState('1');
  const [qtyDelta, setQtyDelta] = useState('-1');
  const [purpose, setPurpose] = useState<StockOutInput['purpose']>('SALE');
  const [reasonCode, setReasonCode] = useState('');
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const payloadSignature = JSON.stringify({
    mode,
    locationId,
    itemId,
    binId,
    fromBinId,
    toBinId,
    qty,
    qtyDelta,
    purpose,
    reasonCode,
    note,
  });
  const { getKey, markServerRejected, resetKey } = useIdempotencyKey(payloadSignature);
  const { data: binsData } = useBins(locationId || null);

  const postStockIn = usePostStockIn();
  const postStockOut = usePostStockOut();
  const postAdjustment = usePostStockAdjustment();
  const postBinMove = usePostBinMove();

  const handleModeChange = (next: StockOperationMode) => {
    setMode(next);
    setFormError(null);
    setFieldErrors({});
    resetKey();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFieldErrors({});

    if (!locationId || !itemId) {
      setFormError('Location and item are required.');
      return;
    }

    const idempotencyKey = getKey();
    try {
      if (mode === 'in') {
        const parsed = Number(qty);
        if (!Number.isFinite(parsed) || parsed <= 0) {
          setFormError('Quantity must be greater than 0.');
          return;
        }
        await postStockIn.mutateAsync({
          input: {
            locationId,
            lines: [{ itemId, qty: parsed, binId: binId || undefined }],
            note: note.trim() || undefined,
          },
          idempotencyKey,
        });
      } else if (mode === 'out') {
        const parsed = Number(qty);
        if (!Number.isFinite(parsed) || parsed <= 0) {
          setFormError('Quantity must be greater than 0.');
          return;
        }
        if (purpose === 'OTHER' && !reasonCode.trim()) {
          setFormError('Reason code is required when purpose is OTHER.');
          return;
        }
        await postStockOut.mutateAsync({
          input: {
            locationId,
            lines: [{ itemId, qty: parsed, binId: binId || undefined }],
            purpose,
            reasonCode: reasonCode.trim() || undefined,
            note: note.trim() || undefined,
          },
          idempotencyKey,
        });
      } else if (mode === 'bin-move') {
        const parsed = Number(qty);
        if (!Number.isFinite(parsed) || parsed <= 0) {
          setFormError('Quantity must be greater than 0.');
          return;
        }
        if (!fromBinId || !toBinId || fromBinId === toBinId) {
          setFormError('Select two different bins for a bin move.');
          return;
        }
        await postBinMove.mutateAsync({
          input: {
            locationId,
            itemId,
            fromBinId,
            toBinId,
            qty: parsed,
          },
          idempotencyKey,
        });
      } else {
        const parsedDelta = Number(qtyDelta);
        if (!Number.isFinite(parsedDelta) || parsedDelta === 0) {
          setFormError('Quantity delta must be a non-zero number.');
          return;
        }
        if (!reasonCode.trim()) {
          setFormError('Reason code is required for adjustments.');
          return;
        }
        await postAdjustment.mutateAsync({
          input: {
            locationId,
            itemId,
            binId: binId || undefined,
            qtyDelta: parsedDelta,
            reasonCode: reasonCode.trim(),
            note: note.trim() || undefined,
          },
          idempotencyKey,
        });
      }

      resetKey();
      onClose();
    } catch (err) {
      if (isApiError(err)) {
        markServerRejected();
        setFieldErrors(extractFieldErrors(err));
        setFormError(err.message);
      } else {
        setFormError('Unable to post stock operation. You can safely retry.');
      }
    }
  };

  const isSubmitting =
    postStockIn.isPending ||
    postStockOut.isPending ||
    postAdjustment.isPending ||
    postBinMove.isPending;

  return (
    <div className="space-y-5">
      <DialogHeader
        title="Post Stock Operation"
        description="Record inbound receipts, outbound issues, bin moves, or direct adjustments."
      />

      {/* Mode Selector Pills */}
      <div
        role="tablist"
        aria-label="Stock operation type"
        className="inline-flex flex-wrap rounded-[var(--radius-pill)] bg-[var(--bg-muted)] p-1"
      >
        {(
          [
            ['in', 'Stock In'],
            ['out', 'Stock Out'],
            ['adjust', 'Direct Adjust'],
            ['bin-move', 'Bin Move'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={mode === id}
            onClick={() => handleModeChange(id)}
            className={cn(
              'h-8 rounded-[var(--radius-pill)] px-3.5 text-xs font-medium transition-colors cursor-pointer',
              mode === id
                ? 'bg-[var(--bg-card-raised)] text-[var(--text-primary)] shadow-[var(--shadow-card)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {formError && (
        <div
          role="alert"
          className="rounded-[var(--radius-inner)] bg-[var(--critical-bg)] px-4 py-2.5 text-xs text-[var(--critical)]"
        >
          {formError}
        </div>
      )}

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormField label="Location" required>
            {({ id }) => (
              <Select
                id={id}
                value={locationId}
                onChange={(e) => {
                  setLocationId(e.target.value);
                  setBinId('');
                  setFromBinId('');
                  setToBinId('');
                }}
              >
                <option value="">Select location...</option>
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </Select>
            )}
          </FormField>

          {mode !== 'bin-move' && (
            <FormField label="Bin (optional)">
              {({ id }) => (
                <Select
                  id={id}
                  value={binId}
                  disabled={!locationId}
                  onChange={(e) => setBinId(e.target.value)}
                >
                  <option value="">Default / None</option>
                  {(binsData?.data ?? []).map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code}
                    </option>
                  ))}
                </Select>
              )}
            </FormField>
          )}
        </div>

        {mode === 'bin-move' && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="From Bin" required>
              {({ id }) => (
                <Select
                  id={id}
                  value={fromBinId}
                  disabled={!locationId}
                  onChange={(e) => setFromBinId(e.target.value)}
                >
                  <option value="">Select source bin...</option>
                  {(binsData?.data ?? []).map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code}
                    </option>
                  ))}
                </Select>
              )}
            </FormField>

            <FormField label="To Bin" required>
              {({ id }) => (
                <Select
                  id={id}
                  value={toBinId}
                  disabled={!locationId}
                  onChange={(e) => setToBinId(e.target.value)}
                >
                  <option value="">Select destination bin...</option>
                  {(binsData?.data ?? []).map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code}
                    </option>
                  ))}
                </Select>
              )}
            </FormField>
          </div>
        )}

        <FormField label="Item" required>
          {({ id }) => (
            <Select id={id} value={itemId} onChange={(e) => setItemId(e.target.value)}>
              <option value="">Select item...</option>
              {items.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} ({item.sku})
                </option>
              ))}
            </Select>
          )}
        </FormField>

        {mode === 'adjust' ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField
              label="Quantity Delta"
              hint="Use negative to reduce"
              error={fieldErrors.qtyDelta}
              required
            >
              {({ id, describedBy, hasError }) => (
                <Input
                  id={id}
                  type="number"
                  step="0.001"
                  value={qtyDelta}
                  onChange={(e) => setQtyDelta(e.target.value)}
                  hasError={hasError}
                  aria-describedby={describedBy}
                  className="font-mono"
                />
              )}
            </FormField>

            <FormField label="Reason Code" error={fieldErrors.reasonCode} required>
              {({ id, describedBy, hasError }) => (
                <Input
                  id={id}
                  value={reasonCode}
                  onChange={(e) => setReasonCode(e.target.value)}
                  placeholder="CYCLE_COUNT_VARIANCE"
                  hasError={hasError}
                  aria-describedby={describedBy}
                  className="font-mono"
                />
              )}
            </FormField>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField
              label="Quantity"
              error={fieldErrors['lines.0.qty'] ?? fieldErrors.qty}
              required
            >
              {({ id, describedBy, hasError }) => (
                <Input
                  id={id}
                  type="number"
                  step="0.001"
                  min="0.001"
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  hasError={hasError}
                  aria-describedby={describedBy}
                  className="font-mono"
                />
              )}
            </FormField>

            {mode === 'out' && (
              <FormField label="Purpose" required>
                {({ id }) => (
                  <Select
                    id={id}
                    value={purpose}
                    onChange={(e) =>
                      setPurpose(e.target.value as StockOutInput['purpose'])
                    }
                  >
                    {PURPOSES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </Select>
                )}
              </FormField>
            )}
          </div>
        )}

        {mode === 'out' && (
          <FormField
            label={purpose === 'OTHER' ? 'Reason Code' : 'Reason Code (optional)'}
            error={fieldErrors.reasonCode}
            required={purpose === 'OTHER'}
          >
            {({ id, describedBy, hasError }) => (
              <Input
                id={id}
                value={reasonCode}
                onChange={(e) => setReasonCode(e.target.value)}
                placeholder="CUSTOMER_ORDER"
                hasError={hasError}
                aria-describedby={describedBy}
                className="font-mono"
              />
            )}
          </FormField>
        )}

        {mode !== 'bin-move' && (
          <FormField label="Note (optional)" error={fieldErrors.note}>
            {({ id, describedBy, hasError }) => (
              <Input
                id={id}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Reference or batch details..."
                hasError={hasError}
                aria-describedby={describedBy}
              />
            )}
          </FormField>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" showArrow loading={isSubmitting}>
            {mode === 'in'
              ? 'Post Stock In'
              : mode === 'out'
                ? 'Post Stock Out'
                : mode === 'bin-move'
                  ? 'Post Bin Move'
                  : 'Post Adjustment'}
          </Button>
        </div>
      </form>
    </div>
  );
}

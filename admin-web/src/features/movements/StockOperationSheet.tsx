import { useState } from 'react';
import { useIdempotencyKey } from '../../api/use-idempotency-key';
import { extractFieldErrors, isApiError } from '../../api/errors';
import {
  acceptNumericChange,
  Button,
  cn,
  DialogHeader,
  FormField,
  handleNumericKeyDown,
  handleNumericPaste,
  Input,
  Select,
  validateQuantityString,
} from '../../components/ui';
import { useAuth } from '../auth';
import { usePostOpeningStock, type Item } from '../inventory/inventory-api';
import { useBins, type Location } from '../warehouses';
import {
  usePostBinMove,
  usePostStockAdjustment,
  usePostStockIn,
  usePostStockOut,
  type StockOutInput,
} from './movements-api';

export type StockOperationMode = 'opening' | 'in' | 'out' | 'adjust' | 'bin-move';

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
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const activeLocations = locations.filter((l) => l.active);

  const [mode, setMode] = useState<StockOperationMode>(
    initialMode === 'opening' && !isAdmin ? 'in' : initialMode,
  );
  const [locationId, setLocationId] = useState(activeLocations[0]?.id ?? '');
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
  const [serverFieldErrors, setServerFieldErrors] = useState<Record<string, string>>({});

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

  const postOpeningStock = usePostOpeningStock();
  const postStockIn = usePostStockIn();
  const postStockOut = usePostStockOut();
  const postAdjustment = usePostStockAdjustment();
  const postBinMove = usePostBinMove();

  const clearServerError = (key: string) => {
    setServerFieldErrors((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleModeChange = (next: StockOperationMode) => {
    setMode(next);
    setFormError(null);
    setServerFieldErrors({});
    resetKey();
  };

  const clientErrors: Record<string, string> = {};
  if (!locationId) clientErrors.locationId = 'Location is required.';
  if (!itemId) clientErrors.itemId = 'Item is required.';

  const qtyCheck =
    mode !== 'adjust'
      ? validateQuantityString(qty, 'Quantity', { allowZero: false, required: true })
      : {};
  if (qtyCheck.error) {
    clientErrors.qty = qtyCheck.error;
  }

  const deltaCheck =
    mode === 'adjust'
      ? validateQuantityString(qtyDelta, 'Quantity delta', {
          allowNegative: true,
          required: true,
        })
      : {};
  if (deltaCheck.error) {
    clientErrors.qtyDelta = deltaCheck.error;
  }

  if (mode === 'bin-move' && (!fromBinId || !toBinId || fromBinId === toBinId)) {
    clientErrors.toBinId = 'Select two different bins for a bin move.';
  }
  if (mode === 'out' && purpose === 'OTHER' && !reasonCode.trim()) {
    clientErrors.reasonCode = 'Reason code is required when purpose is OTHER.';
  }
  if (mode === 'adjust' && !reasonCode.trim()) {
    clientErrors.reasonCode = 'Reason code is required for adjustments.';
  }

  const fieldErrors = { ...clientErrors, ...serverFieldErrors };
  const hasValidationErrors = Object.keys(clientErrors).length > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setServerFieldErrors({});

    if (hasValidationErrors) {
      setFormError('Please fix the highlighted validation errors.');
      return;
    }

    const idempotencyKey = getKey();
    try {
      if (mode === 'opening') {
        await postOpeningStock.mutateAsync({
          locationId,
          lines: [
            {
              itemId,
              qty: qtyCheck.numeric!,
              binId: binId || undefined,
            },
          ],
          idempotencyKey,
        });
      } else if (mode === 'in') {
        await postStockIn.mutateAsync({
          input: {
            locationId,
            lines: [{ itemId, qty: qtyCheck.numeric!, binId: binId || undefined }],
            note: note.trim() || undefined,
          },
          idempotencyKey,
        });
      } else if (mode === 'out') {
        await postStockOut.mutateAsync({
          input: {
            locationId,
            lines: [{ itemId, qty: qtyCheck.numeric!, binId: binId || undefined }],
            purpose,
            reasonCode: reasonCode.trim() || undefined,
            note: note.trim() || undefined,
          },
          idempotencyKey,
        });
      } else if (mode === 'bin-move') {
        await postBinMove.mutateAsync({
          input: {
            locationId,
            itemId,
            fromBinId,
            toBinId,
            qty: qtyCheck.numeric!,
          },
          idempotencyKey,
        });
      } else {
        await postAdjustment.mutateAsync({
          input: {
            locationId,
            itemId,
            binId: binId || undefined,
            qtyDelta: deltaCheck.numeric!,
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
        setServerFieldErrors(extractFieldErrors(err));
        setFormError(err.message);
      } else {
        setFormError('Unable to post stock operation. You can safely retry.');
      }
    }
  };

  const isSubmitting =
    postOpeningStock.isPending ||
    postStockIn.isPending ||
    postStockOut.isPending ||
    postAdjustment.isPending ||
    postBinMove.isPending;

  const availableModes = (
    [
      ...(isAdmin ? ([['opening', 'Opening Stock']] as const) : []),
      ['in', 'Stock In'],
      ['out', 'Stock Out'],
      ['adjust', 'Direct Adjust'],
      ['bin-move', 'Bin Move'],
    ] as ReadonlyArray<readonly [StockOperationMode, string]>
  );

  return (
    <div className="space-y-5">
      <DialogHeader
        title="Post Stock Operation"
        description="Record opening stock, inbound receipts, outbound issues, bin moves, or direct adjustments."
      />

      {/* Mode Selector Pills */}
      <div
        role="tablist"
        aria-label="Stock operation type"
        className="inline-flex flex-wrap rounded-[var(--radius-pill)] bg-[var(--bg-muted)] p-1"
      >
        {availableModes.map(([id, label]) => (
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
          <FormField label="Location" error={fieldErrors.locationId} required>
            {({ id, hasError }) => (
              <Select
                id={id}
                value={locationId}
                hasError={hasError}
                onChange={(e) => {
                  clearServerError('locationId');
                  setLocationId(e.target.value);
                  setBinId('');
                  setFromBinId('');
                  setToBinId('');
                }}
              >
                <option value="">Select location...</option>
                {activeLocations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </Select>
            )}
          </FormField>

          {mode !== 'bin-move' && (
            <FormField label="Bin (optional)" error={fieldErrors['lines.0.binId'] ?? fieldErrors.binId}>
              {({ id, hasError }) => (
                <Select
                  id={id}
                  value={binId}
                  hasError={hasError}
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

        <FormField label="Item" error={fieldErrors['lines.0.itemId'] ?? fieldErrors.itemId} required>
          {({ id, hasError }) => (
            <Select
              id={id}
              value={itemId}
              hasError={hasError}
              onChange={(e) => {
                clearServerError('lines.0.itemId');
                clearServerError('itemId');
                setItemId(e.target.value);
              }}
            >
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
                  type="text"
                  inputMode="decimal"
                  value={qtyDelta}
                  onKeyDown={(e) => handleNumericKeyDown(e, { allowNegative: true })}
                  onPaste={(e) =>
                    handleNumericPaste(e, { allowNegative: true, maxDecimals: 3 })
                  }
                  onChange={(e) => {
                    const accepted = acceptNumericChange(e.target.value, {
                      allowNegative: true,
                      maxDecimals: 3,
                    });
                    if (accepted === null) return;
                    clearServerError('qtyDelta');
                    setQtyDelta(accepted);
                  }}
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
                  onChange={(e) => {
                    clearServerError('reasonCode');
                    setReasonCode(e.target.value);
                  }}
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
                  type="text"
                  inputMode="decimal"
                  value={qty}
                  onKeyDown={(e) => handleNumericKeyDown(e)}
                  onPaste={(e) => handleNumericPaste(e, { maxDecimals: 3 })}
                  onChange={(e) => {
                    const accepted = acceptNumericChange(e.target.value, {
                      maxDecimals: 3,
                    });
                    if (accepted === null) return;
                    clearServerError('lines.0.qty');
                    clearServerError('qty');
                    setQty(accepted);
                  }}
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

        {mode !== 'bin-move' && mode !== 'opening' && (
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
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            showArrow
            loading={isSubmitting}
            disabled={isSubmitting || hasValidationErrors}
          >
            {mode === 'opening'
              ? 'Post Opening Stock'
              : mode === 'in'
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

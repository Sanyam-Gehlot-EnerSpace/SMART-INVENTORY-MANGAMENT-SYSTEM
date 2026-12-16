import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useIdempotencyKey } from '../../api/use-idempotency-key';
import { isApiError } from '../../api/errors';
import {
  acceptNumericChange,
  Button,
  DialogHeader,
  FormField,
  handleNumericKeyDown,
  handleNumericPaste,
  Input,
  Select,
  validateQuantityString,
} from '../../components/ui';
import type { Item } from '../inventory/inventory-api';
import { useLocations, type Location } from '../warehouses';
import { useCreateTransfer } from './transfers-api';

export function TransferFormSheet({
  locations,
  items,
  onClose,
}: {
  locations: Location[];
  items: Item[];
  onClose: () => void;
}) {
  const createTransfer = useCreateTransfer();
  const { data: destinationData } = useLocations(undefined, 'destination');
  const activeLocations = locations.filter((l) => l.active);
  const destinationLocations = (
    destinationData?.data?.length ? destinationData.data : activeLocations
  ).filter((l) => l.active);

  const [fromLocationId, setFromLocationId] = useState(activeLocations[0]?.id ?? '');
  const [toLocationId, setToLocationId] = useState(
    destinationLocations.find((l) => l.id !== activeLocations[0]?.id)?.id ??
      destinationLocations[0]?.id ??
      '',
  );
  const [lines, setLines] = useState<Array<{ itemId: string; qty: string }>>([
    { itemId: items[0]?.id ?? '', qty: '1' },
  ]);
  const [formError, setFormError] = useState<string | null>(null);
  const { getKey, markServerRejected, resetKey } = useIdempotencyKey(
    JSON.stringify({ fromLocationId, toLocationId, lines }),
  );

  const addLine = () => {
    setLines((prev) => [...prev, { itemId: items[0]?.id ?? '', qty: '1' }]);
  };

  const updateLine = (
    idx: number,
    patch: Partial<{ itemId: string; qty: string }>,
  ) => {
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  };

  const removeLine = (idx: number) => {
    setLines((prev) => prev.filter((_, i) => i !== idx));
  };

  const lineChecks = lines.map((l) => ({
    itemId: l.itemId,
    qtyCheck: validateQuantityString(l.qty, 'Quantity', {
      allowZero: false,
      required: true,
    }),
  }));
  const hasValidationErrors =
    !fromLocationId ||
    !toLocationId ||
    fromLocationId === toLocationId ||
    lines.length === 0 ||
    lineChecks.some((c) => !c.itemId || Boolean(c.qtyCheck.error));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!fromLocationId || !toLocationId) {
      setFormError('Source and destination locations are required.');
      return;
    }
    if (fromLocationId === toLocationId) {
      setFormError('Source and destination locations must be different.');
      return;
    }
    const firstBad = lineChecks.find((c) => !c.itemId || c.qtyCheck.error);
    if (lines.length === 0 || firstBad) {
      setFormError(
        firstBad?.qtyCheck.error ??
          'Each transfer line requires an item and quantity greater than 0.',
      );
      return;
    }

    try {
      await createTransfer.mutateAsync({
        input: {
          fromLocationId,
          toLocationId,
          lines: lineChecks.map((c) => ({
            itemId: c.itemId,
            qty: c.qtyCheck.numeric!,
          })),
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
        setFormError('Unable to create transfer. You can safely retry.');
      }
    }
  };

  return (
    <div className="space-y-5">
      <DialogHeader
        title="New Transfer"
        description="Move stock between locations."
      />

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
          <FormField label="From Location" required>
            {({ id }) => (
              <Select
                id={id}
                value={fromLocationId}
                onChange={(e) => setFromLocationId(e.target.value)}
              >
                <option value="">Select source...</option>
                {activeLocations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </Select>
            )}
          </FormField>

          <FormField label="To Location" required>
            {({ id }) => (
              <Select
                id={id}
                value={toLocationId}
                onChange={(e) => setToLocationId(e.target.value)}
              >
                <option value="">Select destination...</option>
                {destinationLocations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
        </div>

        <div className="space-y-2.5 rounded-[var(--radius-inner)] border border-[var(--border-hairline)] bg-[var(--bg-card-raised)] p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[var(--text-secondary)]">Items</p>
            <Button type="button" variant="secondary" size="sm" onClick={addLine}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add Line
            </Button>
          </div>

          <div className="space-y-2">
            {lines.map((line, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <Select
                  aria-label="Transfer item"
                  value={line.itemId}
                  onChange={(e) => updateLine(idx, { itemId: e.target.value })}
                  className="h-10 flex-1"
                >
                  <option value="">Select item...</option>
                  {items.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} ({item.sku})
                    </option>
                  ))}
                </Select>
                <Input
                  type="text"
                  inputMode="decimal"
                  aria-label="Transfer quantity"
                  value={line.qty}
                  onKeyDown={(e) => handleNumericKeyDown(e)}
                  onPaste={(e) => handleNumericPaste(e, { maxDecimals: 3 })}
                  onChange={(e) => {
                    const accepted = acceptNumericChange(e.target.value, {
                      maxDecimals: 3,
                    });
                    if (accepted === null) return;
                    updateLine(idx, { qty: accepted });
                  }}
                  className="h-10 w-24 font-mono"
                />
                {lines.length > 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label="Remove line"
                    onClick={() => removeLine(idx)}
                  >
                    <Trash2 className="h-4 w-4 text-[var(--critical)]" />
                  </Button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            showArrow
            loading={createTransfer.isPending}
            disabled={createTransfer.isPending || hasValidationErrors}
          >
            Create Transfer
          </Button>
        </div>
      </form>
    </div>
  );
}

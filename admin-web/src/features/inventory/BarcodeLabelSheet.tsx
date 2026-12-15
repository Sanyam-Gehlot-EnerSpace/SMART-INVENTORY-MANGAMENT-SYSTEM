import { useMemo, useState } from 'react';
import { Barcode, Printer } from 'lucide-react';
import { isApiError } from '../../api/errors';
import { Badge, Button, DialogHeader, Input, Select } from '../../components/ui';
import { useAuth } from '../auth';
import { encodeCode128B } from './barcode-svg';
import { useGenerateItemBarcode, type Item } from './inventory-api';

type LabelSize = '2x1' | '3x2';

export function BarcodeLabelSheet({
  items: initialItems,
  onClose,
}: {
  items: Item[];
  onClose: () => void;
}) {
  const { user } = useAuth();
  const canGenerate = user?.role === 'ADMIN' || Boolean(user?.permissions.editItems);

  const [items, setItems] = useState<Item[]>(initialItems);
  const [size, setSize] = useState<LabelSize>('2x1');
  const [copies, setCopies] = useState(1);
  const [showPrice, setShowPrice] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [generatingId, setGeneratingId] = useState<string | null>(null);

  const generateBarcode = useGenerateItemBarcode();

  const handleGenerate = async (item: Item) => {
    setErrorMessage(null);
    setGeneratingId(item.id);
    try {
      const res = await generateBarcode.mutateAsync(item.id);
      setItems((prev) => prev.map((it) => (it.id === item.id ? res.data : it)));
    } catch (err) {
      setErrorMessage(isApiError(err) ? err.message : 'Unable to generate barcode.');
    } finally {
      setGeneratingId(null);
    }
  };

  const expandedLabels = useMemo(() => {
    const safeCopies = Math.max(1, Math.min(50, copies));
    const list: Array<{ item: Item; copyIndex: number; encoded: ReturnType<typeof encodeCode128B> }> =
      [];
    for (const item of items) {
      const code = item.barcode ?? item.sku;
      const encoded = encodeCode128B(code);
      for (let c = 0; c < safeCopies; c++) {
        list.push({ item, copyIndex: c, encoded });
      }
    }
    return list;
  }, [items, copies]);

  return (
    <div className="space-y-5">
      <DialogHeader
        title="Print Barcode Labels"
        description={`Ready to print ${expandedLabels.length} label${expandedLabels.length === 1 ? '' : 's'} using Code-128 barcodes.`}
      />

      {errorMessage && (
        <div
          role="alert"
          className="rounded-[var(--radius-inner)] bg-[var(--critical-bg)] px-4 py-3 text-xs text-[var(--critical)]"
        >
          {errorMessage}
        </div>
      )}

      {/* Controls */}
      <div className="grid gap-3 sm:grid-cols-3 print:hidden">
        <label className="space-y-1 text-xs font-medium text-[var(--text-secondary)]">
          <span>Label Size</span>
          <Select
            aria-label="Label size"
            value={size}
            onChange={(e) => setSize(e.target.value as LabelSize)}
          >
            <option value="2x1">2 × 1 in (Standard)</option>
            <option value="3x2">3 × 2 in (Shelf Tag)</option>
          </Select>
        </label>

        <label className="space-y-1 text-xs font-medium text-[var(--text-secondary)]">
          <span>Copies per Item</span>
          <Input
            type="number"
            aria-label="Copies per item"
            min={1}
            max={50}
            value={copies}
            onChange={(e) => setCopies(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
          />
        </label>

        <div className="flex items-end pb-2">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
            <input
              type="checkbox"
              checked={showPrice}
              onChange={(e) => setShowPrice(e.target.checked)}
              className="h-4 w-4 rounded accent-[var(--brand-500)]"
            />
            <span>Include selling price</span>
          </label>
        </div>
      </div>

      {/* Missing Barcode Helpers */}
      {canGenerate && items.some((it) => !it.barcode) && (
        <div className="space-y-2 rounded-[var(--radius-inner)] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3 print:hidden">
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            Items without an assigned barcode currently encode their SKU. Generate an EAN-13 barcode if needed:
          </p>
          <div className="flex flex-wrap gap-2">
            {items
              .filter((it) => !it.barcode)
              .map((it) => (
                <Button
                  key={it.id}
                  type="button"
                  size="sm"
                  variant="secondary"
                  loading={generatingId === it.id}
                  onClick={() => void handleGenerate(it)}
                >
                  <Barcode className="h-3.5 w-3.5" aria-hidden="true" />
                  Generate for {it.sku}
                </Button>
              ))}
          </div>
        </div>
      )}

      {/* Printable Grid (High-contrast black on white) */}
      <div
        data-print-area="labels"
        className="grid gap-3 rounded-[var(--radius-inner)] border border-[var(--border-hairline)] bg-[var(--bg-muted)] p-4 sm:grid-cols-2"
      >
        {expandedLabels.map(({ item, copyIndex, encoded }) => (
          <div
            key={`${item.id}-${copyIndex}`}
            className={
              size === '3x2'
                ? 'flex flex-col justify-between rounded-xl border border-[#CBD5E1] bg-white p-4 text-[#0B0F1A]'
                : 'flex flex-col justify-between rounded-xl border border-[#CBD5E1] bg-white p-3 text-[#0B0F1A]'
            }
          >
            <div className="flex items-start justify-between gap-2">
              <p className="line-clamp-2 text-xs font-semibold leading-tight">
                {item.name}
              </p>
              {showPrice && item.sellingPrice && (
                <span className="shrink-0 font-mono text-xs font-semibold">
                  {item.sellingPrice}
                </span>
              )}
            </div>

            <svg
              role="img"
              aria-label={`Barcode ${encoded.text}`}
              viewBox={`0 0 ${encoded.totalModules} ${size === '3x2' ? 42 : 30}`}
              className="my-2 w-full"
              height={size === '3x2' ? 56 : 40}
              preserveAspectRatio="none"
            >
              <rect width={encoded.totalModules} height={size === '3x2' ? 42 : 30} fill="#FFFFFF" />
              {encoded.bars.map((b, idx) => (
                <rect
                  key={idx}
                  x={b.x}
                  y={2}
                  width={b.width}
                  height={size === '3x2' ? 38 : 26}
                  fill="#0B0F1A"
                />
              ))}
            </svg>

            <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
              <span>{encoded.text}</span>
              {item.barcode && <span className="opacity-70">{item.sku}</span>}
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 print:hidden">
        <Badge variant="neutral" className="font-mono">
          {items.length} item{items.length === 1 ? '' : 's'} · {expandedLabels.length} total
        </Badge>
        <div className="flex items-center gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Close
          </Button>
          <Button type="button" showArrow onClick={() => window.print()}>
            <Printer className="h-4 w-4" aria-hidden="true" />
            Print Labels
          </Button>
        </div>
      </div>
    </div>
  );
}

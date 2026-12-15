import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useIdempotencyKey } from '../../api/use-idempotency-key';
import { extractFieldErrors, isApiError } from '../../api/errors';
import {
  Button,
  DialogHeader,
  FormField,
  Input,
  Select,
} from '../../components/ui';
import { useAuth } from '../auth';
import { useBins, type Brand, type Category, type Location, type Unit } from '../warehouses';
import {
  uploadItemImage,
  useCreateItem,
  usePostOpeningStock,
  useSetReorderRules,
  useUpdateItem,
  type Item,
  type ReorderRule,
} from './inventory-api';

export interface ItemPrefill {
  name: string;
  categoryId: string;
  unitId: string;
  barcode?: string;
}

export function ItemFormSheet({
  item,
  prefill,
  categories,
  brands,
  units,
  locations,
  onCreated,
  onClose,
}: {
  item: Item | null;
  prefill?: ItemPrefill;
  categories: Category[];
  brands: Brand[];
  units: Unit[];
  locations: Location[];
  onCreated?: (created: Item) => void | Promise<void>;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const canViewCost = user?.permissions.viewCost;
  const isAdmin = user?.role === 'ADMIN';

  const createItem = useCreateItem();
  const updateItem = useUpdateItem();
  const setReorderRules = useSetReorderRules();
  const postOpeningStock = usePostOpeningStock();

  const [sku, setSku] = useState(item?.sku ?? '');
  const [name, setName] = useState(item?.name ?? prefill?.name ?? '');
  const [barcode, setBarcode] = useState(item?.barcode ?? prefill?.barcode ?? '');
  const [categoryId, setCategoryId] = useState(
    item?.categoryId ?? prefill?.categoryId ?? categories[0]?.id ?? '',
  );
  const [brandId, setBrandId] = useState(item?.brandId ?? '');
  const [unitId, setUnitId] = useState(
    item?.unitId ?? prefill?.unitId ?? units[0]?.id ?? '',
  );
  const [costPrice, setCostPrice] = useState(item?.costPrice ?? '');
  const [sellingPrice, setSellingPrice] = useState(item?.sellingPrice ?? '');
  const [imageUrl, setImageUrl] = useState(item?.imageUrl ?? '');
  const [uploadingImage, setUploadingImage] = useState(false);

  // Reorder rules (admin only per OpenAPI)
  const [rules, setRules] = useState<ReorderRule[]>([]);

  // Opening stock (optional on create, admin only per OpenAPI)
  const [openingLocationId, setOpeningLocationId] = useState('');
  const [openingBinId, setOpeningBinId] = useState('');
  const [openingQty, setOpeningQty] = useState('');
  const [persistedItem, setPersistedItem] = useState<Item | null>(item);
  const [rulesSaved, setRulesSaved] = useState(false);
  const {
    getKey: getOpeningKey,
    markServerRejected: markOpeningRejected,
    resetKey: resetOpeningKey,
  } = useIdempotencyKey(
    JSON.stringify({ openingLocationId, openingBinId, openingQty }),
  );

  const { data: binsData } = useBins(openingLocationId || null);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const addRule = () => {
    const used = new Set(rules.map((r) => r.locationId));
    const nextLoc = locations.find((l) => !used.has(l.id)) ?? locations[0];
    if (!nextLoc) return;
    setRules((prev) => [
      ...prev,
      { locationId: nextLoc.id, min: 5, reorderLevel: 10, max: 50 },
    ]);
  };

  const updateRule = (index: number, patch: Partial<ReorderRule>) => {
    setRules((prev) => prev.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  };

  const removeRule = (index: number) => {
    setRules((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const nextFieldErrors: Record<string, string> = {};
    if (!sku.trim()) nextFieldErrors.sku = 'SKU is required.';
    if (!name.trim()) nextFieldErrors.name = 'Item name is required.';
    if (!categoryId) nextFieldErrors.categoryId = 'Category is required.';
    if (!unitId) nextFieldErrors.unitId = 'Unit is required.';

    const parsedOpeningQty = openingQty.trim() ? Number(openingQty) : 0;
    if (!item && openingLocationId && (!Number.isFinite(parsedOpeningQty) || parsedOpeningQty <= 0)) {
      nextFieldErrors.openingQty = 'Opening stock quantity must be greater than 0.';
    }
    if (
      rules.some(
        (r) =>
          !Number.isFinite(r.min) ||
          !Number.isFinite(r.reorderLevel) ||
          !Number.isFinite(r.max) ||
          r.min < 0 ||
          r.reorderLevel < 0 ||
          r.max < r.min,
      )
    ) {
      nextFieldErrors.rules = 'Reorder levels must be non-negative and max must be >= min.';
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      setFormError('Please check the highlighted fields.');
      return;
    }

    try {
      let savedItem: Item | undefined = persistedItem ?? undefined;
      if (persistedItem) {
        const res = await updateItem.mutateAsync({
          id: persistedItem.id,
          input: {
            sku: sku.trim(),
            name: name.trim(),
            barcode: barcode.trim() || undefined,
            categoryId,
            brandId: brandId || undefined,
            unitId,
            imageUrl: imageUrl.trim() || undefined,
            costPrice: canViewCost && costPrice.trim() ? costPrice.trim() : undefined,
            sellingPrice: sellingPrice.trim() ? sellingPrice.trim() : undefined,
          },
        });
        savedItem = res.data;
        setPersistedItem(res.data);
      } else {
        const res = await createItem.mutateAsync({
          sku: sku.trim(),
          name: name.trim(),
          barcode: barcode.trim() || undefined,
          categoryId,
          brandId: brandId || undefined,
          unitId,
          imageUrl: imageUrl.trim() || undefined,
          costPrice: canViewCost && costPrice.trim() ? costPrice.trim() : undefined,
          sellingPrice: sellingPrice.trim() ? sellingPrice.trim() : undefined,
        });
        savedItem = res.data;
        setPersistedItem(res.data);
      }

      const savedItemId = savedItem?.id;
      if (savedItemId && isAdmin && rules.length > 0 && !rulesSaved) {
        await setReorderRules.mutateAsync({ id: savedItemId, rules });
        setRulesSaved(true);
      }

      if (!item && savedItemId && isAdmin && openingLocationId && parsedOpeningQty > 0) {
        await postOpeningStock.mutateAsync({
          locationId: openingLocationId,
          lines: [
            {
              itemId: savedItemId,
              qty: parsedOpeningQty,
              binId: openingBinId || undefined,
            },
          ],
          idempotencyKey: getOpeningKey(),
        });
        resetOpeningKey();
      }

      if (!item && savedItem && onCreated) {
        await onCreated(savedItem);
      }

      onClose();
    } catch (err) {
      if (isApiError(err)) {
        markOpeningRejected();
        setFieldErrors(extractFieldErrors(err));
        setFormError(err.message);
      } else {
        setFormError('Unable to save item.');
      }
    }
  };

  const isSubmitting =
    createItem.isPending ||
    updateItem.isPending ||
    setReorderRules.isPending ||
    postOpeningStock.isPending;

  return (
    <div className="space-y-5">
      <DialogHeader
        title={item ? `Edit ${item.name}` : 'Add Item'}
        description="Configure SKU details, pricing, reorder rules, and opening stock."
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
          <FormField label="SKU" error={fieldErrors.sku} required>
            {({ id, describedBy, hasError }) => (
              <Input
                id={id}
                maxLength={64}
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="SKU-001"
                hasError={hasError}
                aria-describedby={describedBy}
                className="font-mono"
              />
            )}
          </FormField>

          <FormField label="Barcode" error={fieldErrors.barcode}>
            {({ id, describedBy, hasError }) => (
              <Input
                id={id}
                maxLength={64}
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                placeholder="8901234567890"
                hasError={hasError}
                aria-describedby={describedBy}
                className="font-mono"
              />
            )}
          </FormField>
        </div>

        <FormField label="Item Name" error={fieldErrors.name} required>
          {({ id, describedBy, hasError }) => (
            <Input
              id={id}
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Cordless Drill 18V"
              hasError={hasError}
              aria-describedby={describedBy}
            />
          )}
        </FormField>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <FormField label="Category" error={fieldErrors.categoryId} required>
            {({ id, hasError }) => (
              <Select
                id={id}
                value={categoryId}
                hasError={hasError}
                onChange={(e) => setCategoryId(e.target.value)}
              >
                <option value="">Select...</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            )}
          </FormField>

          <FormField label="Brand">
            {({ id }) => (
              <Select id={id} value={brandId} onChange={(e) => setBrandId(e.target.value)}>
                <option value="">None</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </Select>
            )}
          </FormField>

          <FormField label="Unit" error={fieldErrors.unitId} required>
            {({ id, hasError }) => (
              <Select
                id={id}
                value={unitId}
                hasError={hasError}
                onChange={(e) => setUnitId(e.target.value)}
              >
                <option value="">Select...</option>
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.symbol})
                  </option>
                ))}
              </Select>
            )}
          </FormField>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormField label="Selling Price" error={fieldErrors.sellingPrice}>
            {({ id, describedBy, hasError }) => (
              <Input
                id={id}
                value={sellingPrice}
                onChange={(e) => setSellingPrice(e.target.value)}
                placeholder="1250.50"
                hasError={hasError}
                aria-describedby={describedBy}
                className="font-mono"
              />
            )}
          </FormField>

          {canViewCost && (
            <FormField label="Cost Price" error={fieldErrors.costPrice}>
              {({ id, describedBy, hasError }) => (
                <Input
                  id={id}
                  value={costPrice}
                  onChange={(e) => setCostPrice(e.target.value)}
                  placeholder="950.00"
                  hasError={hasError}
                  aria-describedby={describedBy}
                  className="font-mono"
                />
              )}
            </FormField>
          )}
        </div>

        <FormField label="Product Image (jpg/png, max 5 MB)" error={fieldErrors.imageUrl}>
          {({ id }) => (
            <div className="flex flex-wrap items-center gap-3">
              <input
                id={id}
                type="file"
                accept="image/jpeg,image/png"
                disabled={uploadingImage}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setFormError(null);
                  setUploadingImage(true);
                  void uploadItemImage(file)
                    .then((url) => setImageUrl(url))
                    .catch((err) =>
                      setFormError(
                        isApiError(err) ? err.message : 'Unable to upload image.',
                      ),
                    )
                    .finally(() => setUploadingImage(false));
                }}
                className="text-xs text-[var(--text-secondary)] file:mr-3 file:rounded-[var(--radius-pill)] file:border-0 file:bg-[var(--bg-muted)] file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-[var(--text-primary)]"
              />
              {imageUrl && (
                <img
                  src={imageUrl}
                  alt="Item preview"
                  width={40}
                  height={40}
                  loading="lazy"
                  className="h-10 w-10 rounded-[var(--radius-bar)] object-cover border border-[var(--border-hairline)]"
                />
              )}
            </div>
          )}
        </FormField>

        {/* Reorder Rules (Admin only) */}
        {isAdmin && (
          <div className="space-y-3 rounded-[var(--radius-inner)] border border-[var(--border-hairline)] bg-[var(--bg-card-raised)] p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-[var(--text-secondary)]">
                Reorder Rules
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={addRule}
                disabled={locations.length === 0}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add Rule
              </Button>
            </div>

            {rules.length === 0 ? (
              <p className="text-xs text-[var(--text-tertiary)]">
                Optional: set min, reorder level, and max stock per location.
              </p>
            ) : (
              <div className="space-y-2.5">
                {rules.map((rule, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 gap-2 rounded-[var(--radius-bar)] bg-[var(--bg-muted)] p-2.5 sm:grid-cols-5"
                  >
                    <Select
                      aria-label="Rule location"
                      value={rule.locationId}
                      onChange={(e) => updateRule(idx, { locationId: e.target.value })}
                      className="h-9 sm:col-span-2"
                    >
                      {locations.map((loc) => (
                        <option key={loc.id} value={loc.id}>
                          {loc.name}
                        </option>
                      ))}
                    </Select>
                    <Input
                      type="number"
                      aria-label="Min stock"
                      placeholder="Min"
                      value={rule.min}
                      onChange={(e) => updateRule(idx, { min: Number(e.target.value) })}
                      className="h-9 font-mono"
                    />
                    <Input
                      type="number"
                      aria-label="Reorder level"
                      placeholder="Reorder"
                      value={rule.reorderLevel}
                      onChange={(e) =>
                        updateRule(idx, { reorderLevel: Number(e.target.value) })
                      }
                      className="h-9 font-mono"
                    />
                    <div className="flex items-center gap-1">
                      <Input
                        type="number"
                        aria-label="Max stock"
                        placeholder="Max"
                        value={rule.max}
                        onChange={(e) => updateRule(idx, { max: Number(e.target.value) })}
                        className="h-9 font-mono"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label="Remove rule"
                        onClick={() => removeRule(idx)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-[var(--critical)]" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Opening Stock (Create only, Admin only) */}
        {!item && isAdmin && (
          <div className="space-y-3 rounded-[var(--radius-inner)] border border-[var(--border-hairline)] bg-[var(--bg-card-raised)] p-4">
            <p className="text-xs font-medium text-[var(--text-secondary)]">
              Opening Stock (Optional)
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <FormField label="Location">
                {({ id }) => (
                  <Select
                    id={id}
                    value={openingLocationId}
                    onChange={(e) => {
                      setOpeningLocationId(e.target.value);
                      setOpeningBinId('');
                    }}
                  >
                    <option value="">Skip opening stock</option>
                    {locations.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.name}
                      </option>
                    ))}
                  </Select>
                )}
              </FormField>

              <FormField label="Bin">
                {({ id }) => (
                  <Select
                    id={id}
                    value={openingBinId}
                    disabled={!openingLocationId}
                    onChange={(e) => setOpeningBinId(e.target.value)}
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

              <FormField label="Quantity">
                {({ id }) => (
                  <Input
                    id={id}
                    type="number"
                    step="0.001"
                    min="0"
                    disabled={!openingLocationId}
                    value={openingQty}
                    onChange={(e) => setOpeningQty(e.target.value)}
                    placeholder="10"
                    className="font-mono"
                  />
                )}
              </FormField>
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" showArrow loading={isSubmitting}>
            {item ? 'Save Changes' : 'Create Item'}
          </Button>
        </div>
      </form>
    </div>
  );
}

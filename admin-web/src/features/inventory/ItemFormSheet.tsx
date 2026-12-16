import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useIdempotencyKey } from '../../api/use-idempotency-key';
import { extractFieldErrors, isApiError } from '../../api/errors';
import {
  acceptNumericChange,
  Button,
  DialogHeader,
  FormField,
  handleNumericKeyDown,
  handleNumericPaste,
  Input,
  Select,
  validateMoneyString,
  validateQuantityString,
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

interface ReorderRuleDraft {
  locationId: string;
  min: string;
  reorderLevel: string;
  max: string;
}

interface RuleRowErrors {
  locationId?: string;
  min?: string;
  reorderLevel?: string;
  max?: string;
}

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

  // Reorder rules (admin only per OpenAPI) - keep strings so "" !== "0"
  const [rules, setRules] = useState<ReorderRuleDraft[]>([]);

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
  const [serverFieldErrors, setServerFieldErrors] = useState<Record<string, string>>({});

  const activeLocations = locations.filter((l) => l.active);
  const locationById = new Map(locations.map((l) => [l.id, l]));

  const clearServerError = (key: string) => {
    setServerFieldErrors((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const addRule = () => {
    const used = new Set(rules.map((r) => r.locationId));
    const nextLoc = activeLocations.find((l) => !used.has(l.id));
    if (!nextLoc) return;
    setRulesSaved(false);
    setRules((prev) => [
      ...prev,
      { locationId: nextLoc.id, min: '5', reorderLevel: '10', max: '50' },
    ]);
  };

  const updateRule = (index: number, patch: Partial<ReorderRuleDraft>) => {
    setRulesSaved(false);
    setRules((prev) => prev.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  };

  const removeRule = (index: number) => {
    setRulesSaved(false);
    setRules((prev) => prev.filter((_, i) => i !== index));
  };

  // Live validation across every column
  const clientFieldErrors: Record<string, string> = {};
  if (!sku.trim()) clientFieldErrors.sku = 'SKU is required.';
  else if (sku.trim().length > 64) clientFieldErrors.sku = 'SKU must be at most 64 characters.';

  if (!name.trim()) clientFieldErrors.name = 'Item name is required.';
  else if (name.trim().length > 120) clientFieldErrors.name = 'Item name must be at most 120 characters.';

  if (barcode.trim().length > 64) clientFieldErrors.barcode = 'Barcode must be at most 64 characters.';
  if (!categoryId) clientFieldErrors.categoryId = 'Category is required.';
  if (!unitId) clientFieldErrors.unitId = 'Unit is required.';

  const sellingCheck = validateMoneyString(sellingPrice, 'Selling price');
  if (sellingCheck.error) clientFieldErrors.sellingPrice = sellingCheck.error;

  const costCheck = canViewCost ? validateMoneyString(costPrice, 'Cost price') : {};
  if (costCheck.error) clientFieldErrors.costPrice = costCheck.error;

  const sellingBelowCostWarning =
    canViewCost &&
    sellingCheck.numeric !== undefined &&
    costCheck.numeric !== undefined &&
    sellingCheck.numeric < costCheck.numeric;

  const ruleRowErrors: RuleRowErrors[] = [];
  const parsedRules: ReorderRule[] = [];
  const seenRuleLocations = new Set<string>();

  for (let i = 0; i < rules.length; i++) {
    const r = rules[i]!;
    const rowErr: RuleRowErrors = {};
    const loc = locationById.get(r.locationId);
    if (!r.locationId) {
      rowErr.locationId = 'Location is required.';
    } else if (!loc) {
      rowErr.locationId = 'Location not found.';
    } else if (!loc.active) {
      rowErr.locationId = 'Location is inactive.';
    } else if (seenRuleLocations.has(r.locationId)) {
      rowErr.locationId = 'One rule per item and location.';
    }
    if (r.locationId) {
      seenRuleLocations.add(r.locationId);
    }

    const minRes = validateQuantityString(r.min, 'Min', { allowZero: true, required: true });
    if (minRes.error) rowErr.min = minRes.error;

    const reorderRes = validateQuantityString(r.reorderLevel, 'Reorder', {
      allowZero: true,
      required: true,
    });
    if (reorderRes.error) rowErr.reorderLevel = reorderRes.error;

    const maxRes = validateQuantityString(r.max, 'Max', { allowZero: true, required: true });
    if (maxRes.error) rowErr.max = maxRes.error;

    if (
      minRes.numeric !== undefined &&
      maxRes.numeric !== undefined &&
      maxRes.numeric < minRes.numeric
    ) {
      rowErr.max = 'Max must be >= min.';
    }
    if (
      minRes.numeric !== undefined &&
      reorderRes.numeric !== undefined &&
      reorderRes.numeric < minRes.numeric
    ) {
      rowErr.reorderLevel = 'Reorder must be >= min.';
    } else if (
      maxRes.numeric !== undefined &&
      reorderRes.numeric !== undefined &&
      reorderRes.numeric > maxRes.numeric
    ) {
      rowErr.reorderLevel = 'Reorder must be <= max.';
    }

    ruleRowErrors.push(rowErr);
    if (
      !rowErr.locationId &&
      !rowErr.min &&
      !rowErr.reorderLevel &&
      !rowErr.max &&
      minRes.numeric !== undefined &&
      reorderRes.numeric !== undefined &&
      maxRes.numeric !== undefined
    ) {
      parsedRules.push({
        locationId: r.locationId,
        min: minRes.numeric,
        reorderLevel: reorderRes.numeric,
        max: maxRes.numeric,
      });
    }
  }

  const openingQtyCheck =
    !item && openingLocationId
      ? validateQuantityString(openingQty, 'Opening quantity', {
          allowZero: false,
          required: true,
        })
      : {};
  if (openingQtyCheck.error) {
    clientFieldErrors.openingQty = openingQtyCheck.error;
  }
  if (!item && openingLocationId) {
    const openLoc = locationById.get(openingLocationId);
    if (openLoc && !openLoc.active) {
      clientFieldErrors.openingLocationId = 'Opening location must be active.';
    }
  }

  const mergedErrors = { ...clientFieldErrors, ...serverFieldErrors };
  const hasRuleErrors = ruleRowErrors.some(
    (r) => r.locationId || r.min || r.reorderLevel || r.max,
  );
  const hasValidationErrors =
    Object.keys(clientFieldErrors).length > 0 || hasRuleErrors;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setServerFieldErrors({});

    if (hasValidationErrors) {
      setFormError('Please fix the highlighted validation errors.');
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
      if (savedItemId && isAdmin && parsedRules.length > 0 && !rulesSaved) {
        await setReorderRules.mutateAsync({ id: savedItemId, rules: parsedRules });
        setRulesSaved(true);
      }

      if (
        !item &&
        savedItemId &&
        isAdmin &&
        openingLocationId &&
        openingQtyCheck.numeric !== undefined
      ) {
        await postOpeningStock.mutateAsync({
          locationId: openingLocationId,
          lines: [
            {
              itemId: savedItemId,
              qty: openingQtyCheck.numeric,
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
        setServerFieldErrors(extractFieldErrors(err));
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
          <FormField label="SKU" error={mergedErrors.sku} required>
            {({ id, describedBy, hasError }) => (
              <Input
                id={id}
                maxLength={64}
                value={sku}
                onChange={(e) => {
                  clearServerError('sku');
                  setSku(e.target.value);
                }}
                placeholder="SKU-001"
                hasError={hasError}
                aria-describedby={describedBy}
                className="font-mono"
              />
            )}
          </FormField>

          <FormField label="Barcode" error={mergedErrors.barcode}>
            {({ id, describedBy, hasError }) => (
              <Input
                id={id}
                maxLength={64}
                value={barcode}
                onChange={(e) => {
                  clearServerError('barcode');
                  setBarcode(e.target.value);
                }}
                placeholder="8901234567890"
                hasError={hasError}
                aria-describedby={describedBy}
                className="font-mono"
              />
            )}
          </FormField>
        </div>

        <FormField label="Item Name" error={mergedErrors.name} required>
          {({ id, describedBy, hasError }) => (
            <Input
              id={id}
              maxLength={120}
              value={name}
              onChange={(e) => {
                clearServerError('name');
                setName(e.target.value);
              }}
              placeholder="Cordless Drill 18V"
              hasError={hasError}
              aria-describedby={describedBy}
            />
          )}
        </FormField>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <FormField label="Category" error={mergedErrors.categoryId} required>
            {({ id, hasError }) => (
              <Select
                id={id}
                value={categoryId}
                hasError={hasError}
                onChange={(e) => {
                  clearServerError('categoryId');
                  setCategoryId(e.target.value);
                }}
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

          <FormField label="Unit" error={mergedErrors.unitId} required>
            {({ id, hasError }) => (
              <Select
                id={id}
                value={unitId}
                hasError={hasError}
                onChange={(e) => {
                  clearServerError('unitId');
                  setUnitId(e.target.value);
                }}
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
          <FormField label="Selling Price" error={mergedErrors.sellingPrice}>
            {({ id, describedBy, hasError }) => (
              <Input
                id={id}
                type="text"
                inputMode="decimal"
                maxLength={11}
                value={sellingPrice}
                onKeyDown={(e) => handleNumericKeyDown(e)}
                onPaste={(e) => handleNumericPaste(e, { maxDecimals: 2 })}
                onChange={(e) => {
                  const accepted = acceptNumericChange(e.target.value, { maxDecimals: 2 });
                  if (accepted === null) return;
                  clearServerError('sellingPrice');
                  setSellingPrice(accepted);
                }}
                placeholder="1250.50"
                hasError={hasError}
                aria-describedby={describedBy}
                className="font-mono"
              />
            )}
          </FormField>

          {canViewCost && (
            <FormField label="Cost Price" error={mergedErrors.costPrice}>
              {({ id, describedBy, hasError }) => (
                <Input
                  id={id}
                  type="text"
                  inputMode="decimal"
                  maxLength={11}
                  value={costPrice}
                  onKeyDown={(e) => handleNumericKeyDown(e)}
                  onPaste={(e) => handleNumericPaste(e, { maxDecimals: 2 })}
                  onChange={(e) => {
                    const accepted = acceptNumericChange(e.target.value, { maxDecimals: 2 });
                    if (accepted === null) return;
                    clearServerError('costPrice');
                    setCostPrice(accepted);
                  }}
                  placeholder="950.00"
                  hasError={hasError}
                  aria-describedby={describedBy}
                  className="font-mono"
                />
              )}
            </FormField>
          )}
        </div>

        {sellingBelowCostWarning && (
          <div
            role="status"
            className="rounded-[var(--radius-inner)] bg-[var(--warning-bg)] px-4 py-2.5 text-xs text-[var(--warning)]"
          >
            Warning: Selling price is lower than cost price. You can still save if this is intentional.
          </div>
        )}

        <FormField label="Product Image (jpg/png, max 4 MB)" error={mergedErrors.imageUrl}>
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
                Reorder Rules (min ≤ reorder ≤ max)
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={addRule}
                disabled={
                  activeLocations.length === 0 ||
                  rules.length >= activeLocations.length
                }
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add Rule
              </Button>
            </div>

            {rules.length === 0 ? (
              <p className="text-xs text-[var(--text-tertiary)]">
                Optional: set min, reorder level, and max stock per active location.
              </p>
            ) : (
              <div className="space-y-2.5">
                {rules.map((rule, idx) => {
                  const rowErr = ruleRowErrors[idx] ?? {};
                  const locErr = rowErr.locationId ?? mergedErrors[`rules.${idx}.locationId`];
                  const minErr = rowErr.min ?? mergedErrors[`rules.${idx}.min`];
                  const reorderErr =
                    rowErr.reorderLevel ?? mergedErrors[`rules.${idx}.reorderLevel`];
                  const maxErr = rowErr.max ?? mergedErrors[`rules.${idx}.max`];

                  return (
                    <div
                      key={idx}
                      className="space-y-2 rounded-[var(--radius-bar)] bg-[var(--bg-muted)] p-2.5"
                    >
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
                        <div className="sm:col-span-2">
                          <Select
                            aria-label="Rule location"
                            value={rule.locationId}
                            hasError={Boolean(locErr)}
                            onChange={(e) => {
                              clearServerError(`rules.${idx}.locationId`);
                              updateRule(idx, { locationId: e.target.value });
                            }}
                            className="h-9"
                          >
                            {activeLocations.map((loc) => (
                              <option key={loc.id} value={loc.id}>
                                {loc.name}
                              </option>
                            ))}
                          </Select>
                          {locErr && (
                            <p className="mt-1 text-[11px] text-[var(--critical)]">{locErr}</p>
                          )}
                        </div>

                        <div>
                          <Input
                            type="text"
                            inputMode="decimal"
                            aria-label="Min stock"
                            placeholder="Min"
                            value={rule.min}
                            hasError={Boolean(minErr)}
                            onKeyDown={(e) => handleNumericKeyDown(e)}
                            onPaste={(e) => handleNumericPaste(e, { maxDecimals: 3 })}
                            onChange={(e) => {
                              const accepted = acceptNumericChange(e.target.value, {
                                maxDecimals: 3,
                              });
                              if (accepted === null) return;
                              clearServerError(`rules.${idx}.min`);
                              updateRule(idx, { min: accepted });
                            }}
                            className="h-9 font-mono"
                          />
                          {minErr && (
                            <p className="mt-1 text-[11px] text-[var(--critical)]">{minErr}</p>
                          )}
                        </div>

                        <div>
                          <Input
                            type="text"
                            inputMode="decimal"
                            aria-label="Reorder level"
                            placeholder="Reorder"
                            value={rule.reorderLevel}
                            hasError={Boolean(reorderErr)}
                            onKeyDown={(e) => handleNumericKeyDown(e)}
                            onPaste={(e) => handleNumericPaste(e, { maxDecimals: 3 })}
                            onChange={(e) => {
                              const accepted = acceptNumericChange(e.target.value, {
                                maxDecimals: 3,
                              });
                              if (accepted === null) return;
                              clearServerError(`rules.${idx}.reorderLevel`);
                              updateRule(idx, { reorderLevel: accepted });
                            }}
                            className="h-9 font-mono"
                          />
                          {reorderErr && (
                            <p className="mt-1 text-[11px] text-[var(--critical)]">
                              {reorderErr}
                            </p>
                          )}
                        </div>

                        <div>
                          <div className="flex items-center gap-1">
                            <Input
                              type="text"
                              inputMode="decimal"
                              aria-label="Max stock"
                              placeholder="Max"
                              value={rule.max}
                              hasError={Boolean(maxErr)}
                              onKeyDown={(e) => handleNumericKeyDown(e)}
                              onPaste={(e) => handleNumericPaste(e, { maxDecimals: 3 })}
                              onChange={(e) => {
                                const accepted = acceptNumericChange(e.target.value, {
                                  maxDecimals: 3,
                                });
                                if (accepted === null) return;
                                clearServerError(`rules.${idx}.max`);
                                updateRule(idx, { max: accepted });
                              }}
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
                          {maxErr && (
                            <p className="mt-1 text-[11px] text-[var(--critical)]">{maxErr}</p>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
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
              <FormField label="Location" error={mergedErrors.openingLocationId}>
                {({ id, hasError }) => (
                  <Select
                    id={id}
                    value={openingLocationId}
                    hasError={hasError}
                    onChange={(e) => {
                      clearServerError('openingLocationId');
                      clearServerError('locationId');
                      setOpeningLocationId(e.target.value);
                      setOpeningBinId('');
                    }}
                  >
                    <option value="">Skip opening stock</option>
                    {activeLocations.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.name}
                      </option>
                    ))}
                  </Select>
                )}
              </FormField>

              <FormField label="Bin" error={mergedErrors['lines.0.binId']}>
                {({ id, hasError }) => (
                  <Select
                    id={id}
                    value={openingBinId}
                    hasError={hasError}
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

              <FormField
                label="Quantity"
                error={mergedErrors.openingQty ?? mergedErrors['lines.0.qty']}
              >
                {({ id, describedBy, hasError }) => (
                  <Input
                    id={id}
                    type="text"
                    inputMode="decimal"
                    disabled={!openingLocationId}
                    value={openingQty}
                    hasError={hasError}
                    aria-describedby={describedBy}
                    onKeyDown={(e) => handleNumericKeyDown(e)}
                    onPaste={(e) => handleNumericPaste(e, { maxDecimals: 3 })}
                    onChange={(e) => {
                      const accepted = acceptNumericChange(e.target.value, { maxDecimals: 3 });
                      if (accepted === null) return;
                      clearServerError('openingQty');
                      clearServerError('lines.0.qty');
                      setOpeningQty(accepted);
                    }}
                    placeholder="10"
                    className="font-mono"
                  />
                )}
              </FormField>
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            showArrow
            loading={isSubmitting}
            disabled={isSubmitting || uploadingImage || hasValidationErrors}
          >
            {item ? 'Save Changes' : 'Create Item'}
          </Button>
        </div>
      </form>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Boxes, Plus, Printer, Upload } from 'lucide-react';
import { isApiError } from '../../api/errors';
import {
  Badge,
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  MiniStockBar,
  Pagination,
  Select,
  SheetContent,
  Skeleton,
  type BadgeVariant,
} from '../../components/ui';
import { useAuth } from '../auth';
import {
  useBrands,
  useCategories,
  useLocations,
  useUnits,
} from '../warehouses';
import {
  useItems,
  useStock,
  type Item,
  type StockHealth,
  type StockLevel,
} from './inventory-api';
import { BarcodeLabelSheet } from './BarcodeLabelSheet';
import { CsvImportSheet } from './CsvImportSheet';
import { ItemDetailSheet } from './ItemDetailSheet';
import { ItemFormSheet } from './ItemFormSheet';

const HEALTH_VARIANT: Record<StockHealth, BadgeVariant> = {
  HEALTHY: 'healthy',
  LOW: 'warning',
  OUT: 'critical',
};

export function InventoryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlQuery = searchParams.get('q') ?? '';
  const urlItemId = searchParams.get('itemId') ?? '';

  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const canEdit = isAdmin || user?.permissions.editItems;
  const canPrintLabels = isAdmin || Boolean(user?.permissions.printLabels);

  const [search, setSearch] = useState(urlQuery);
  const [categoryId, setCategoryId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [health, setHealth] = useState<StockHealth | ''>('');
  const [showArchived, setShowArchived] = useState(false);
  const [page, setPage] = useState(1);

  const [selectedItem, setSelectedItem] = useState<Item | null>(null);
  const [selectedLabelIds, setSelectedLabelIds] = useState<Set<string>>(new Set());
  const [labelItems, setLabelItems] = useState<Item[] | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Item | null>(null);

  useEffect(() => {
    if (urlQuery) {
      setSearch(urlQuery);
      setPage(1);
    }
  }, [urlQuery]);

  const toggleLabelSelect = (id: string) => {
    setSelectedLabelIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const itemsQuery = useItems({
    q: search || undefined,
    categoryId: categoryId || undefined,
    archived: showArchived ? true : false,
    page,
  });

  const stockQuery = useStock({
    locationId: locationId || undefined,
    health: health || undefined,
  });

  const { data: categoriesData } = useCategories();
  const { data: brandsData } = useBrands();
  const { data: unitsData } = useUnits();
  const { data: locationsData } = useLocations();

  const categories = categoriesData?.data ?? [];
  const brands = brandsData?.data ?? [];
  const units = unitsData?.data ?? [];
  const locations = locationsData?.data ?? [];

  const categoryById = new Map(categories.map((c) => [c.id, c.name]));
  const unitById = new Map(units.map((u) => [u.id, u.symbol]));

  // Aggregate stock levels by itemId
  const stockByItem = new Map<string, StockLevel[]>();
  for (const lvl of stockQuery.data?.data ?? []) {
    const list = stockByItem.get(lvl.itemId) ?? [];
    list.push(lvl);
    stockByItem.set(lvl.itemId, list);
  }

  const rawItems = itemsQuery.data?.data ?? [];

  useEffect(() => {
    const rows = itemsQuery.data?.data;
    if (!urlItemId || !rows || rows.length === 0) return;
    const match = rows.find((entry) => entry.id === urlItemId);
    if (!match) return;
    setSelectedItem(match);
    const next = new URLSearchParams(searchParams);
    next.delete('itemId');
    setSearchParams(next, { replace: true });
  }, [urlItemId, itemsQuery.data, searchParams, setSearchParams]);

  const items =
    locationId || health
      ? rawItems.filter((item) => (stockByItem.get(item.id)?.length ?? 0) > 0)
      : rawItems;

  const openCreate = () => {
    setEditingItem(null);
    setFormOpen(true);
  };

  const openEdit = (item: Item) => {
    setSelectedItem(null);
    setEditingItem(item);
    setFormOpen(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[28px] leading-[34px] font-medium tracking-tight text-[var(--text-primary)]">
              Inventory
            </h1>
            <Badge variant="neutral" className="font-mono">
              {itemsQuery.data?.meta.total ?? items.length} SKUs
            </Badge>
          </div>
          <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
            Browse SKUs, stock availability, reorder thresholds, and location balances.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canPrintLabels && items.length > 0 && (
            <Button
              variant="secondary"
              onClick={() => {
                const chosen =
                  selectedLabelIds.size > 0
                    ? items.filter((it) => selectedLabelIds.has(it.id))
                    : items;
                setLabelItems(chosen);
              }}
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              {selectedLabelIds.size > 0
                ? `Print Labels (${selectedLabelIds.size})`
                : 'Print Labels'}
            </Button>
          )}
          {isAdmin && (
            <Button variant="secondary" onClick={() => setImportOpen(true)}>
              <Upload className="h-4 w-4" aria-hidden="true" />
              Import CSV
            </Button>
          )}
          {canEdit && (
            <Button onClick={openCreate} showArrow>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Item
            </Button>
          )}
        </div>
      </div>

      {/* Smart Filter Bar */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="w-full sm:w-64">
          <Input
            shape="pill"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search SKU, name, barcode..."
            aria-label="Search inventory"
          />
        </div>

        <div className="w-full sm:w-44">
          <Select
            shape="pill"
            aria-label="Filter by category"
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </div>

        <div className="w-full sm:w-44">
          <Select
            shape="pill"
            aria-label="Filter by warehouse"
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

        <div className="w-full sm:w-40">
          <Select
            shape="pill"
            aria-label="Filter by stock health"
            value={health}
            onChange={(e) => setHealth(e.target.value as StockHealth | '')}
          >
            <option value="">All Health</option>
            <option value="HEALTHY">Healthy</option>
            <option value="LOW">Low Stock</option>
            <option value="OUT">Out of Stock</option>
          </Select>
        </div>

        <Button
          variant={showArchived ? 'secondary' : 'ghost'}
          size="sm"
          onClick={() => setShowArchived((prev) => !prev)}
        >
          {showArchived ? 'Showing Archived' : 'Show Archived'}
        </Button>
      </div>

      {itemsQuery.isLoading ? (
        <Skeleton className="h-72 w-full" />
      ) : itemsQuery.isError ? (
        <ErrorState
          message={
            isApiError(itemsQuery.error)
              ? itemsQuery.error.message
              : 'Unable to load inventory.'
          }
          onRetry={() => void itemsQuery.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          title="No items found"
          description="Add your first SKU or adjust your active filters."
          icon={<Boxes className="h-5 w-5" aria-hidden="true" />}
          action={
            canEdit ? (
              <Button onClick={openCreate} showArrow>
                Add Item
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
                  {canPrintLabels && (
                    <th className="w-10 pl-4 py-3.5">
                      <span className="sr-only">Select for labels</span>
                    </th>
                  )}
                  <th className="px-6 py-3.5">Item</th>
                  <th className="px-4 py-3.5">Category</th>
                  <th className="px-4 py-3.5 text-right">On-hand</th>
                  <th className="px-4 py-3.5 text-right">Reserved</th>
                  <th className="px-4 py-3.5 text-right">Available</th>
                  <th className="px-4 py-3.5">Stock Bar</th>
                  <th className="px-6 py-3.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {items.map((item) => {
                  const levels = stockByItem.get(item.id) ?? [];
                  const onHand = levels.reduce((s, l) => s + l.onHand, 0);
                  const reserved = levels.reduce((s, l) => s + l.reserved, 0);
                  const available = levels.reduce((s, l) => s + l.available, 0);
                  const reorderLevel = levels[0]?.reorderLevel;
                  const worstHealth: StockHealth = levels.some((l) => l.health === 'OUT')
                    ? 'OUT'
                    : levels.some((l) => l.health === 'LOW')
                      ? 'LOW'
                      : 'HEALTHY';
                  const unitSymbol = unitById.get(item.unitId) ?? '';

                  return (
                    <tr
                      key={item.id}
                      onClick={() => setSelectedItem(item)}
                      className="h-14 cursor-pointer transition-colors hover:bg-[var(--bg-card-raised)]"
                    >
                      {canPrintLabels && (
                        <td
                          className="pl-4 py-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={selectedLabelIds.has(item.id)}
                            onChange={() => toggleLabelSelect(item.id)}
                            aria-label={`Select ${item.name} for label printing`}
                            className="h-4 w-4 rounded accent-[var(--brand-500)] cursor-pointer"
                          />
                        </td>
                      )}
                      <td className="px-6 py-2">
                        <div className="font-medium text-[var(--text-primary)]">
                          {item.name}
                        </div>
                        <div className="font-mono text-xs text-[var(--text-tertiary)]">
                          {item.sku}
                        </div>
                      </td>
                      <td className="px-4 text-[var(--text-secondary)]">
                        {categoryById.get(item.categoryId) ?? '—'}
                      </td>
                      <td className="px-4 text-right font-mono tabular-nums">
                        {onHand} {unitSymbol}
                      </td>
                      <td className="px-4 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                        {reserved}
                      </td>
                      <td className="px-4 text-right font-mono font-medium tabular-nums">
                        {available}
                      </td>
                      <td className="px-4">
                        <MiniStockBar available={available} reorderLevel={reorderLevel} />
                      </td>
                      <td className="px-6">
                        {item.archived ? (
                          <Badge variant="neutral" dot>
                            Archived
                          </Badge>
                        ) : (
                          <Badge variant={HEALTH_VARIANT[worstHealth]} dot>
                            {worstHealth}
                          </Badge>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {itemsQuery.data?.meta && (
        <Pagination
          page={itemsQuery.data.meta.page}
          limit={itemsQuery.data.meta.limit}
          total={itemsQuery.data.meta.total}
          onPageChange={setPage}
        />
      )}

      {/* Item Detail Side Sheet */}
      <Dialog
        open={Boolean(selectedItem)}
        onOpenChange={(open) => {
          if (!open) setSelectedItem(null);
        }}
      >
        <SheetContent>
          {selectedItem && (
            <ItemDetailSheet
              item={selectedItem}
              categories={categories}
              brands={brands}
              units={units}
              locations={locations}
              onEdit={openEdit}
              onPrintLabel={(it) => {
                setSelectedItem(null);
                setLabelItems([it]);
              }}
              onClose={() => setSelectedItem(null)}
            />
          )}
        </SheetContent>
      </Dialog>

      {/* Item Create/Edit Side Sheet */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <SheetContent className="max-w-xl">
          {formOpen && (
            <ItemFormSheet
              item={editingItem}
              categories={categories}
              brands={brands}
              units={units}
              locations={locations}
              onClose={() => setFormOpen(false)}
            />
          )}
        </SheetContent>
      </Dialog>

      {/* Bulk CSV Import Side Sheet */}
      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <SheetContent className="max-w-2xl">
          {importOpen && <CsvImportSheet onClose={() => setImportOpen(false)} />}
        </SheetContent>
      </Dialog>

      {/* Barcode Label Printing Sheet */}
      <Dialog
        open={Boolean(labelItems)}
        onOpenChange={(open) => {
          if (!open) setLabelItems(null);
        }}
      >
        <SheetContent className="max-w-2xl">
          {labelItems && (
            <BarcodeLabelSheet
              items={labelItems}
              onClose={() => setLabelItems(null)}
            />
          )}
        </SheetContent>
      </Dialog>
    </div>
  );
}

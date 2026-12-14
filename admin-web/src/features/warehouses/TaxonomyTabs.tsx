import { useState } from 'react';
import { Pencil, Plus, Tag } from 'lucide-react';
import { isApiError } from '../../api/errors';
import {
  Badge,
  Button,
  Card,
  Dialog,
  DialogContent,
  DialogHeader,
  EmptyState,
  ErrorState,
  FormField,
  Input,
  Select,
  Skeleton,
} from '../../components/ui';
import {
  useBrands,
  useCategories,
  useCreateBrand,
  useCreateCategory,
  useCreateUnit,
  useUnits,
  useUpdateBrand,
  useUpdateCategory,
  useUpdateUnit,
  type Brand,
  type Category,
  type Unit,
} from './master-data-api';

export function CategoriesTab({ search }: { search: string }) {
  const { data, isLoading, isError, error, refetch } = useCategories(search || undefined);
  const createCategory = useCreateCategory();
  const updateCategory = useUpdateCategory();

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [name, setName] = useState('');
  const [parentId, setParentId] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setParentId('');
    setFormError(null);
    setOpen(true);
  };

  const openEdit = (cat: Category) => {
    setEditing(cat);
    setName(cat.name);
    setParentId(cat.parentId ?? '');
    setFormError(null);
    setOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!name.trim()) {
      setFormError('Category name is required.');
      return;
    }
    try {
      if (editing) {
        await updateCategory.mutateAsync({
          id: editing.id,
          input: { name: name.trim(), parentId: parentId || null },
        });
      } else {
        await createCategory.mutateAsync({
          name: name.trim(),
          parentId: parentId || undefined,
        });
      }
      setOpen(false);
    } catch (err) {
      setFormError(isApiError(err) ? err.message : 'Unable to save category.');
    }
  };

  if (isLoading) return <Skeleton className="h-48 w-full" />;
  if (isError) {
    return (
      <ErrorState
        message={isApiError(error) ? error.message : 'Unable to load categories.'}
        onRetry={() => void refetch()}
      />
    );
  }

  const categories = data?.data ?? [];
  const byId = new Map(categories.map((c) => [c.id, c.name]));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-[13px] text-[var(--text-secondary)]">
          {categories.length} {categories.length === 1 ? 'category' : 'categories'}
        </p>
        <Button onClick={openCreate} showArrow>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add Category
        </Button>
      </div>

      {categories.length === 0 ? (
        <EmptyState
          title="No categories yet"
          description="Group SKUs by category for faster filtering and reporting."
          icon={<Tag className="h-5 w-5" aria-hidden="true" />}
          action={<Button onClick={openCreate} showArrow>Add Category</Button>}
        />
      ) : (
        <Card className="overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[var(--border-hairline)] text-xs font-medium text-[var(--text-secondary)]">
              <tr>
                <th className="px-6 py-3.5">Name</th>
                <th className="px-6 py-3.5">Parent</th>
                <th className="px-6 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {categories.map((cat) => (
                <tr key={cat.id} className="h-14 transition-colors hover:bg-[var(--bg-card-raised)]">
                  <td className="px-6 font-medium text-[var(--text-primary)]">{cat.name}</td>
                  <td className="px-6 text-[var(--text-secondary)]">
                    {cat.parentId ? (byId.get(cat.parentId) ?? cat.parentId) : '—'}
                  </td>
                  <td className="px-6 text-right">
                    <Button variant="ghost" size="sm" onClick={() => openEdit(cat)}>
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      Edit
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader title={editing ? 'Edit Category' : 'Add Category'} />
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            {formError && (
              <div
                role="alert"
                className="rounded-[var(--radius-inner)] bg-[var(--critical-bg)] px-4 py-2.5 text-xs text-[var(--critical)]"
              >
                {formError}
              </div>
            )}
            <FormField label="Category name" required>
              {({ id }) => (
                <Input
                  id={id}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Power Tools"
                />
              )}
            </FormField>
            <FormField label="Parent category (optional)">
              {({ id }) => (
                <Select id={id} value={parentId} onChange={(e) => setParentId(e.target.value)}>
                  <option value="">None</option>
                  {categories
                    .filter((c) => c.id !== editing?.id)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </Select>
              )}
            </FormField>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                showArrow
                loading={createCategory.isPending || updateCategory.isPending}
              >
                {editing ? 'Save Changes' : 'Create Category'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function BrandsTab({ search }: { search: string }) {
  const { data, isLoading, isError, error, refetch } = useBrands(search || undefined);
  const createBrand = useCreateBrand();
  const updateBrand = useUpdateBrand();

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Brand | null>(null);
  const [name, setName] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setFormError(null);
    setOpen(true);
  };

  const openEdit = (brand: Brand) => {
    setEditing(brand);
    setName(brand.name);
    setFormError(null);
    setOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!name.trim()) {
      setFormError('Brand name is required.');
      return;
    }
    try {
      if (editing) {
        await updateBrand.mutateAsync({ id: editing.id, name: name.trim() });
      } else {
        await createBrand.mutateAsync({ name: name.trim() });
      }
      setOpen(false);
    } catch (err) {
      setFormError(isApiError(err) ? err.message : 'Unable to save brand.');
    }
  };

  if (isLoading) return <Skeleton className="h-48 w-full" />;
  if (isError) {
    return (
      <ErrorState
        message={isApiError(error) ? error.message : 'Unable to load brands.'}
        onRetry={() => void refetch()}
      />
    );
  }

  const brands = data?.data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-[13px] text-[var(--text-secondary)]">
          {brands.length} {brands.length === 1 ? 'brand' : 'brands'}
        </p>
        <Button onClick={openCreate} showArrow>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add Brand
        </Button>
      </div>

      {brands.length === 0 ? (
        <EmptyState
          title="No brands yet"
          description="Add brands to associate with inventory items."
          action={<Button onClick={openCreate} showArrow>Add Brand</Button>}
        />
      ) : (
        <Card className="overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[var(--border-hairline)] text-xs font-medium text-[var(--text-secondary)]">
              <tr>
                <th className="px-6 py-3.5">Brand Name</th>
                <th className="px-6 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {brands.map((brand) => (
                <tr key={brand.id} className="h-14 transition-colors hover:bg-[var(--bg-card-raised)]">
                  <td className="px-6 font-medium text-[var(--text-primary)]">{brand.name}</td>
                  <td className="px-6 text-right">
                    <Button variant="ghost" size="sm" onClick={() => openEdit(brand)}>
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      Edit
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader title={editing ? 'Edit Brand' : 'Add Brand'} />
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            {formError && (
              <div
                role="alert"
                className="rounded-[var(--radius-inner)] bg-[var(--critical-bg)] px-4 py-2.5 text-xs text-[var(--critical)]"
              >
                {formError}
              </div>
            )}
            <FormField label="Brand name" required>
              {({ id }) => (
                <Input
                  id={id}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Bosch"
                />
              )}
            </FormField>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                showArrow
                loading={createBrand.isPending || updateBrand.isPending}
              >
                {editing ? 'Save Changes' : 'Create Brand'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function UnitsTab({ search }: { search: string }) {
  const { data, isLoading, isError, error, refetch } = useUnits(search || undefined);
  const createUnit = useCreateUnit();
  const updateUnit = useUpdateUnit();

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Unit | null>(null);
  const [name, setName] = useState('');
  const [symbol, setSymbol] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setSymbol('');
    setFormError(null);
    setOpen(true);
  };

  const openEdit = (unit: Unit) => {
    setEditing(unit);
    setName(unit.name);
    setSymbol(unit.symbol);
    setFormError(null);
    setOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!name.trim() || !symbol.trim()) {
      setFormError('Unit name and symbol are required.');
      return;
    }
    try {
      if (editing) {
        await updateUnit.mutateAsync({
          id: editing.id,
          input: { name: name.trim(), symbol: symbol.trim() },
        });
      } else {
        await createUnit.mutateAsync({ name: name.trim(), symbol: symbol.trim() });
      }
      setOpen(false);
    } catch (err) {
      setFormError(isApiError(err) ? err.message : 'Unable to save unit.');
    }
  };

  if (isLoading) return <Skeleton className="h-48 w-full" />;
  if (isError) {
    return (
      <ErrorState
        message={isApiError(error) ? error.message : 'Unable to load units.'}
        onRetry={() => void refetch()}
      />
    );
  }

  const units = data?.data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-[13px] text-[var(--text-secondary)]">
          {units.length} {units.length === 1 ? 'unit' : 'units'}
        </p>
        <Button onClick={openCreate} showArrow>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add Unit
        </Button>
      </div>

      {units.length === 0 ? (
        <EmptyState
          title="No units of measure yet"
          description="Define units such as Piece (pcs), Box (box), or Kilogram (kg)."
          action={<Button onClick={openCreate} showArrow>Add Unit</Button>}
        />
      ) : (
        <Card className="overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[var(--border-hairline)] text-xs font-medium text-[var(--text-secondary)]">
              <tr>
                <th className="px-6 py-3.5">Unit Name</th>
                <th className="px-6 py-3.5">Symbol</th>
                <th className="px-6 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {units.map((unit) => (
                <tr key={unit.id} className="h-14 transition-colors hover:bg-[var(--bg-card-raised)]">
                  <td className="px-6 font-medium text-[var(--text-primary)]">{unit.name}</td>
                  <td className="px-6">
                    <Badge variant="outline" className="font-mono">
                      {unit.symbol}
                    </Badge>
                  </td>
                  <td className="px-6 text-right">
                    <Button variant="ghost" size="sm" onClick={() => openEdit(unit)}>
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      Edit
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader title={editing ? 'Edit Unit' : 'Add Unit'} />
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            {formError && (
              <div
                role="alert"
                className="rounded-[var(--radius-inner)] bg-[var(--critical-bg)] px-4 py-2.5 text-xs text-[var(--critical)]"
              >
                {formError}
              </div>
            )}
            <FormField label="Unit name" required>
              {({ id }) => (
                <Input
                  id={id}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Piece"
                />
              )}
            </FormField>
            <FormField label="Symbol" required>
              {({ id }) => (
                <Input
                  id={id}
                  value={symbol}
                  onChange={(e) => setSymbol(e.target.value)}
                  placeholder="pcs"
                  className="font-mono"
                />
              )}
            </FormField>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                showArrow
                loading={createUnit.isPending || updateUnit.isPending}
              >
                {editing ? 'Save Changes' : 'Create Unit'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

import { useState } from 'react';
import { Boxes, Pencil, Plus, Warehouse } from 'lucide-react';
import { isApiError } from '../../api/errors';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Dialog,
  DialogContent,
  DialogHeader,
  EmptyState,
  ErrorState,
  FormField,
  Input,
  Select,
  SheetContent,
  Skeleton,
} from '../../components/ui';
import {
  useBins,
  useCreateBin,
  useCreateLocation,
  useLocations,
  useUpdateBin,
  useUpdateLocation,
  type Bin,
  type Location,
  type LocationType,
} from './master-data-api';

const LOCATION_TYPES: LocationType[] = ['WAREHOUSE', 'STORE', 'DAMAGE', 'QUARANTINE'];

export function LocationsTab({ search }: { search: string }) {
  const { data, isLoading, isError, error, refetch } = useLocations(search || undefined);
  const createLocation = useCreateLocation();
  const updateLocation = useUpdateLocation();

  const [editingLocation, setEditingLocation] = useState<Location | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [binsLocation, setBinsLocation] = useState<Location | null>(null);

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [type, setType] = useState<LocationType>('WAREHOUSE');
  const [active, setActive] = useState(true);
  const [allowNegative, setAllowNegative] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const openCreate = () => {
    setEditingLocation(null);
    setName('');
    setCode('');
    setType('WAREHOUSE');
    setActive(true);
    setAllowNegative(false);
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (loc: Location) => {
    setEditingLocation(loc);
    setName(loc.name);
    setCode(loc.code);
    setType(loc.type);
    setActive(loc.active);
    setAllowNegative(loc.allowNegative);
    setFormError(null);
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!name.trim() || !code.trim()) {
      setFormError('Name and code are required.');
      return;
    }

    try {
      if (editingLocation) {
        await updateLocation.mutateAsync({
          id: editingLocation.id,
          input: { name: name.trim(), code: code.trim(), type, active, allowNegative },
        });
      } else {
        await createLocation.mutateAsync({
          name: name.trim(),
          code: code.trim(),
          type,
          active,
          allowNegative,
        });
      }
      setFormOpen(false);
    } catch (err) {
      setFormError(isApiError(err) ? err.message : 'Unable to save location.');
    }
  };

  if (isLoading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, idx) => (
          <Skeleton key={idx} className="h-44 w-full" />
        ))}
      </div>
    );
  }

  if (isError) {
    return (
      <ErrorState
        message={isApiError(error) ? error.message : 'Unable to load locations.'}
        onRetry={() => void refetch()}
      />
    );
  }

  const locations = data?.data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-[13px] text-[var(--text-secondary)]">
          {locations.length} {locations.length === 1 ? 'location' : 'locations'}
        </p>
        <Button onClick={openCreate} showArrow>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add Location
        </Button>
      </div>

      {locations.length === 0 ? (
        <EmptyState
          title="No locations yet"
          description="Create your first warehouse or store location to organize bins and stock."
          icon={<Warehouse className="h-5 w-5" aria-hidden="true" />}
          action={
            <Button onClick={openCreate} showArrow>
              Add Location
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {locations.map((loc) => (
            <Card key={loc.id} className="flex flex-col justify-between">
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle className="text-[18px] leading-[24px]">{loc.name}</CardTitle>
                    <p className="mt-1 font-mono text-xs text-[var(--text-tertiary)]">
                      {loc.code}
                    </p>
                  </div>
                  <Badge variant={loc.active ? 'healthy' : 'neutral'} dot>
                    {loc.active ? 'Active' : 'Inactive'}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4 pt-2">
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant="info">{loc.type}</Badge>
                  {loc.allowNegative && <Badge variant="warning">Allow Negative</Badge>}
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setBinsLocation(loc)}
                  >
                    <Boxes className="h-3.5 w-3.5" aria-hidden="true" />
                    Bins
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => openEdit(loc)}
                    aria-label={`Edit ${loc.name}`}
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    Edit
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Create / Edit Location Dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent>
          <DialogHeader
            title={editingLocation ? 'Edit Location' : 'Add Location'}
            description="Configure warehouse, store, or quarantine location settings."
          />
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            {formError && (
              <div
                role="alert"
                className="rounded-[var(--radius-inner)] bg-[var(--critical-bg)] px-4 py-2.5 text-xs text-[var(--critical)]"
              >
                {formError}
              </div>
            )}
            <FormField label="Name" required>
              {({ id }) => (
                <Input
                  id={id}
                  maxLength={120}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Main Warehouse"
                />
              )}
            </FormField>
            <FormField label="Code" required>
              {({ id }) => (
                <Input
                  id={id}
                  maxLength={24}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="WH-MAIN"
                  className="font-mono"
                />
              )}
            </FormField>
            <FormField label="Type" required>
              {({ id }) => (
                <Select
                  id={id}
                  value={type}
                  onChange={(e) => setType(e.target.value as LocationType)}
                >
                  {LOCATION_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </Select>
              )}
            </FormField>

            <div className="flex flex-col gap-2.5 pt-1">
              <label className="flex items-center gap-2.5 text-sm text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="h-4 w-4 rounded accent-[var(--brand-500)]"
                />
                Location is active
              </label>
              <label className="flex items-center gap-2.5 text-sm text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={allowNegative}
                  onChange={(e) => setAllowNegative(e.target.checked)}
                  className="h-4 w-4 rounded accent-[var(--brand-500)]"
                />
                Allow negative stock
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={() => setFormOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                showArrow
                loading={createLocation.isPending || updateLocation.isPending}
              >
                {editingLocation ? 'Save Changes' : 'Create Location'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Bins Side Sheet */}
      <Dialog
        open={Boolean(binsLocation)}
        onOpenChange={(open) => {
          if (!open) setBinsLocation(null);
        }}
      >
        <SheetContent>
          {binsLocation && <BinsSheet location={binsLocation} />}
        </SheetContent>
      </Dialog>
    </div>
  );
}

function BinsSheet({ location }: { location: Location }) {
  const [binSearch, setBinSearch] = useState('');
  const { data, isLoading, isError, error, refetch } = useBins(
    location.id,
    binSearch || undefined,
  );
  const createBin = useCreateBin(location.id);
  const updateBin = useUpdateBin(location.id);

  const [newCode, setNewCode] = useState('');
  const [editingBin, setEditingBin] = useState<Bin | null>(null);
  const [editCode, setEditCode] = useState('');
  const [binError, setBinError] = useState<string | null>(null);

  const handleAddBin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBinError(null);
    if (!newCode.trim()) return;
    try {
      await createBin.mutateAsync(newCode.trim());
      setNewCode('');
    } catch (err) {
      setBinError(isApiError(err) ? err.message : 'Unable to create bin.');
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBin || !editCode.trim()) return;
    setBinError(null);
    try {
      await updateBin.mutateAsync({ binId: editingBin.id, code: editCode.trim() });
      setEditingBin(null);
    } catch (err) {
      setBinError(isApiError(err) ? err.message : 'Unable to update bin.');
    }
  };

  const bins = data?.data ?? [];

  return (
    <div className="space-y-5">
      <DialogHeader
        title={`Bins · ${location.name}`}
        description={`Location code: ${location.code}`}
      />

      {binError && (
        <div
          role="alert"
          className="rounded-[var(--radius-inner)] bg-[var(--critical-bg)] px-4 py-2.5 text-xs text-[var(--critical)]"
        >
          {binError}
        </div>
      )}

      <form onSubmit={(e) => void handleAddBin(e)} className="flex gap-2">
        <Input
          maxLength={24}
          value={newCode}
          onChange={(e) => setNewCode(e.target.value)}
          placeholder="New bin code (e.g. A-01-02)"
          aria-label="New bin code"
          className="font-mono"
        />
        <Button type="submit" loading={createBin.isPending}>
          Add
        </Button>
      </form>

      <Input
        shape="pill"
        value={binSearch}
        onChange={(e) => setBinSearch(e.target.value)}
        placeholder="Filter bins..."
        aria-label="Filter bins"
      />

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : isError ? (
        <ErrorState
          message={isApiError(error) ? error.message : 'Unable to load bins.'}
          onRetry={() => void refetch()}
        />
      ) : bins.length === 0 ? (
        <EmptyState
          title="No bins found"
          description="Add a bin code above to organize stock inside this location."
        />
      ) : (
        <ul className="divide-y divide-[var(--border-hairline)] rounded-[var(--radius-inner)] border border-[var(--border-hairline)] bg-[var(--bg-card-raised)]">
          {bins.map((bin) => (
            <li key={bin.id} className="flex items-center justify-between gap-2 px-4 py-3">
              {editingBin?.id === bin.id ? (
                <form
                  onSubmit={(e) => void handleSaveEdit(e)}
                  className="flex flex-1 items-center gap-2"
                >
                  <Input
                    value={editCode}
                    onChange={(e) => setEditCode(e.target.value)}
                    className="h-9 font-mono"
                    aria-label="Edit bin code"
                  />
                  <Button type="submit" size="sm" loading={updateBin.isPending}>
                    Save
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setEditingBin(null)}
                  >
                    Cancel
                  </Button>
                </form>
              ) : (
                <>
                  <span className="font-mono text-sm font-medium text-[var(--text-primary)]">
                    {bin.code}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setEditingBin(bin);
                      setEditCode(bin.code);
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    Rename
                  </Button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

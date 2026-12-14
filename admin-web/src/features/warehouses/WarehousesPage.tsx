import { useState } from 'react';
import { cn, Input } from '../../components/ui';
import { LocationsTab } from './LocationsTab';
import { BrandsTab, CategoriesTab, UnitsTab } from './TaxonomyTabs';

type MasterTab = 'locations' | 'categories' | 'brands' | 'units';

const TABS: Array<{ id: MasterTab; label: string }> = [
  { id: 'locations', label: 'Warehouses & Bins' },
  { id: 'categories', label: 'Categories' },
  { id: 'brands', label: 'Brands' },
  { id: 'units', label: 'Units' },
];

export function WarehousesPage() {
  const [tab, setTab] = useState<MasterTab>('locations');
  const [search, setSearch] = useState('');

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[28px] leading-[34px] font-medium tracking-tight text-[var(--text-primary)]">
            Warehouses & Master Data
          </h1>
          <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
            Manage locations, bins, categories, brands, and units of measure.
          </p>
        </div>

        <div className="w-full sm:w-72">
          <Input
            shape="pill"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search..."
            aria-label="Search master data"
          />
        </div>
      </div>

      {/* Pill Tabs */}
      <div
        role="tablist"
        aria-label="Master data sections"
        className="inline-flex flex-wrap gap-1 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-1.5 shadow-[var(--shadow-card)]"
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              'h-9 max-lg:min-h-[44px] rounded-[var(--radius-pill)] px-4 text-xs font-medium transition-all duration-[var(--dur-fast)] ease-[var(--ease-soft)] active:scale-[0.98] cursor-pointer',
              tab === t.id
                ? 'bg-[var(--bg-card-raised)] text-[var(--text-primary)] shadow-[var(--shadow-card)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'locations' && <LocationsTab search={search} />}
      {tab === 'categories' && <CategoriesTab search={search} />}
      {tab === 'brands' && <BrandsTab search={search} />}
      {tab === 'units' && <UnitsTab search={search} />}
    </div>
  );
}

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { isApiError } from '../../api/errors';
import { MovementsBarChart } from '../../components/charts/MovementsBarChart';
import { StockHealthDonut } from '../../components/charts/StockHealthDonut';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  MiniStockBar,
  Select,
  Skeleton,
} from '../../components/ui';
import { useLocations } from '../warehouses';
import { useDashboardSummary } from './dashboard-api';

export function DashboardPage() {
  const [locationId, setLocationId] = useState('');
  const summaryQuery = useDashboardSummary(locationId || undefined);
  const { data: locationsData } = useLocations();

  const locations = locationsData?.data ?? [];
  const locationById = new Map(locations.map((l) => [l.id, l.name]));

  if (summaryQuery.isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-64" />
        <div className="grid gap-4 lg:grid-cols-12">
          <Skeleton className="h-44 lg:col-span-6" />
          <Skeleton className="h-44 lg:col-span-6" />
          <Skeleton className="h-72 lg:col-span-5" />
          <Skeleton className="h-72 lg:col-span-7" />
        </div>
      </div>
    );
  }

  if (summaryQuery.isError) {
    return (
      <ErrorState
        message={
          isApiError(summaryQuery.error)
            ? summaryQuery.error.message
            : 'Unable to load dashboard summary.'
        }
        onRetry={() => void summaryQuery.refetch()}
      />
    );
  }

  const summary = summaryQuery.data?.data;
  if (!summary) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[28px] leading-[34px] font-medium tracking-tight text-[var(--text-primary)]">
            Dashboard
          </h1>
          <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
            Real-time inventory value, stock health, and items needing attention.
          </p>
        </div>

        <div className="w-full sm:w-56">
          <Select
            shape="pill"
            aria-label="Filter dashboard by location"
            value={locationId}
            onChange={(e) => setLocationId(e.target.value)}
          >
            <option value="">All Locations</option>
            {locations.map((loc) => (
              <option key={loc.id} value={loc.id}>
                {loc.name}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {/* Bento Grid */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Inventory Value Hero */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Inventory Value</CardTitle>
              <Badge variant="info" className="font-mono">
                {summary.skuCount} SKUs
              </Badge>
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-[48px] leading-[52px] font-light tracking-[-0.02em] tabular-nums text-[var(--text-primary)] sm:text-[64px] sm:leading-[68px]">
              {summary.stockValue}
            </p>
          </CardContent>
        </Card>

        {/* Pending Approvals */}
        <Card className="flex flex-col justify-between lg:col-span-5">
          <CardHeader>
            <CardTitle>Pending Approvals</CardTitle>
          </CardHeader>
          <CardContent className="flex items-end justify-between gap-4">
            <p className="text-[48px] leading-[52px] font-light tracking-[-0.02em] tabular-nums text-[var(--text-primary)] sm:text-[64px] sm:leading-[68px]">
              {summary.pendingApprovals}
            </p>
            <Link to="/approvals">
              <Button showArrow>Review</Button>
            </Link>
          </CardContent>
        </Card>

        {/* Stock Health Donut */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Stock Health</CardTitle>
          </CardHeader>
          <CardContent>
            <StockHealthDonut
              healthy={summary.health.healthy}
              low={summary.health.low}
              out={summary.health.out}
              totalSkus={summary.skuCount}
            />
          </CardContent>
        </Card>

        {/* In / Out Movement Bars */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>Daily In / Out Movements</CardTitle>
              <div className="flex items-center gap-3 text-xs text-[var(--text-secondary)]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[var(--healthy)]" />
                  Inbound
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[var(--brand-500)]" />
                  Outbound
                </span>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <MovementsBarChart data={summary.movementsByDay} />
          </CardContent>
        </Card>

        {/* Low Stock Attention Cards */}
        <Card className="lg:col-span-12">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>Low Stock Attention</CardTitle>
              <Link to="/inventory">
                <Button variant="secondary" size="sm" showArrow>
                  View Inventory
                </Button>
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            {summary.lowStock.length === 0 ? (
              <EmptyState
                title="All SKUs healthy"
                description="No items are currently below their reorder level."
              />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {summary.lowStock.map((lvl) => (
                  <div
                    key={`${lvl.itemId}-${lvl.locationId}`}
                    className="rounded-[var(--radius-inner)] border border-[var(--border-hairline)] bg-[var(--bg-card-raised)] p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                          {lvl.itemName}
                        </p>
                        <p className="truncate font-mono text-xs text-[var(--text-tertiary)]">
                          {lvl.sku} · {locationById.get(lvl.locationId) ?? lvl.locationId}
                        </p>
                      </div>
                      <Badge
                        variant={lvl.health === 'OUT' ? 'critical' : 'warning'}
                        dot
                      >
                        {lvl.health}
                      </Badge>
                    </div>
                    <MiniStockBar
                      available={lvl.available}
                      reorderLevel={lvl.reorderLevel}
                    />
                    <div className="flex justify-between font-mono text-xs text-[var(--text-secondary)]">
                      <span>Avail: {lvl.available}</span>
                      {lvl.reorderLevel !== undefined && (
                        <span>Reorder: {lvl.reorderLevel}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

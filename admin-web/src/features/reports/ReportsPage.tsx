import { useState } from 'react';
import { Download, FileBarChart } from 'lucide-react';
import { isApiError } from '../../api/errors';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FormField,
  Input,
  Select,
  useToast,
} from '../../components/ui';
import { useAuth } from '../auth';
import { useLocations } from '../warehouses';
import { downloadCsvReport, type ReportKind } from './reports-api';

const REPORT_CARDS: Array<{
  kind: ReportKind;
  title: string;
  description: string;
}> = [
  {
    kind: 'stock',
    title: 'Current Stock Snapshot',
    description: 'On-hand, reserved, available, damaged, and stock health per SKU and location.',
  },
  {
    kind: 'movements',
    title: 'Stock Movements Ledger',
    description: 'Full movement history with user, quantity, and timestamps (supports date range).',
  },
  {
    kind: 'low-stock',
    title: 'Low Stock Report',
    description: 'Items at or below reorder threshold requiring replenishment.',
  },
];

export function ReportsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const canExport = user?.role === 'ADMIN' || user?.permissions.exportData;

  const { data: locationsData } = useLocations();
  const locations = locationsData?.data ?? [];

  const [locationId, setLocationId] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [downloading, setDownloading] = useState<ReportKind | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleDownload = async (kind: ReportKind) => {
    setErrorMessage(null);
    setDownloading(kind);
    try {
      await downloadCsvReport(kind, {
        locationId: locationId || undefined,
        from: fromDate || undefined,
        to: toDate || undefined,
      });
      showToast('CSV report download started.', 'success');
    } catch (err) {
      setErrorMessage(
        isApiError(err) ? err.message : 'Unable to download CSV report.',
      );
    } finally {
      setDownloading(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[28px] leading-[34px] font-medium tracking-tight text-[var(--text-primary)]">
          Reports
        </h1>
        <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
          Export authenticated CSV snapshots for inventory, movements, and low-stock items.
        </p>
      </div>

      {!canExport && (
        <div
          role="status"
          className="rounded-[var(--radius-inner)] bg-[var(--warning-bg)] px-4 py-3 text-xs text-[var(--warning)]"
        >
          Your account requires admin role or exportData permission to download CSV reports.
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="rounded-[var(--radius-inner)] bg-[var(--critical-bg)] px-4 py-3 text-xs text-[var(--critical)]"
        >
          {errorMessage}
        </div>
      )}

      {/* Filters */}
      <Card>
        <CardContent className="grid gap-4 pt-5 sm:grid-cols-3">
          <FormField label="Location (optional)">
            {({ id }) => (
              <Select
                id={id}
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
            )}
          </FormField>

          <FormField label="Movements From (optional)">
            {({ id }) => (
              <Input
                id={id}
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
              />
            )}
          </FormField>

          <FormField label="Movements To (optional)">
            {({ id }) => (
              <Input
                id={id}
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
              />
            )}
          </FormField>
        </CardContent>
      </Card>

      {/* Report Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {REPORT_CARDS.map((card) => (
          <Card key={card.kind} className="flex flex-col justify-between">
            <CardHeader>
              <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-[var(--brand-100)] text-[var(--brand-500)]">
                <FileBarChart className="h-5 w-5" aria-hidden="true" />
              </div>
              <CardTitle className="text-[18px] leading-[24px]">{card.title}</CardTitle>
              <CardDescription>{card.description}</CardDescription>
            </CardHeader>
            <CardContent className="pt-2">
              <Button
                className="w-full"
                showArrow
                disabled={!canExport}
                loading={downloading === card.kind}
                onClick={() => void handleDownload(card.kind)}
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Download CSV
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

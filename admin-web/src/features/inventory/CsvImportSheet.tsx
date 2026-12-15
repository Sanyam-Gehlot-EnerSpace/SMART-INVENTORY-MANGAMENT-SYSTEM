import { useState, type ChangeEvent } from 'react';
import { Download, FileSpreadsheet, Upload } from 'lucide-react';
import { useIdempotencyKey } from '../../api/use-idempotency-key';
import { isApiError } from '../../api/errors';
import { Badge, Button, DialogHeader } from '../../components/ui';
import {
  useCommitItemsImport,
  usePreviewItemsImport,
  type CsvImportPreviewResult,
} from './inventory-api';

const TEMPLATE_CSV = [
  'sku,name,barcode,category,brand,unit,costPrice,sellingPrice',
  'SKU-101,Safety Helmet,8901234567101,Safety,Acme,pcs,15.00,29.99',
  'SKU-102,LED Work Light,,Electrical,,pcs,24.50,49.00',
].join('\n');

export function CsvImportSheet({ onClose }: { onClose: () => void }) {
  const [csv, setCsv] = useState('');
  const [preview, setPreview] = useState<CsvImportPreviewResult | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const previewMutation = usePreviewItemsImport();
  const commitMutation = useCommitItemsImport();
  const { getKey, markServerRejected } = useIdempotencyKey(csv);

  const downloadTemplate = () => {
    const blob = new Blob([TEMPLATE_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'items-import-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsv(text);
    setPreview(null);
    setServerError(null);
    setSuccessMessage(null);
  };

  const handlePreview = async () => {
    setServerError(null);
    setSuccessMessage(null);
    try {
      const res = await previewMutation.mutateAsync(csv);
      setPreview(res.data);
    } catch (err) {
      setPreview(null);
      setServerError(isApiError(err) ? err.message : 'Unable to preview CSV.');
    }
  };

  const handleCommit = async () => {
    setServerError(null);
    try {
      const res = await commitMutation.mutateAsync({
        csv,
        idempotencyKey: getKey('COMMIT'),
      });
      setSuccessMessage(`Imported ${res.data.createdCount} items.`);
      window.setTimeout(onClose, 300);
    } catch (err) {
      if (isApiError(err)) {
        markServerRejected('COMMIT');
        setServerError(err.message);
      } else {
        setServerError('Unable to import items.');
      }
    }
  };

  return (
    <div className="space-y-5">
      <DialogHeader
        title="Import Items from CSV"
        description="Upload or paste a CSV file, preview resolved categories and units, and fix row errors before importing."
      />

      <div className="flex flex-wrap items-center gap-2.5">
        <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-[var(--radius-pill)] border border-[var(--border-hairline)] bg-[var(--bg-card-raised)] px-4 text-xs font-medium text-[var(--text-primary)] shadow-[var(--shadow-card)] hover:bg-[var(--bg-muted)]">
          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Choose CSV File</span>
          <input
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            aria-label="Upload CSV file"
            onChange={(e) => void handleFileChange(e)}
          />
        </label>

        <Button type="button" variant="secondary" size="sm" onClick={downloadTemplate}>
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Download Template
        </Button>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="csv-import-textarea"
          className="text-xs font-medium text-[var(--text-secondary)]"
        >
          CSV Content (columns: sku, name, barcode, category, brand, unit, costPrice, sellingPrice)
        </label>
        <textarea
          id="csv-import-textarea"
          rows={6}
          value={csv}
          onChange={(e) => {
            setCsv(e.target.value);
            setPreview(null);
            setServerError(null);
          }}
          placeholder={TEMPLATE_CSV}
          className="w-full rounded-[var(--radius-inner)] border border-[var(--border-hairline)] bg-[var(--bg-card-raised)] p-3 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)]"
        />
      </div>

      {serverError && (
        <div
          role="alert"
          className="rounded-[var(--radius-inner)] bg-[var(--critical-bg)] px-4 py-3 text-xs text-[var(--critical)]"
        >
          {serverError}
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="rounded-[var(--radius-inner)] bg-[var(--healthy-bg)] px-4 py-3 text-xs text-[var(--healthy)]"
        >
          {successMessage}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2.5">
        <Button
          type="button"
          variant="secondary"
          loading={previewMutation.isPending}
          disabled={csv.trim().length === 0 || commitMutation.isPending}
          onClick={() => void handlePreview()}
        >
          <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
          Preview CSV
        </Button>

        <Button
          type="button"
          showArrow
          loading={commitMutation.isPending}
          disabled={!preview || preview.errorCount > 0 || preview.validCount === 0}
          onClick={() => void handleCommit()}
        >
          Import {preview?.validCount ?? 0} Items
        </Button>
      </div>

      {preview && (
        <div className="space-y-4 border-t border-[var(--border-hairline)] pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="neutral" className="font-mono">
              Total: {preview.totalRows}
            </Badge>
            <Badge variant="healthy" className="font-mono">
              Valid: {preview.validCount}
            </Badge>
            <Badge variant={preview.errorCount > 0 ? 'critical' : 'neutral'} className="font-mono">
              Errors: {preview.errorCount}
            </Badge>
          </div>

          {preview.errors.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-medium text-[var(--critical)]">
                Row Errors (fix before importing)
              </h3>
              <div className="max-h-48 overflow-auto rounded-[var(--radius-inner)] border border-[var(--border-hairline)] bg-[var(--bg-card-raised)]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[var(--border-hairline)] text-[var(--text-secondary)]">
                    <tr>
                      <th className="px-3 py-2">Row</th>
                      <th className="px-3 py-2">SKU</th>
                      <th className="px-3 py-2">Field</th>
                      <th className="px-3 py-2">Error</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {preview.errors.map((err, i) => (
                      <tr key={`${err.row}-${err.field}-${i}`}>
                        <td className="px-3 py-2 font-mono">{err.row}</td>
                        <td className="px-3 py-2 font-mono">{err.sku ?? '—'}</td>
                        <td className="px-3 py-2 font-mono">{err.field}</td>
                        <td className="px-3 py-2 text-[var(--critical)]">{err.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {preview.validRows.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-medium text-[var(--text-secondary)]">
                Valid Rows Preview ({preview.validRows.length})
              </h3>
              <div className="max-h-48 overflow-auto rounded-[var(--radius-inner)] border border-[var(--border-hairline)] bg-[var(--bg-card-raised)]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[var(--border-hairline)] text-[var(--text-secondary)]">
                    <tr>
                      <th className="px-3 py-2">SKU</th>
                      <th className="px-3 py-2">Name</th>
                      <th className="px-3 py-2">Category</th>
                      <th className="px-3 py-2">Unit</th>
                      <th className="px-3 py-2 text-right">Sell</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {preview.validRows.map((row) => (
                      <tr key={row.row}>
                        <td className="px-3 py-2 font-mono">{row.sku}</td>
                        <td className="px-3 py-2">{row.name}</td>
                        <td className="px-3 py-2">{row.categoryName}</td>
                        <td className="px-3 py-2 font-mono">{row.unitSymbol}</td>
                        <td className="px-3 py-2 text-right font-mono">
                          {row.sellingPrice ?? '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

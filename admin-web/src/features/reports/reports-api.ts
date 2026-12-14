import { apiFetch } from '../../api/client';
import { ApiError, type ApiErrorResponse } from '../../api/errors';

export type ReportKind = 'stock' | 'movements' | 'low-stock';

export interface ReportFilters {
  locationId?: string;
  from?: string;
  to?: string;
}

function buildReportUrl(kind: ReportKind, filters: ReportFilters): string {
  const params = new URLSearchParams();
  if (filters.locationId) params.set('locationId', filters.locationId);
  if (kind === 'movements') {
    if (filters.from) params.set('from', new Date(`${filters.from}T00:00:00.000Z`).toISOString());
    if (filters.to) params.set('to', new Date(`${filters.to}T23:59:59.999Z`).toISOString());
  }
  const qs = params.toString();
  return `/reports/${kind}.csv${qs ? `?${qs}` : ''}`;
}

export async function downloadCsvReport(
  kind: ReportKind,
  filters: ReportFilters = {},
): Promise<void> {
  const path = buildReportUrl(kind, filters);
  const response = await apiFetch(path, {
    method: 'GET',
    headers: { Accept: 'text/csv' },
  });

  if (!response.ok) {
    let payload: Partial<ApiErrorResponse> | undefined;
    try {
      payload = (await response.json()) as Partial<ApiErrorResponse>;
    } catch {
      payload = undefined;
    }
    throw new ApiError({
      status: response.status,
      code: payload?.error?.code,
      message: payload?.error?.message,
      details: payload?.error?.details,
    });
  }

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = `${kind}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

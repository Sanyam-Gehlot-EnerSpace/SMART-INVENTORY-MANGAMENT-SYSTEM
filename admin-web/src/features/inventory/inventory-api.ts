import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, apiRequest, createIdempotencyKey } from '../../api/client';
import { ApiError, type ApiErrorResponse } from '../../api/errors';
import { compressImageForUpload } from '../../lib/compress-image';
import type { components, operations } from '../../api/schema';

export type Item = components['schemas']['Item'];
export type CreateItemInput = components['schemas']['CreateItemInput'];
export type UpdateItemInput = components['schemas']['UpdateItemInput'];
export type ReorderRule = components['schemas']['ReorderRule'];
export type StockLevel = components['schemas']['StockLevel'];
export type StockHealth = components['schemas']['StockHealth'];
export type Movement = components['schemas']['Movement'];
export type OpeningLine = components['schemas']['Line'];
export type CsvImportPreviewResult = components['schemas']['CsvImportPreviewResult'];
export type CsvImportCommitResult = components['schemas']['CsvImportCommitResult'];

type ListItemsResponse =
  operations['listItems']['responses']['200']['content']['application/json'];
type ItemResponse =
  operations['createItem']['responses']['201']['content']['application/json'];
type ReorderRulesResponse =
  operations['setItemReorderRules']['responses']['200']['content']['application/json'];
type ListStockResponse =
  operations['listStock']['responses']['200']['content']['application/json'];
type ListMovementsResponse =
  operations['listMovements']['responses']['200']['content']['application/json'];
type OpeningStockResponse =
  operations['postOpeningStock']['responses']['201']['content']['application/json'];
type CsvPreviewResponse =
  operations['previewItemsImport']['responses']['200']['content']['application/json'];
type CsvCommitResponse =
  operations['commitItemsImport']['responses']['201']['content']['application/json'];
type UploadResponse =
  operations['uploadFile']['responses']['201']['content']['application/json'];
type GenerateBarcodeResponse =
  operations['generateItemBarcode']['responses']['200']['content']['application/json'];

export async function uploadItemImage(file: File): Promise<string> {
  const readyFile = await compressImageForUpload(file);
  const body = new FormData();
  body.append('file', readyFile);
  const response = await apiFetch('/uploads', {
    method: 'POST',
    body,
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
  const json = (await response.json()) as UploadResponse;
  return json.data.url;
}

function buildQuery(params: Record<string, string | number | boolean | undefined>): string {
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') {
      search.set(k, String(v));
    }
  }
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export function useItems(filters: {
  q?: string;
  categoryId?: string;
  archived?: boolean;
  page?: number;
}) {
  return useQuery({
    queryKey: ['items', filters],
    queryFn: () =>
      apiRequest<ListItemsResponse>(
        `/items${buildQuery({
          page: filters.page ?? 1,
          limit: 50,
          q: filters.q,
          categoryId: filters.categoryId,
          archived: filters.archived,
        })}`,
      ),
  });
}

export function useSearchItems(query: string, enabled = true) {
  const trimmed = query.trim();
  return useQuery({
    queryKey: ['items', 'search', trimmed],
    enabled: enabled && trimmed.length > 0,
    queryFn: () =>
      apiRequest<ListItemsResponse>(
        `/items${buildQuery({
          page: 1,
          limit: 8,
          q: trimmed,
          archived: false,
        })}`,
      ),
  });
}

export function useStock(filters: {
  q?: string;
  locationId?: string;
  itemId?: string;
  health?: StockHealth;
  page?: number;
}) {
  return useQuery({
    queryKey: ['stock', filters],
    queryFn: () =>
      apiRequest<ListStockResponse>(
        `/stock${buildQuery({
          page: filters.page ?? 1,
          limit: 100,
          q: filters.q,
          locationId: filters.locationId,
          itemId: filters.itemId,
          health: filters.health,
        })}`,
      ),
  });
}

export function useItemMovements(itemId: string | null) {
  return useQuery({
    queryKey: ['movements', itemId],
    enabled: Boolean(itemId),
    queryFn: () =>
      apiRequest<ListMovementsResponse>(
        `/stock/movements${buildQuery({ itemId: itemId ?? undefined, limit: 20 })}`,
      ),
  });
}

export function useCreateItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateItemInput) =>
      apiRequest<ItemResponse>('/items', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['items'] }),
  });
}

export function useUpdateItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateItemInput }) =>
      apiRequest<ItemResponse>(`/items/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(input),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['items'] }),
  });
}

export function useSetReorderRules() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, rules }: { id: string; rules: ReorderRule[] }) =>
      apiRequest<ReorderRulesResponse>(`/items/${id}/reorder-rules`, {
        method: 'PUT',
        body: JSON.stringify({ rules }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['stock'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function usePostOpeningStock() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      locationId,
      lines,
      idempotencyKey,
    }: {
      locationId: string;
      lines: OpeningLine[];
      idempotencyKey?: string;
    }) =>
      apiRequest<OpeningStockResponse>('/stock/opening', {
        method: 'POST',
        idempotencyKey: idempotencyKey ?? createIdempotencyKey(),
        body: JSON.stringify({ locationId, lines }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['items'] });
      void qc.invalidateQueries({ queryKey: ['stock'] });
      void qc.invalidateQueries({ queryKey: ['movements'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function usePreviewItemsImport() {
  return useMutation({
    mutationFn: (csv: string) =>
      apiRequest<CsvPreviewResponse>('/items/import/preview', {
        method: 'POST',
        body: JSON.stringify({ csv }),
      }),
  });
}

export function useCommitItemsImport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      csv,
      idempotencyKey,
    }: {
      csv: string;
      idempotencyKey?: string;
    }) =>
      apiRequest<CsvCommitResponse>('/items/import', {
        method: 'POST',
        idempotencyKey: idempotencyKey ?? createIdempotencyKey(),
        body: JSON.stringify({ csv }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['items'] }),
  });
}

export function useGenerateItemBarcode() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<GenerateBarcodeResponse>(`/items/${id}/barcode`, {
        method: 'POST',
        idempotencyKey: createIdempotencyKey(),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['items'] }),
  });
}

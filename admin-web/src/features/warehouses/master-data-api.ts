import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../../api/client';
import type { components, operations } from '../../api/schema';

export type Location = components['schemas']['Location'];
export type LocationType = components['schemas']['LocationType'];
export type LocationInput = components['schemas']['LocationInput'];
export type LocationPatchInput = components['schemas']['LocationPatchInput'];
export type Bin = components['schemas']['Bin'];
export type Category = components['schemas']['Category'];
export type Brand = components['schemas']['Brand'];
export type Unit = components['schemas']['Unit'];

type LocationsListResponse =
  operations['listLocations']['responses']['200']['content']['application/json'];
type LocationResponse =
  operations['createLocation']['responses']['201']['content']['application/json'];
type BinsListResponse =
  operations['listBins']['responses']['200']['content']['application/json'];
type BinResponse =
  operations['createBin']['responses']['201']['content']['application/json'];
type CategoriesListResponse =
  operations['listCategories']['responses']['200']['content']['application/json'];
type CategoryResponse =
  operations['createCategory']['responses']['201']['content']['application/json'];
type BrandsListResponse =
  operations['listBrands']['responses']['200']['content']['application/json'];
type BrandResponse =
  operations['createBrand']['responses']['201']['content']['application/json'];
type UnitsListResponse =
  operations['listUnits']['responses']['200']['content']['application/json'];
type UnitResponse =
  operations['createUnit']['responses']['201']['content']['application/json'];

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

export const masterDataKeys = {
  locations: (q?: string, purpose?: string) =>
    ['locations', q ?? '', purpose ?? ''] as const,
  bins: (locationId: string, q?: string) => ['bins', locationId, q ?? ''] as const,
  categories: (q?: string) => ['categories', q ?? ''] as const,
  brands: (q?: string) => ['brands', q ?? ''] as const,
  units: (q?: string) => ['units', q ?? ''] as const,
};

export function useLocations(q?: string, purpose?: 'destination') {
  return useQuery({
    queryKey: masterDataKeys.locations(q, purpose),
    queryFn: () =>
      apiRequest<LocationsListResponse>(
        `/locations${buildQuery({ limit: 100, q, purpose })}`,
      ),
    staleTime: 5 * 60_000,
  });
}

export function useCreateLocation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: LocationInput) =>
      apiRequest<LocationResponse>('/locations', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['locations'] }),
  });
}

export function useUpdateLocation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: LocationPatchInput }) =>
      apiRequest<LocationResponse>(`/locations/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(input),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['locations'] }),
  });
}

export function useBins(locationId: string | null, q?: string) {
  return useQuery({
    queryKey: masterDataKeys.bins(locationId ?? '', q),
    enabled: Boolean(locationId),
    queryFn: () =>
      apiRequest<BinsListResponse>(
        `/locations/${locationId}/bins${buildQuery({ limit: 100, q })}`,
      ),
    staleTime: 5 * 60_000,
  });
}

export function useCreateBin(locationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (code: string) =>
      apiRequest<BinResponse>(`/locations/${locationId}/bins`, {
        method: 'POST',
        body: JSON.stringify({ code }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['bins', locationId] }),
  });
}

export function useUpdateBin(locationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ binId, code }: { binId: string; code: string }) =>
      apiRequest<BinResponse>(`/locations/${locationId}/bins/${binId}`, {
        method: 'PATCH',
        body: JSON.stringify({ code }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['bins', locationId] }),
  });
}

export function useCategories(q?: string) {
  return useQuery({
    queryKey: masterDataKeys.categories(q),
    queryFn: () =>
      apiRequest<CategoriesListResponse>(`/categories${buildQuery({ limit: 100, q })}`),
    staleTime: 5 * 60_000,
  });
}

export function useCreateCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; parentId?: string }) =>
      apiRequest<CategoryResponse>('/categories', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['categories'] }),
  });
}

export function useUpdateCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: string;
      input: { name?: string; parentId?: string | null };
    }) =>
      apiRequest<CategoryResponse>(`/categories/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(input),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['categories'] }),
  });
}

export function useBrands(q?: string) {
  return useQuery({
    queryKey: masterDataKeys.brands(q),
    queryFn: () =>
      apiRequest<BrandsListResponse>(`/brands${buildQuery({ limit: 100, q })}`),
    staleTime: 5 * 60_000,
  });
}

export function useCreateBrand() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string }) =>
      apiRequest<BrandResponse>('/brands', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['brands'] }),
  });
}

export function useUpdateBrand() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      apiRequest<BrandResponse>(`/brands/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ name }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['brands'] }),
  });
}

export function useUnits(q?: string) {
  return useQuery({
    queryKey: masterDataKeys.units(q),
    queryFn: () =>
      apiRequest<UnitsListResponse>(`/units${buildQuery({ limit: 100, q })}`),
    staleTime: 5 * 60_000,
  });
}

export function useCreateUnit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; symbol: string }) =>
      apiRequest<UnitResponse>('/units', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['units'] }),
  });
}

export function useUpdateUnit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: string;
      input: { name?: string; symbol?: string };
    }) =>
      apiRequest<UnitResponse>(`/units/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(input),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['units'] }),
  });
}

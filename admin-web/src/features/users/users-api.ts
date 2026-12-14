import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../../api/client';
import type { components, operations } from '../../api/schema';

export type User = components['schemas']['User'];
export type Role = components['schemas']['Role'];
export type UserStatus = components['schemas']['UserStatus'];
export type Permissions = components['schemas']['Permissions'];
export type CreateUserInput = components['schemas']['CreateUserInput'];
export type UpdateUserInput = components['schemas']['UpdateUserInput'];

type ListUsersResponse =
  operations['listUsers']['responses']['200']['content']['application/json'];
type CreateUserResponse =
  operations['createUser']['responses']['201']['content']['application/json'];
type UpdateUserResponse =
  operations['updateUser']['responses']['200']['content']['application/json'];
type ResetPasswordResponse =
  operations['resetUserPassword']['responses']['200']['content']['application/json'];

export function useUsers(q?: string, page = 1) {
  const params = new URLSearchParams({ page: String(page), limit: '50' });
  if (q) params.set('q', q);

  return useQuery({
    queryKey: ['users', q ?? '', page],
    queryFn: () => apiRequest<ListUsersResponse>(`/users?${params.toString()}`),
  });
}

export function useCreateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateUserInput) =>
      apiRequest<CreateUserResponse>('/users', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['users'] }),
  });
}

export function useUpdateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateUserInput }) =>
      apiRequest<UpdateUserResponse>(`/users/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(input),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['users'] }),
  });
}

export function useResetUserPassword() {
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<ResetPasswordResponse>(`/users/${id}/reset-password`, {
        method: 'POST',
      }),
  });
}

export function useForceLogoutUser() {
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<void>(`/users/${id}/force-logout`, {
        method: 'POST',
      }),
  });
}

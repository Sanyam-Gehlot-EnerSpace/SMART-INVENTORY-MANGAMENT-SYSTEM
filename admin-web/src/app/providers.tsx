import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { isApiError } from '../api/errors';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { AuthProvider } from '../features/auth';
import { ThemeProvider } from './theme';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failureCount, error) => {
        if (isApiError(error) && error.status < 500) {
          return false;
        }
        return failureCount < 1;
      },
      staleTime: 60_000,
      gcTime: 10 * 60_000,
      refetchOnWindowFocus: false,
    },
  },
});

export function AppProviders({
  children,
  skipInitialRefresh = false,
}: {
  children: ReactNode;
  skipInitialRefresh?: boolean;
}) {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <AuthProvider skipInitialRefresh={skipInitialRefresh}>{children}</AuthProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

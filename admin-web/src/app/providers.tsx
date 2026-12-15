import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { AuthProvider } from '../features/auth';
import { ThemeProvider } from './theme';

export function AppProviders({
  children,
  skipInitialRefresh = false,
}: {
  children: ReactNode;
  skipInitialRefresh?: boolean;
}) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: 1,
            staleTime: 30_000,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider skipInitialRefresh={skipInitialRefresh}>{children}</AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

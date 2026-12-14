import { Component, type ReactNode } from 'react';
import { isRouteErrorResponse, useRouteError } from 'react-router-dom';
import { Button, Card, CardContent, CardHeader, CardTitle, Skeleton } from './ui';

interface ErrorBoundaryProps {
  children: ReactNode;
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const message =
      error instanceof Error && error.message
        ? error.message
        : 'An unexpected rendering error occurred.';
    return { hasError: true, message };
  }

  componentDidCatch(): void {
    // Error boundary isolates page-level crashes without crashing the app shell.
  }

  private handleReset = () => {
    this.props.onReset?.();
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div role="alert" className="mx-auto max-w-lg py-12">
          <Card>
            <CardHeader>
              <CardTitle>Something went wrong</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-[var(--text-secondary)]">{this.state.message}</p>
              <div className="flex gap-2">
                <Button onClick={this.handleReset}>Try again</Button>
                <Button variant="secondary" onClick={() => window.location.reload()}>
                  Reload page
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      );
    }
    return this.props.children;
  }
}

export function RouteErrorBoundary() {
  const error = useRouteError();
  const message = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error
      ? error.message
      : 'Unable to load this route.';

  return (
    <div role="alert" className="mx-auto max-w-lg py-12 px-4">
      <Card>
        <CardHeader>
          <CardTitle>Unable to render page</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-[var(--text-secondary)]">{message}</p>
          <Button onClick={() => window.location.assign('/')}>Return to Dashboard</Button>
        </CardContent>
      </Card>
    </div>
  );
}

/**
 * Fixed-geometry page skeleton matching typical header + content height
 * so route transitions and lazy chunks produce zero layout shift (CLS).
 */
export function PageSkeleton() {
  return (
    <div className="min-h-[560px] space-y-6" aria-busy="true" aria-label="Loading page">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <Skeleton className="h-8 w-52" />
          <Skeleton className="h-4 w-80" />
        </div>
        <Skeleton className="h-10 w-36 rounded-[var(--radius-pill)]" />
      </div>
      <div className="grid gap-4 lg:grid-cols-12">
        <Skeleton className="h-44 lg:col-span-7" />
        <Skeleton className="h-44 lg:col-span-5" />
        <Skeleton className="h-72 lg:col-span-12" />
      </div>
    </div>
  );
}

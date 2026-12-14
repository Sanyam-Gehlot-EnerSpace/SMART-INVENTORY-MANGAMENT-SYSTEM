import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Skeleton } from '../../components/ui';
import { useAuth } from './use-auth';

export function ProtectedRoute({
  allowPasswordChangePending = false,
}: {
  allowPasswordChangePending?: boolean;
}) {
  const { status, mustChangePassword } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] p-6">
        <div className="w-full max-w-md space-y-3">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-32 w-full" />
        </div>
      </div>
    );
  }

  if (status === 'unauthenticated') {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (mustChangePassword && !allowPasswordChangePending) {
    return <Navigate to="/change-password" replace />;
  }

  return <Outlet />;
}

export function PublicOnlyRoute() {
  const { status, mustChangePassword } = useAuth();

  if (status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] p-6">
        <Skeleton className="h-64 w-full max-w-md" />
      </div>
    );
  }

  if (status === 'authenticated') {
    return <Navigate to={mustChangePassword ? '/change-password' : '/'} replace />;
  }

  return <Outlet />;
}

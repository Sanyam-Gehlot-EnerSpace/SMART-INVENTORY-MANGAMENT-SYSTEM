import { lazy, Suspense, type ReactElement } from 'react';
import { createBrowserRouter } from 'react-router-dom';
import { PageSkeleton, RouteErrorBoundary } from '../components/ErrorBoundary';
import { ProtectedRoute, PublicOnlyRoute } from '../features/auth/AuthGuard';
import { AppShell } from './shell';

const LoginPage = lazy(() =>
  import('../features/auth/LoginPage').then((m) => ({ default: m.LoginPage })),
);
const ChangePasswordPage = lazy(() =>
  import('../features/auth/ChangePasswordPage').then((m) => ({
    default: m.ChangePasswordPage,
  })),
);
const DashboardPage = lazy(() =>
  import('../features/dashboard/DashboardPage').then((m) => ({
    default: m.DashboardPage,
  })),
);
const InventoryPage = lazy(() =>
  import('../features/inventory/InventoryPage').then((m) => ({
    default: m.InventoryPage,
  })),
);
const MovementsPage = lazy(() =>
  import('../features/movements/MovementsPage').then((m) => ({
    default: m.MovementsPage,
  })),
);
const ApprovalsPage = lazy(() =>
  import('../features/approvals/ApprovalsPage').then((m) => ({
    default: m.ApprovalsPage,
  })),
);
const TransfersPage = lazy(() =>
  import('../features/transfers/TransfersPage').then((m) => ({
    default: m.TransfersPage,
  })),
);
const WarehousesPage = lazy(() =>
  import('../features/warehouses/WarehousesPage').then((m) => ({
    default: m.WarehousesPage,
  })),
);
const UsersPage = lazy(() =>
  import('../features/users/UsersPage').then((m) => ({ default: m.UsersPage })),
);
const AlertsPage = lazy(() =>
  import('../features/alerts/AlertsPage').then((m) => ({ default: m.AlertsPage })),
);
const ReportsPage = lazy(() =>
  import('../features/reports/ReportsPage').then((m) => ({ default: m.ReportsPage })),
);
const SettingsPage = lazy(() =>
  import('../features/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);

function withSuspense(node: ReactElement): ReactElement {
  return <Suspense fallback={<PageSkeleton />}>{node}</Suspense>;
}

export const router = createBrowserRouter([
  {
    element: <PublicOnlyRoute />,
    errorElement: <RouteErrorBoundary />,
    children: [
      {
        path: '/login',
        element: withSuspense(<LoginPage />),
      },
    ],
  },
  {
    element: <ProtectedRoute allowPasswordChangePending />,
    errorElement: <RouteErrorBoundary />,
    children: [
      {
        path: '/change-password',
        element: withSuspense(<ChangePasswordPage />),
      },
    ],
  },
  {
    element: <ProtectedRoute />,
    errorElement: <RouteErrorBoundary />,
    children: [
      {
        path: '/',
        element: <AppShell />,
        errorElement: <RouteErrorBoundary />,
        children: [
          {
            index: true,
            element: withSuspense(<DashboardPage />),
          },
          {
            path: 'inventory',
            element: withSuspense(<InventoryPage />),
          },
          {
            path: 'movements',
            element: withSuspense(<MovementsPage />),
          },
          {
            path: 'approvals',
            element: withSuspense(<ApprovalsPage />),
          },
          {
            path: 'transfers',
            element: withSuspense(<TransfersPage />),
          },
          {
            path: 'warehouses',
            element: withSuspense(<WarehousesPage />),
          },
          {
            path: 'users',
            element: withSuspense(<UsersPage />),
          },
          {
            path: 'alerts',
            element: withSuspense(<AlertsPage />),
          },
          {
            path: 'reports',
            element: withSuspense(<ReportsPage />),
          },
          {
            path: 'settings',
            element: withSuspense(<SettingsPage />),
          },
        ],
      },
    ],
  },
]);

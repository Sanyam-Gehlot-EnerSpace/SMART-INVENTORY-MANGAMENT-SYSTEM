import { createBrowserRouter } from 'react-router-dom';
import { AlertsPage } from '../features/alerts';
import { ApprovalsPage } from '../features/approvals';
import {
  ChangePasswordPage,
  LoginPage,
  ProtectedRoute,
  PublicOnlyRoute,
} from '../features/auth';
import { DashboardPage } from '../features/dashboard';
import { InventoryPage } from '../features/inventory';
import { MovementsPage } from '../features/movements';
import { ReportsPage } from '../features/reports';
import { SettingsPage } from '../features/settings';
import { TransfersPage } from '../features/transfers';
import { UsersPage } from '../features/users';
import { WarehousesPage } from '../features/warehouses';
import { AppShell } from './shell';

export const router = createBrowserRouter([
  {
    element: <PublicOnlyRoute />,
    children: [
      {
        path: '/login',
        element: <LoginPage />,
      },
    ],
  },
  {
    element: <ProtectedRoute allowPasswordChangePending />,
    children: [
      {
        path: '/change-password',
        element: <ChangePasswordPage />,
      },
    ],
  },
  {
    element: <ProtectedRoute />,
    children: [
      {
        path: '/',
        element: <AppShell />,
        children: [
          {
            index: true,
            element: <DashboardPage />,
          },
          {
            path: 'inventory',
            element: <InventoryPage />,
          },
          {
            path: 'movements',
            element: <MovementsPage />,
          },
          {
            path: 'approvals',
            element: <ApprovalsPage />,
          },
          {
            path: 'transfers',
            element: <TransfersPage />,
          },
          {
            path: 'warehouses',
            element: <WarehousesPage />,
          },
          {
            path: 'users',
            element: <UsersPage />,
          },
          {
            path: 'alerts',
            element: <AlertsPage />,
          },
          {
            path: 'reports',
            element: <ReportsPage />,
          },
          {
            path: 'settings',
            element: <SettingsPage />,
          },
        ],
      },
    ],
  },
]);

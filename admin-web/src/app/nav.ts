import {
  ArrowLeftRight,
  Bell,
  Boxes,
  CheckSquare,
  FileBarChart,
  History,
  LayoutDashboard,
  Settings,
  Users,
  Warehouse,
  type LucideIcon,
} from 'lucide-react';

export interface NavPill {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
}

// Phase 1 navigation only; later-phase modules (Orders, Suppliers) are intentionally omitted.
export const PHASE_1_NAV_PILLS: NavPill[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/inventory', label: 'Inventory', icon: Boxes },
  { to: '/movements', label: 'Movements', icon: History },
  { to: '/approvals', label: 'Approvals', icon: CheckSquare },
  { to: '/transfers', label: 'Transfers', icon: ArrowLeftRight },
  { to: '/warehouses', label: 'Warehouses', icon: Warehouse },
  { to: '/users', label: 'Users', icon: Users },
  { to: '/alerts', label: 'Alerts', icon: Bell },
  { to: '/reports', label: 'Reports', icon: FileBarChart },
  { to: '/settings', label: 'Settings', icon: Settings },
];

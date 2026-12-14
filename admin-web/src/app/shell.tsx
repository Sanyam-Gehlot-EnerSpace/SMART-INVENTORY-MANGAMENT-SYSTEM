import { Outlet } from 'react-router-dom';

export function AppShell() {
  return (
    <div className="min-h-screen bg-[var(--color-bg)] text-[var(--color-text)]">
      <header className="border-b px-6 py-4">
        <h1 className="text-lg font-semibold">Smart Inventory Admin</h1>
      </header>
      <main className="p-6">
        <Outlet />
      </main>
    </div>
  );
}

import { Suspense, useEffect, useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { KeyRound, LogOut, Menu, Moon, Package2, Search, Sun, X } from 'lucide-react';
import { ErrorBoundary, PageSkeleton } from '../components/ErrorBoundary';
import { Badge, Button, cn } from '../components/ui';
import { useAuth } from '../features/auth';
import { NotificationBell } from '../features/alerts';
import { GlobalSearchDialog } from '../features/inventory';
import { PHASE_1_NAV_PILLS } from './nav';
import { useTheme } from './theme';

export function AppShell() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="min-h-screen px-2 py-2 pb-20 sm:px-4 sm:py-4 md:pb-4 lg:px-6 lg:py-6">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-[var(--radius-pill)] focus:bg-[var(--ink-900)] focus:px-4 focus:py-2 focus:text-xs focus:font-medium focus:text-[var(--text-on-ink)]"
      >
        Skip to content
      </a>
      <div className="mx-auto flex min-h-[calc(100vh-1rem)] max-w-[1440px] flex-col rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-shell)] p-4 shadow-[var(--shadow-shell)] sm:min-h-[calc(100vh-2rem)] sm:rounded-[var(--radius-shell)] sm:p-6 lg:p-8">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
          {/* Brand */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[var(--bg-card)] text-[var(--text-secondary)] shadow-[var(--shadow-card)] lg:hidden"
            >
              {mobileMenuOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </button>

            <Link
              to="/"
              className="flex items-center gap-2.5 rounded-[var(--radius-pill)] bg-[var(--bg-card)] py-1.5 pl-2 pr-4 shadow-[var(--shadow-card)] border border-[var(--border-subtle)]"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--ink-900)] text-[var(--text-on-ink)]">
                <Package2 className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="text-sm font-medium tracking-tight text-[var(--text-primary)]">
                Stockwise
              </span>
            </Link>
          </div>

          {/* Desktop Pill Navigation (DESIGN.md §8.4: icon-only inactive, expanded active) */}
          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-1.5 shadow-[var(--shadow-card)] lg:flex"
          >
            {PHASE_1_NAV_PILLS.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                title={label}
                aria-label={label}
                className={({ isActive }) =>
                  cn(
                    'inline-flex h-11 items-center justify-center rounded-[var(--radius-pill)] text-xs font-medium transition-all duration-[var(--dur-base)] ease-[var(--ease-soft)] whitespace-nowrap',
                    isActive
                      ? 'gap-2 bg-[var(--bg-card-raised)] px-4 text-[var(--text-primary)] shadow-[var(--shadow-card)]'
                      : 'w-11 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {isActive && <span>{label}</span>}
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          {/* Global Utilities */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search items and SKUs"
              title="Search items and SKUs (Ctrl+K)"
              className="inline-flex h-10 items-center gap-2 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs text-[var(--text-secondary)] shadow-[var(--shadow-card)] transition-colors hover:bg-[var(--bg-card-raised)] hover:text-[var(--text-primary)]"
            >
              <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Search</span>
              <kbd className="hidden rounded border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)] md:inline">
                ⌘K
              </kbd>
            </button>

            <NotificationBell />

            {user && (
              <div className="hidden items-center gap-2 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--bg-card)] py-1.5 pl-3.5 pr-2 shadow-[var(--shadow-card)] sm:flex">
                <span className="text-xs font-medium text-[var(--text-primary)]">
                  {user.name}
                </span>
                <Badge variant="info" dot>
                  {user.role}
                </Badge>
              </div>
            )}

            <Button
              variant="icon"
              size="md"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </Button>

            <Link
              to="/change-password"
              aria-label="Change password"
              title="Change password"
              className="inline-flex h-10 w-10 max-lg:h-11 max-lg:w-11 items-center justify-center rounded-full bg-[var(--bg-muted)] text-[var(--text-secondary)] transition-all duration-[var(--dur-fast)] ease-[var(--ease-soft)] hover:bg-[var(--bg-card-raised)] hover:text-[var(--text-primary)] active:scale-[0.97]"
            >
              <KeyRound className="h-4 w-4" aria-hidden="true" />
            </Link>

            <Button
              variant="icon"
              size="md"
              onClick={() => void logout()}
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </header>

        {/* Mobile / Tablet Navigation Drawer */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="mb-6 rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3 shadow-[var(--shadow-card)] lg:hidden"
          >
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {PHASE_1_NAV_PILLS.map(({ to, label, icon: Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'inline-flex min-h-[44px] items-center gap-2 rounded-[var(--radius-pill)] px-4 py-2 text-xs font-medium transition-colors',
                      isActive
                        ? 'bg-[var(--bg-card-raised)] text-[var(--text-primary)] shadow-[var(--shadow-card)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]',
                    )
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </div>
          </nav>
        )}

        <main id="main-content" tabIndex={-1} className="flex-1 outline-none">
          <ErrorBoundary>
            <Suspense fallback={<PageSkeleton />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>

      {/* Mobile Bottom Pill Bar (<768px per DESIGN.md §5.2 & §14) */}
      <nav
        aria-label="Mobile bottom navigation"
        className="fixed inset-x-4 bottom-3 z-40 flex items-center justify-around rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--bg-card)]/95 p-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] shadow-[var(--shadow-float)] backdrop-blur-xl md:hidden"
      >
        {PHASE_1_NAV_PILLS.filter((p) =>
          ['/', '/inventory', '/approvals', '/alerts'].includes(p.to),
        ).map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            aria-label={`Bottom ${label}`}
            className={({ isActive }) =>
              cn(
                'inline-flex h-11 min-w-[44px] items-center justify-center rounded-[var(--radius-pill)] px-3 text-xs font-medium transition-all duration-[var(--dur-fast)] ease-[var(--ease-soft)] active:scale-[0.95]',
                isActive
                  ? 'bg-[var(--bg-card-raised)] text-[var(--text-primary)] shadow-[var(--shadow-card)]'
                  : 'text-[var(--text-secondary)]',
              )
            }
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
          </NavLink>
        ))}
      </nav>

      <GlobalSearchDialog
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
      />
    </div>
  );
}

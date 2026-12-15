import { useEffect, useState } from 'react';
import { Check, Moon, Plus, Sun, Trash2 } from 'lucide-react';
import { isApiError } from '../../api/errors';
import { useTheme } from '../../app/theme';
import { THEME_PALETTES, type ThemePalette } from '../../app/theme-palettes';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  cn,
  ErrorState,
  FormField,
  Input,
  Skeleton,
} from '../../components/ui';
import { useAuth } from '../auth';
import {
  useSettings,
  useUpdateSettings,
  type ReasonCode,
} from './settings-api';
import { TwoFactorSecurityCard } from './TwoFactorSecurityCard';

type SettingsSection = 'thresholds' | 'reasons' | 'security' | 'appearance';

const APPLIES_TO_OPTIONS = ['ADJUSTMENT', 'DAMAGE', 'EXPIRED', 'WRITE_OFF', 'STOCK_OUT'];

export function SettingsPage() {
  const { user, updatePreferences } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const { theme, toggleTheme, palette, setPalette } = useTheme();

  const settingsQuery = useSettings();
  const updateSettings = useUpdateSettings();

  const [section, setSection] = useState<SettingsSection>('thresholds');
  const [transferApprovalQty, setTransferApprovalQty] = useState(20);
  const [adjustmentApprovalQty, setAdjustmentApprovalQty] = useState(5);
  const [photoRequiredAboveQty, setPhotoRequiredAboveQty] = useState(3);
  const [reasonCodes, setReasonCodes] = useState<ReasonCode[]>([]);
  const [newCode, setNewCode] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [newAppliesTo, setNewAppliesTo] = useState<string[]>(['DAMAGE', 'ADJUSTMENT']);

  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savingTheme, setSavingTheme] = useState(false);

  const handleSelectPalette = async (next: ThemePalette) => {
    const previous = palette;
    setSaveNotice(null);
    setSaveError(null);
    setPalette(next);
    setSavingTheme(true);
    try {
      await updatePreferences(next);
      const label = THEME_PALETTES.find((p) => p.id === next)?.label ?? next;
      setSaveNotice(`Theme updated to ${label}.`);
    } catch (err) {
      setPalette(previous);
      setSaveError(isApiError(err) ? err.message : 'Unable to save theme preference.');
    } finally {
      setSavingTheme(false);
    }
  };

  useEffect(() => {
    const s = settingsQuery.data?.data;
    if (s) {
      setTransferApprovalQty(s.transferApprovalQty);
      setAdjustmentApprovalQty(s.adjustmentApprovalQty);
      setPhotoRequiredAboveQty(s.photoRequiredAboveQty);
      setReasonCodes(s.reasonCodes);
    }
  }, [settingsQuery.data]);

  const toggleNewAppliesTo = (tag: string) => {
    setNewAppliesTo((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  const addReasonCode = () => {
    const normalized = newCode.trim().toUpperCase();
    if (!normalized || !newLabel.trim()) return;
    if (reasonCodes.some((r) => r.code.toUpperCase() === normalized)) {
      setSaveError(`Reason code "${normalized}" already exists.`);
      return;
    }
    setSaveError(null);
    setReasonCodes((prev) => [
      ...prev,
      {
        code: normalized,
        label: newLabel.trim(),
        appliesTo: newAppliesTo.length > 0 ? newAppliesTo : ['ADJUSTMENT'],
      },
    ]);
    setNewCode('');
    setNewLabel('');
  };

  const removeReasonCode = (code: string) => {
    setReasonCodes((prev) => prev.filter((r) => r.code !== code));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveNotice(null);
    setSaveError(null);
    try {
      await updateSettings.mutateAsync({
        transferApprovalQty,
        adjustmentApprovalQty,
        photoRequiredAboveQty,
        reasonCodes,
      });
      setSaveNotice('Settings saved.');
    } catch (err) {
      setSaveError(isApiError(err) ? err.message : 'Unable to save settings.');
    }
  };

  if (settingsQuery.isLoading) {
    return <Skeleton className="h-72 w-full" />;
  }

  if (settingsQuery.isError) {
    return (
      <ErrorState
        message={
          isApiError(settingsQuery.error)
            ? settingsQuery.error.message
            : 'Unable to load settings.'
        }
        onRetry={() => void settingsQuery.refetch()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[28px] leading-[34px] font-medium tracking-tight text-[var(--text-primary)]">
          Settings
        </h1>
        <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
          Configure approval thresholds, reason codes, and appearance.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left mini-list (DESIGN.md §7.10; no Billing) */}
        <nav
          aria-label="Settings sections"
          className="flex flex-row gap-1.5 overflow-x-auto rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2 shadow-[var(--shadow-card)] lg:col-span-3 lg:flex-col lg:self-start"
        >
          {(
            [
              ['thresholds', 'Approval Thresholds'],
              ['reasons', 'Reason Codes'],
              ...(isAdmin ? ([['security', 'Security (2FA)']] as const) : []),
              ['appearance', 'Appearance'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSection(id)}
              className={cn(
                'min-h-[44px] rounded-[var(--radius-pill)] px-4 text-left text-xs font-medium transition-colors whitespace-nowrap cursor-pointer',
                section === id
                  ? 'bg-[var(--bg-card-raised)] text-[var(--text-primary)] shadow-[var(--shadow-card)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]',
              )}
            >
              {label}
            </button>
          ))}
        </nav>

        {/* Content Card */}
        <div className="lg:col-span-9">
          {saveNotice && (
            <div
              role="status"
              className="mb-4 rounded-[var(--radius-inner)] bg-[var(--healthy-bg)] px-4 py-3 text-xs text-[var(--healthy)]"
            >
              {saveNotice}
            </div>
          )}

          {saveError && (
            <div
              role="alert"
              className="mb-4 rounded-[var(--radius-inner)] bg-[var(--critical-bg)] px-4 py-3 text-xs text-[var(--critical)]"
            >
              {saveError}
            </div>
          )}

          {section === 'security' ? (
            <TwoFactorSecurityCard />
          ) : section === 'appearance' ? (
            <div className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Appearance Mode</CardTitle>
                  <CardDescription>
                    Switch between light glass and dark mode. Your choice pairs with any color theme below.
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-medium text-[var(--text-primary)]">
                      Current mode: {theme === 'dark' ? 'Dark' : 'Light'}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Respects reduced motion preferences automatically.
                    </p>
                  </div>
                  <Button variant="secondary" onClick={toggleTheme}>
                    {theme === 'dark' ? (
                      <>
                        <Sun className="h-4 w-4" aria-hidden="true" />
                        Switch to Light
                      </>
                    ) : (
                      <>
                        <Moon className="h-4 w-4" aria-hidden="true" />
                        Switch to Dark
                      </>
                    )}
                  </Button>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Color Theme</CardTitle>
                  <CardDescription>
                    Personalize backdrop gradient and accent color across Web and Mobile.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div
                    role="radiogroup"
                    aria-label="Color theme"
                    className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
                  >
                    {THEME_PALETTES.map((option) => {
                      const active = palette === option.id;
                      const start =
                        theme === 'dark' ? option.darkCanvasStart : option.lightCanvasStart;
                      const end =
                        theme === 'dark' ? option.darkCanvasEnd : option.lightCanvasEnd;
                      const accent =
                        theme === 'dark' ? option.darkAccent : option.lightAccent;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          disabled={savingTheme}
                          onClick={() => void handleSelectPalette(option.id)}
                          className={cn(
                            'flex items-center justify-between gap-3 rounded-[var(--radius-inner)] border p-3.5 text-left transition-all cursor-pointer disabled:opacity-60',
                            active
                              ? 'border-[var(--brand-500)] bg-[var(--brand-100)] shadow-[var(--shadow-card)]'
                              : 'border-[var(--border-hairline)] bg-[var(--bg-card-raised)] hover:bg-[var(--bg-muted)]',
                          )}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              aria-hidden="true"
                              className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border-hairline)]"
                              style={{
                                background: `linear-gradient(180deg, ${start} 0%, ${end} 100%)`,
                              }}
                            >
                              <span
                                className="h-3.5 w-3.5 rounded-full shadow-sm"
                                style={{ backgroundColor: accent }}
                              />
                            </span>
                            <span className="truncate text-sm font-medium text-[var(--text-primary)]">
                              {option.label}
                            </span>
                          </div>
                          {active && (
                            <Check
                              className="h-4 w-4 shrink-0 text-[var(--brand-500)]"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSave(e)}>
              <Card>
                <CardHeader>
                  <CardTitle>
                    {section === 'thresholds'
                      ? 'Approval & Photo Thresholds'
                      : 'Reason Codes'}
                  </CardTitle>
                  <CardDescription>
                    {section === 'thresholds'
                      ? 'Control when transfers, adjustments, and photo evidence require admin review.'
                      : 'Manage standardized reason codes for adjustments, damage, and write-offs.'}
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-5">
                  {section === 'thresholds' ? (
                    <div className="grid gap-4 sm:grid-cols-3">
                      <FormField label="Transfer approval qty" required>
                        {({ id }) => (
                          <Input
                            id={id}
                            type="number"
                            min={0}
                            disabled={!isAdmin}
                            value={transferApprovalQty}
                            onChange={(e) =>
                              setTransferApprovalQty(Number(e.target.value) || 0)
                            }
                            className="font-mono"
                          />
                        )}
                      </FormField>

                      <FormField label="Adjustment approval qty" required>
                        {({ id }) => (
                          <Input
                            id={id}
                            type="number"
                            min={0}
                            disabled={!isAdmin}
                            value={adjustmentApprovalQty}
                            onChange={(e) =>
                              setAdjustmentApprovalQty(Number(e.target.value) || 0)
                            }
                            className="font-mono"
                          />
                        )}
                      </FormField>

                      <FormField label="Photo required above qty" required>
                        {({ id }) => (
                          <Input
                            id={id}
                            type="number"
                            min={0}
                            disabled={!isAdmin}
                            value={photoRequiredAboveQty}
                            onChange={(e) =>
                              setPhotoRequiredAboveQty(Number(e.target.value) || 0)
                            }
                            className="font-mono"
                          />
                        )}
                      </FormField>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {isAdmin && (
                        <div className="space-y-3 rounded-[var(--radius-inner)] border border-[var(--border-hairline)] bg-[var(--bg-card-raised)] p-4">
                          <div className="grid gap-3 sm:grid-cols-2">
                            <FormField label="Code">
                              {({ id }) => (
                                <Input
                                  id={id}
                                  value={newCode}
                                  onChange={(e) => setNewCode(e.target.value)}
                                  placeholder="BROKEN_IN_HANDLING"
                                  className="font-mono"
                                />
                              )}
                            </FormField>
                            <FormField label="Label">
                              {({ id }) => (
                                <Input
                                  id={id}
                                  value={newLabel}
                                  onChange={(e) => setNewLabel(e.target.value)}
                                  placeholder="Broken during handling"
                                />
                              )}
                            </FormField>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {APPLIES_TO_OPTIONS.map((tag) => (
                              <label
                                key={tag}
                                className="inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] bg-[var(--bg-muted)] px-3 py-1 text-xs"
                              >
                                <input
                                  type="checkbox"
                                  checked={newAppliesTo.includes(tag)}
                                  onChange={() => toggleNewAppliesTo(tag)}
                                  className="accent-[var(--brand-500)]"
                                />
                                {tag}
                              </label>
                            ))}
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={addReasonCode}
                            >
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                              Add Reason Code
                            </Button>
                          </div>
                        </div>
                      )}

                      <ul className="divide-y divide-[var(--border-hairline)] rounded-[var(--radius-inner)] border border-[var(--border-hairline)] bg-[var(--bg-card-raised)]">
                        {reasonCodes.map((rc) => (
                          <li
                            key={rc.code}
                            className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                          >
                            <div>
                              <p className="font-mono text-xs font-medium text-[var(--text-primary)]">
                                {rc.code}
                              </p>
                              <p className="text-xs text-[var(--text-secondary)]">
                                {rc.label}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <div className="flex flex-wrap gap-1">
                                {rc.appliesTo.map((t) => (
                                  <Badge key={t} variant="neutral">
                                    {t}
                                  </Badge>
                                ))}
                              </div>
                              {isAdmin && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  aria-label={`Remove ${rc.code}`}
                                  onClick={() => removeReasonCode(rc.code)}
                                >
                                  <Trash2 className="h-3.5 w-3.5 text-[var(--critical)]" />
                                </Button>
                              )}
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {isAdmin && (
                    <div className="flex justify-end pt-2">
                      <Button
                        type="submit"
                        showArrow
                        loading={updateSettings.isPending}
                      >
                        Save Settings
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

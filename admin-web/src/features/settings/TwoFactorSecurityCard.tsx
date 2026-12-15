import { useEffect, useState } from 'react';
import { Check, Copy, ShieldAlert, ShieldCheck } from 'lucide-react';
import { isApiError } from '../../api/errors';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FormField,
  Input,
} from '../../components/ui';
import { useAuth } from '../auth';
import {
  disableTwoFactorApi,
  enableTwoFactorApi,
  setupTwoFactorApi,
} from '../auth/auth-api';

function formatSecretGroups(secret: string): string {
  return secret.replace(/(.{4})/g, '$1 ').trim();
}

export function TwoFactorSecurityCard() {
  const { user, refreshUser } = useAuth();
  const [enabled, setEnabled] = useState(Boolean(user?.twoFactorEnabled));
  const [pendingSecret, setPendingSecret] = useState<string | null>(null);
  const [pendingUri, setPendingUri] = useState<string | null>(null);
  const [enableCode, setEnableCode] = useState('');
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);

  const [disableOpen, setDisableOpen] = useState(false);
  const [disablePassword, setDisablePassword] = useState('');
  const [disableCode, setDisableCode] = useState('');

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setEnabled(Boolean(user?.twoFactorEnabled));
  }, [user?.twoFactorEnabled]);

  const handleStartSetup = async () => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const setup = await setupTwoFactorApi();
      setPendingSecret(setup.secret);
      setPendingUri(setup.otpauthUri);
      setEnableCode('');
    } catch (err) {
      setError(isApiError(err) ? err.message : 'Unable to start two-factor setup.');
    } finally {
      setBusy(false);
    }
  };

  const handleEnable = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const trimmed = enableCode.trim();
    if (!trimmed) {
      setError('Enter the 6-digit code from your authenticator app.');
      return;
    }
    setBusy(true);
    try {
      const res = await enableTwoFactorApi(trimmed);
      setEnabled(res.enabled);
      setBackupCodes(res.backupCodes);
      setPendingSecret(null);
      setPendingUri(null);
      setEnableCode('');
      setNotice('Two-factor authentication is now enabled.');
      await refreshUser?.();
    } catch (err) {
      setError(isApiError(err) ? err.message : 'Unable to verify authenticator code.');
    } finally {
      setBusy(false);
    }
  };

  const handleDisable = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await disableTwoFactorApi({
        password: disablePassword,
        code: disableCode.trim(),
      });
      setEnabled(false);
      setDisableOpen(false);
      setDisablePassword('');
      setDisableCode('');
      setBackupCodes(null);
      setNotice('Two-factor authentication has been disabled.');
      await refreshUser?.();
    } catch (err) {
      setError(isApiError(err) ? err.message : 'Unable to disable two-factor authentication.');
    } finally {
      setBusy(false);
    }
  };

  const copySecret = async () => {
    if (!pendingSecret) return;
    await navigator.clipboard?.writeText(pendingSecret);
    setCopiedSecret(true);
    window.setTimeout(() => setCopiedSecret(false), 1800);
  };

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle>Two-Factor Authentication (2FA)</CardTitle>
          <CardDescription>
            Protect admin sign-ins with a TOTP authenticator app and single-use backup codes.
          </CardDescription>
        </div>
        <Badge variant={enabled ? 'healthy' : 'neutral'} dot>
          {enabled ? 'Enabled' : 'Disabled'}
        </Badge>
      </CardHeader>

      <CardContent className="space-y-4">
        {notice && (
          <div
            role="status"
            className="rounded-[var(--radius-inner)] bg-[var(--healthy-bg)] px-4 py-3 text-xs text-[var(--healthy)]"
          >
            {notice}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-[var(--radius-inner)] bg-[var(--critical-bg)] px-4 py-3 text-xs text-[var(--critical)]"
          >
            {error}
          </div>
        )}

        {backupCodes && backupCodes.length > 0 && (
          <div className="space-y-2 rounded-[var(--radius-inner)] border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-4">
            <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
              <ShieldAlert className="h-4 w-4 text-[var(--warning)]" aria-hidden="true" />
              Save these single-use backup codes in a safe place
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {backupCodes.map((code) => (
                <code
                  key={code}
                  className="rounded-[var(--radius-md)] bg-[var(--bg-card-raised)] px-2.5 py-1.5 text-center font-mono text-xs text-[var(--text-primary)]"
                >
                  {code}
                </code>
              ))}
            </div>
          </div>
        )}

        {!enabled && !pendingSecret && (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="text-xs text-[var(--text-secondary)]">
              Require a verification code in addition to your password when signing in.
            </div>
            <Button onClick={() => void handleStartSetup()} loading={busy} showArrow>
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Enable Two-Factor Authentication
            </Button>
          </div>
        )}

        {!enabled && pendingSecret && (
          <form onSubmit={(e) => void handleEnable(e)} className="space-y-4">
            <div className="space-y-2 rounded-[var(--radius-inner)] border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-4">
              <p className="text-xs font-medium text-[var(--text-primary)]">
                1. Add this setup key to Google Authenticator, 1Password, or Authy:
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <code
                  data-testid="totp-secret-key"
                  className="rounded-[var(--radius-md)] bg-[var(--bg-card-raised)] px-3 py-1.5 font-mono text-sm text-[var(--text-primary)]"
                >
                  {formatSecretGroups(pendingSecret)}
                </code>
                <Button type="button" variant="secondary" size="sm" onClick={() => void copySecret()}>
                  {copiedSecret ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      Copy key
                    </>
                  )}
                </Button>
              </div>
              {pendingUri && (
                <p className="break-all font-mono text-[11px] text-[var(--text-muted)]">
                  URI: {pendingUri}
                </p>
              )}
            </div>

            <FormField label="2. Enter the 6-digit authenticator code" required>
              {({ id }) => (
                <Input
                  id={id}
                  type="text"
                  inputMode="numeric"
                  placeholder="123456"
                  className="max-w-xs font-mono tracking-wider"
                  value={enableCode}
                  onChange={(e) => setEnableCode(e.target.value)}
                />
              )}
            </FormField>

            <div className="flex flex-wrap gap-2">
              <Button type="submit" loading={busy} showArrow>
                Verify &amp; Enable 2FA
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setPendingSecret(null);
                  setPendingUri(null);
                  setError(null);
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        )}

        {enabled && !disableOpen && (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="text-xs text-[var(--text-secondary)]">
              Your account is protected with two-factor authentication.
            </div>
            <Button variant="secondary" onClick={() => setDisableOpen(true)}>
              Disable 2FA
            </Button>
          </div>
        )}

        {enabled && disableOpen && (
          <form onSubmit={(e) => void handleDisable(e)} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Current password" required>
                {({ id }) => (
                  <Input
                    id={id}
                    type="password"
                    value={disablePassword}
                    onChange={(e) => setDisablePassword(e.target.value)}
                  />
                )}
              </FormField>
              <FormField label="Authenticator or backup code" required>
                {({ id }) => (
                  <Input
                    id={id}
                    type="text"
                    className="font-mono"
                    placeholder="123456 or XXXX-XXXX"
                    value={disableCode}
                    onChange={(e) => setDisableCode(e.target.value)}
                  />
                )}
              </FormField>
            </div>
            <div className="flex gap-2">
              <Button type="submit" variant="danger" loading={busy}>
                Confirm Disable 2FA
              </Button>
              <Button type="button" variant="ghost" onClick={() => setDisableOpen(false)}>
                Cancel
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

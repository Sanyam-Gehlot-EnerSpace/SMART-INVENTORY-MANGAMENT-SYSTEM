import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Package2 } from 'lucide-react';
import { z } from 'zod';
import { isApiError } from '../../api/errors';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FormField,
  Input,
} from '../../components/ui';
import { useAuth } from './use-auth';

const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Email or phone number is required.'),
  password: z.string().min(1, 'Password is required.'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    defaultValues: { identifier: '', password: '' },
  });

  const fromPath =
    (location.state as { from?: string } | null)?.from &&
    (location.state as { from?: string }).from !== '/login'
      ? (location.state as { from: string }).from
      : '/';

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    const parsed = loginSchema.safeParse(values);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as keyof LoginFormValues | undefined;
        if (field) {
          setError(field, { message: issue.message });
        }
      }
      return;
    }

    try {
      const user = await login(parsed.data);
      if (user.mustChangePassword) {
        navigate('/change-password', { replace: true });
      } else {
        navigate(fromPath, { replace: true });
      }
    } catch (error) {
      if (isApiError(error)) {
        setServerError(error.message);
      } else {
        setServerError('Unable to sign in. Please check your connection and try again.');
      }
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <Card className="w-full max-w-md shadow-[var(--shadow-shell)]">
        <CardHeader className="space-y-3 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--ink-900)] text-[var(--text-on-ink)] shadow-[var(--shadow-card)]">
            <Package2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <CardTitle className="text-[28px] leading-[34px] font-medium">
              Stockwise Admin
            </CardTitle>
            <CardDescription>Sign in with your email or phone number</CardDescription>
          </div>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            {serverError && (
              <div
                role="alert"
                className="rounded-[var(--radius-inner)] bg-[var(--critical-bg)] px-4 py-3 text-[13px] text-[var(--critical)]"
              >
                {serverError}
              </div>
            )}

            <FormField
              label="Email or phone"
              error={errors.identifier?.message}
              required
            >
              {({ id, describedBy, hasError }) => (
                <Input
                  id={id}
                  type="text"
                  autoComplete="username"
                  placeholder="admin@smartinventory.local"
                  aria-describedby={describedBy}
                  hasError={hasError}
                  {...register('identifier')}
                />
              )}
            </FormField>

            <FormField
              label="Password"
              error={errors.password?.message}
              required
            >
              {({ id, describedBy, hasError }) => (
                <div className="relative">
                  <Input
                    id={id}
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    aria-describedby={describedBy}
                    hasError={hasError}
                    className="pr-11"
                    {...register('password')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2 top-1/2 flex h-9 w-9 max-lg:h-10 max-lg:w-10 -translate-y-1/2 items-center justify-center rounded-full text-[var(--text-tertiary)] transition-colors hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              )}
            </FormField>

            <Button type="submit" size="lg" showArrow className="w-full" loading={isSubmitting}>
              Sign in
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

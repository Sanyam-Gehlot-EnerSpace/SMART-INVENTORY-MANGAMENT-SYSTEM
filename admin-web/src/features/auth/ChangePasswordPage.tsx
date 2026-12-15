import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { KeyRound } from 'lucide-react';
import { z } from 'zod';
import { extractFieldErrors, isApiError } from '../../api/errors';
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

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required.'),
    newPassword: z
      .string()
      .min(8, 'New password must be at least 8 characters.')
      .max(64, 'New password must be at most 64 characters.')
      .regex(/[A-Z]/, 'Password must include an uppercase letter.')
      .regex(/[a-z]/, 'Password must include a lowercase letter.')
      .regex(/[0-9]/, 'Password must include a number.')
      .regex(/[^A-Za-z0-9]/, 'Password must include a special character.'),
    confirmPassword: z.string().min(1, 'Please confirm your new password.'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

type ChangePasswordValues = z.infer<typeof changePasswordSchema>;

export function ChangePasswordPage() {
  const { mustChangePassword, changePassword, logout } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordValues>({
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
  });

  const onSubmit = async (values: ChangePasswordValues) => {
    setServerError(null);
    const parsed = changePasswordSchema.safeParse(values);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as keyof ChangePasswordValues | undefined;
        if (field) {
          setError(field, { message: issue.message });
        }
      }
      return;
    }

    try {
      await changePassword({
        currentPassword: parsed.data.currentPassword,
        newPassword: parsed.data.newPassword,
      });
      navigate('/', { replace: true });
    } catch (error) {
      if (isApiError(error)) {
        const fieldErrs = extractFieldErrors(error);
        if (fieldErrs.currentPassword) {
          setError('currentPassword', { message: fieldErrs.currentPassword });
        }
        if (fieldErrs.newPassword) {
          setError('newPassword', { message: fieldErrs.newPassword });
        }
        setServerError(error.message);
      } else {
        setServerError('Unable to update password. Please try again.');
      }
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <Card className="w-full max-w-md shadow-[var(--shadow-shell)]">
        <CardHeader className="space-y-3 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--brand-100)] text-[var(--brand-500)]">
            <KeyRound className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <CardTitle className="text-[28px] leading-[34px] font-medium">
              Change Password
            </CardTitle>
            <CardDescription>
              {mustChangePassword
                ? 'You must set a new password before accessing the admin portal.'
                : 'Update your account password.'}
            </CardDescription>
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
              label="Current password"
              error={errors.currentPassword?.message}
              required
            >
              {({ id, describedBy, hasError }) => (
                <Input
                  id={id}
                  type="password"
                  autoComplete="current-password"
                  aria-describedby={describedBy}
                  hasError={hasError}
                  {...register('currentPassword')}
                />
              )}
            </FormField>

            <FormField
              label="New password"
              hint="Minimum 8 characters"
              error={errors.newPassword?.message}
              required
            >
              {({ id, describedBy, hasError }) => (
                <Input
                  id={id}
                  type="password"
                  autoComplete="new-password"
                  aria-describedby={describedBy}
                  hasError={hasError}
                  {...register('newPassword')}
                />
              )}
            </FormField>

            <FormField
              label="Confirm new password"
              error={errors.confirmPassword?.message}
              required
            >
              {({ id, describedBy, hasError }) => (
                <Input
                  id={id}
                  type="password"
                  autoComplete="new-password"
                  aria-describedby={describedBy}
                  hasError={hasError}
                  {...register('confirmPassword')}
                />
              )}
            </FormField>

            <div className="flex flex-col gap-2 pt-1">
              <Button type="submit" size="lg" showArrow className="w-full" loading={isSubmitting}>
                Update password
              </Button>
              {mustChangePassword ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="w-full"
                  onClick={() => void logout()}
                >
                  Sign out
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  className="w-full"
                  onClick={() => navigate(-1)}
                >
                  Cancel
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

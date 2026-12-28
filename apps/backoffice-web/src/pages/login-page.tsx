import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useLocation } from 'react-router';
import { useAuth } from '../auth/auth-context';
import { authFailure } from '../auth/errors';
import { Button } from '../components/button';
import { Checkbox } from '../components/checkbox';
import { Dialog } from '../components/dialog';
import { FormField } from '../components/form-field';
import { Logo } from '../components/logo';
import { PasswordField } from '../components/password-field';
import { TextField } from '../components/text-field';
import { LanguagePicker } from '../layout/language-picker';
import { LoginShowcase } from './login-showcase';

/**
 * Sign in: the form on the left, what the product does on the right (design frame "Login"). Someone who is
 * already signed in is sent on to where they were going, and everyone else lands here.
 */
export function LoginPage() {
  const { t } = useTranslation();
  const { status, user, signIn } = useAuth();
  const location = useLocation();
  const from = (location.state as { from?: { pathname: string } } | null)?.from
    ?.pathname;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [keep, setKeep] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forgot, setForgot] = useState(false);

  if (status === 'signedIn' && user) {
    return <Navigate to={from ?? '/'} replace />;
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (!email.trim() || !password) {
      setError(t('login.errors.missing'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signIn(email.trim(), password, keep);
      // The page above this one now sees the person as signed in and sends them on
    } catch (failure) {
      const kind = authFailure(failure);
      setError(
        t(
          kind === 'tooMany'
            ? 'login.errors.tooMany'
            : kind === 'network'
              ? 'login.errors.network'
              : kind === 'invalid'
                ? 'login.errors.invalid'
                : 'login.errors.other',
        ),
      );
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <main className="flex flex-col px-8 py-16 sm:px-16">
        <header className="flex items-center justify-between">
          <Logo />
          <LanguagePicker />
        </header>

        <div className="flex flex-1 items-center">
          <form
            onSubmit={submit}
            noValidate
            className="flex w-full max-w-md flex-col gap-6 sm:ml-8"
          >
            <div className="flex flex-col gap-2">
              <h1 className="text-4xl font-bold tracking-tight text-ink-soft">
                {t('login.title')}
              </h1>
              <p className="text-[15px] text-text-muted">
                {t('login.subtitle')}
              </p>
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-danger"
              >
                {error}
              </p>
            )}

            <FormField label={t('login.email')}>
              {(control) => (
                <TextField
                  {...control}
                  type="email"
                  autoComplete="username"
                  placeholder={t('login.emailPlaceholder')}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              )}
            </FormField>
            <FormField
              label={t('login.password')}
              action={
                <Button
                  variant="link"
                  className="text-sm"
                  onClick={() => setForgot(true)}
                >
                  {t('login.forgot')}
                </Button>
              }
            >
              {(control) => (
                <PasswordField
                  {...control}
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              )}
            </FormField>
            <Checkbox
              checked={keep}
              onCheckedChange={setKeep}
              label={t('login.keep')}
            />
            <Button type="submit" loading={busy} className="h-10 w-full">
              {t('login.submit')}
            </Button>
          </form>
        </div>

        <footer className="text-xs text-text-muted">
          {t('login.copyright', { year: new Date().getFullYear() })}
        </footer>
      </main>

      <LoginShowcase />

      <Dialog
        open={forgot}
        onOpenChange={setForgot}
        title={t('login.forgotTitle')}
        footer={
          <Button onClick={() => setForgot(false)}>
            {t('login.forgotClose')}
          </Button>
        }
      >
        <p className="text-sm leading-6 text-text">{t('login.forgotBody')}</p>
      </Dialog>
    </div>
  );
}

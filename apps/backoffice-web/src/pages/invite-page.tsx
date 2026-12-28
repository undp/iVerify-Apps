import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { useAuth } from '../auth/auth-context';
import { authFailure } from '../auth/errors';
import { meetsAllRules } from '../auth/password-rules';
import { PasswordStrength } from '../auth/password-strength';
import { useInvitation } from '../auth/use-invitation';
import { Button } from '../components/button';
import { FormField } from '../components/form-field';
import { Logo } from '../components/logo';
import { PasswordField } from '../components/password-field';
import { Skeleton } from '../components/spinner';
import { useToast } from '../components/toast-context';
import { LanguagePicker } from '../layout/language-picker';

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col gap-8 px-6 py-12">
      <header className="flex items-center justify-between">
        <Logo />
        <LanguagePicker />
      </header>
      {children}
    </main>
  );
}

/** A link that cannot be used: what is wrong with it, and what to do. */
function Unusable({ state }: { state: 'expired' | 'used' | 'unknown' }) {
  const { t } = useTranslation();
  return (
    <Frame>
      <div className="flex flex-col gap-3">
        <h1 className="text-3xl font-bold tracking-tight text-ink-soft">
          {t(`invite.${state}.title`)}
        </h1>
        <p className="text-[15px] leading-6 text-text-muted">
          {t(`invite.${state}.body`)}
        </p>
      </div>
      <Link
        to="/login"
        className="self-start text-sm text-primary hover:underline"
      >
        {t('invite.toSignIn')}
      </Link>
    </Frame>
  );
}

/**
 * The page behind the one-time link in the email a new user (or a person whose password an admin reset) is sent: they
 * choose their own password and are signed in. The link works once. Nobody else sees the password.
 */
export function InvitePage() {
  const { t } = useTranslation();
  const { token = '' } = useParams();
  const { acceptInvitation } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const invitation = useInvitation(token);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const mismatch = confirm !== '' && confirm !== password;
  const ready = meetsAllRules(password) && password === confirm && !busy;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!ready) return;
    setBusy(true);
    try {
      await acceptInvitation(token, password);
      setDone(true);
      navigate('/', { replace: true });
    } catch (error) {
      const failure = authFailure(error);
      if (failure === 'tooMany') toast.warning(t('password.errors.tooMany'));
      else if (failure === 'network') toast.error(t('login.errors.network'));
      else {
        // The link was used or expired in the meantime, or the password was refused
        toast.error(t('invite.errors.other'));
        void invitation.refetch();
      }
    } finally {
      setBusy(false);
    }
  };

  if (done) return <Navigate to="/" replace />;
  if (invitation.isPending) {
    return (
      <Frame>
        <Skeleton className="h-40 w-full" />
      </Frame>
    );
  }
  const info = invitation.data;
  if (!info || info.state !== 'VALID') {
    const state = info?.state?.toLowerCase();
    return (
      <Unusable
        state={state === 'expired' || state === 'used' ? state : 'unknown'}
      />
    );
  }

  return (
    <Frame>
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold tracking-tight text-ink-soft">
          {t(info.purpose === 'reset' ? 'invite.resetTitle' : 'invite.title', {
            name: info.name,
          })}
        </h1>
        <p className="text-[15px] leading-6 text-text-muted">
          {t('invite.intro')}
        </p>
        <p className="text-sm text-text">
          {t('invite.account')} <b>{info.email}</b>
        </p>
      </div>
      <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
        <div className="flex flex-col gap-3">
          <FormField label={t('password.new')}>
            {(control) => (
              <PasswordField
                {...control}
                autoComplete="new-password"
                autoFocus
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            )}
          </FormField>
          <PasswordStrength password={password} />
        </div>
        <FormField
          label={t('password.confirm')}
          error={mismatch ? t('password.errors.mismatch') : undefined}
        >
          {(control) => (
            <PasswordField
              {...control}
              autoComplete="new-password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
            />
          )}
        </FormField>
        <Button type="submit" disabled={!ready} loading={busy}>
          {t('invite.submit')}
        </Button>
      </form>
    </Frame>
  );
}

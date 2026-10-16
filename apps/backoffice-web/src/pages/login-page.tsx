import { useTranslation } from 'react-i18next';
import { Navigate, useLocation } from 'react-router';
import { useAuth } from '../auth/auth-context';
import { Logo } from '../components/logo';

/**
 * The sign-in screen's place in the app: someone who is already signed in is sent on, and everyone else lands here.
 * The form itself is the next screen to build (design frame "Login").
 */
export function LoginPage() {
  const { t } = useTranslation();
  const { status, user } = useAuth();
  const location = useLocation();
  const from = (location.state as { from?: { pathname: string } } | null)?.from
    ?.pathname;

  if (status === 'signedIn' && user) {
    return <Navigate to={from ?? '/'} replace />;
  }
  return (
    <main className="flex min-h-screen flex-col items-start gap-8 p-16">
      <Logo />
      <h1 className="text-4xl font-bold tracking-tight">{t('login.title')}</h1>
      <p className="text-base leading-relaxed text-text-muted">
        {t('common.comingSoon')}
      </p>
    </main>
  );
}

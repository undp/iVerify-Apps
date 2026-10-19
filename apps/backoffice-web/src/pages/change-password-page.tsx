import { useTranslation } from 'react-i18next';
import { Navigate } from 'react-router';
import { useAuth } from '../auth/auth-context';
import { PasswordForm } from '../auth/password-form';
import { Button } from '../components/button';
import { Logo } from '../components/logo';
import { LanguagePicker } from '../layout/language-picker';

/**
 * Where a person who signed in with a temporary password is sent: nothing else can be reached until they choose
 * their own. There is no navigation here. Once the API takes the new password the flag is gone and the person
 * goes on to the start page.
 */
export function ChangePasswordPage() {
  const { t } = useTranslation();
  const { user, signOut } = useAuth();

  // Someone who does not have to change it (they came here by the address) has the profile for that
  if (user && !user.mustChangePassword) {
    return <Navigate to="/profile" replace />;
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col gap-8 px-6 py-12">
      <header className="flex items-center justify-between">
        <Logo />
        <LanguagePicker />
      </header>
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold tracking-tight text-ink-soft">
          {t('changePassword.title')}
        </h1>
        <p className="text-[15px] text-text-muted">
          {t('changePassword.description')}
        </p>
      </div>
      <PasswordForm
        currentLabel={t('changePassword.current')}
        submitLabel={t('changePassword.submit')}
        footer={
          <Button
            variant="link"
            className="self-start text-sm"
            onClick={() => void signOut()}
          >
            {t('changePassword.signOut')}
          </Button>
        }
      />
    </main>
  );
}

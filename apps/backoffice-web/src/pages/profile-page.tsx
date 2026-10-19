import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../auth/auth-context';
import { PasswordForm } from '../auth/password-form';
import { Avatar } from '../components/avatar';
import { Chip } from '../components/badge';
import { Button } from '../components/button';
import { Dialog } from '../components/dialog';
import { FormField } from '../components/form-field';
import { PageHeader } from '../components/page-header';
import { Select } from '../components/select';
import { useToast } from '../components/toast-context';
import { LANGUAGES, setLanguage, type Language } from '../i18n';

function Row({ label, children }: { label: string; children: string }) {
  return (
    <div className="grid grid-cols-[8.75rem_1fr] gap-4 text-[15px]">
      <dt className="text-text-muted">{label}</dt>
      <dd className="text-text">{children}</dd>
    </div>
  );
}

/**
 * "My profile": the person's details, the language the interface opens in, and a password change (design frame
 * "Profile page"). The language is kept on this device for now; keeping it with the account, the "Edit" link for the
 * name and "Last changed" under Password need the API to offer them (plan, section 6, item 22).
 */
export function ProfilePage() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const toast = useToast();
  const current = (i18n.resolvedLanguage ?? 'en') as Language;
  const [language, setChosen] = useState<Language>(current);
  const [forgot, setForgot] = useState(false);

  if (!user) return null;

  return (
    <div className="flex max-w-3xl flex-col gap-12">
      <PageHeader
        title={t('profile.title')}
        description={t('profile.subtitle')}
      />

      <section
        aria-labelledby="profile-details"
        className="flex flex-col gap-6"
      >
        <h2
          id="profile-details"
          className="text-lg font-semibold text-ink-soft"
        >
          {t('profile.details')}
        </h2>
        <div className="flex items-center gap-6">
          <Avatar name={user.name} size="lg" />
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-3">
              <p className="text-xl font-semibold text-ink-soft">{user.name}</p>
              <Chip className="bg-primary-soft text-primary">
                {user.roleName}
              </Chip>
            </div>
            <p className="text-[15px] text-text">{user.email}</p>
          </div>
        </div>
        <dl className="flex flex-col gap-4">
          <Row label={t('profile.fullName')}>{user.name}</Row>
          <Row label={t('profile.email')}>{user.email}</Row>
          <Row label={t('profile.role')}>{user.roleName}</Row>
        </dl>
      </section>

      <section
        aria-labelledby="profile-language"
        className="flex max-w-lg flex-col gap-5"
      >
        <h2
          id="profile-language"
          className="text-lg font-semibold text-ink-soft"
        >
          {t('profile.language')}
        </h2>
        <FormField
          label={t('profile.defaultLanguage')}
          hint={t('profile.languageHint')}
        >
          {(control) => (
            <Select
              {...control}
              value={language}
              onValueChange={(value) => setChosen(value as Language)}
              options={LANGUAGES.map((code) => ({
                value: code,
                label: t(`language.names.${code}`),
              }))}
            />
          )}
        </FormField>
        <div className="flex justify-end gap-3">
          <Button
            variant="secondary"
            disabled={language === current}
            onClick={() => setChosen(current)}
          >
            {t('common.cancel')}
          </Button>
          <Button
            disabled={language === current}
            onClick={() => {
              setLanguage(language);
              toast.success(t('profile.languageSaved'));
            }}
          >
            {t('common.save')}
          </Button>
        </div>
      </section>

      <section
        aria-labelledby="profile-password"
        className="flex max-w-lg flex-col gap-5"
      >
        <h2
          id="profile-password"
          className="text-lg font-semibold text-ink-soft"
        >
          {t('profile.password')}
        </h2>
        <PasswordForm
          currentLabel={t('password.current')}
          submitLabel={t('password.update')}
          onCancel={() => undefined}
          footer={
            <Button
              variant="link"
              className="self-start text-sm"
              onClick={() => setForgot(true)}
            >
              {t('password.forgot')}
            </Button>
          }
        />
      </section>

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

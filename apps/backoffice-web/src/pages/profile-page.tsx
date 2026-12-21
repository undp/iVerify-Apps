import { Camera, Pencil, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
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
import { TextField } from '../components/text-field';
import { describeError } from '../api/errors';
import { formatDate } from '../lib/format';
import { useInterfaceLanguages } from '../api/interface-languages';
import { setLanguage } from '../i18n';
import { VersionLine } from '../features/migration/version-line';

const NAME_MAX = 200;
const PHOTO_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
/**
 * The photo chosen can be any shape and fairly large (a phone photo is several megabytes): it is cut to a square from the
 * middle and made small before it is sent, and the server checks what is sent. This only keeps out files too big to open.
 */
const PHOTO_MAX_MB = 10;

/** What is wrong with a chosen photo, as the key of the message that says so (the server checks it again) */
function photoProblem(file: File) {
  if (!PHOTO_TYPES.includes(file.type)) return 'profile.photoType';
  if (file.size > PHOTO_MAX_MB * 1024 * 1024) return 'profile.photoTooBig';
  return undefined;
}

function Row({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-[8.75rem_minmax(0,1fr)] gap-4 text-[15px]">
      <dt className="text-text-muted">{label}</dt>
      <dd className="text-text">{children}</dd>
    </div>
  );
}

/**
 * "My profile": the person's details (the name can be edited), the language the interface opens in, kept with the
 * account, and a password change (design frame "Profile page").
 */
export function ProfilePage() {
  const { t, i18n } = useTranslation();
  const { user, updateProfile, changeAvatar, removeAvatar } = useAuth();
  const toast = useToast();
  const current = i18n.resolvedLanguage ?? 'en';
  const languages = useInterfaceLanguages();
  const [language, setChosen] = useState(current);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const when = i18n.resolvedLanguage ?? 'en';

  const save = async (changes: { name?: string; language?: string | null }) => {
    setSaving(true);
    try {
      await updateProfile(changes);
      return true;
    } catch (error) {
      toast.error(describeError(error, t));
      return false;
    } finally {
      setSaving(false);
    }
  };
  const [forgot, setForgot] = useState(false);
  const photo = useRef<HTMLInputElement>(null);
  const [photoBusy, setPhotoBusy] = useState(false);

  const withPhoto = async (work: () => Promise<void>, done: string) => {
    setPhotoBusy(true);
    try {
      await work();
      toast.success(done);
    } catch (error) {
      toast.error(describeError(error, t));
    } finally {
      setPhotoBusy(false);
    }
  };

  if (!user) return null;

  const nameProblem = !name.trim()
    ? t('profile.nameRequired')
    : name.trim().length > NAME_MAX
      ? t('profile.nameTooLong', { max: NAME_MAX })
      : undefined;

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
        <div className="flex items-center gap-3">
          <h2
            id="profile-details"
            className="text-lg font-semibold text-ink-soft"
          >
            {t('profile.details')}
          </h2>
          {!editing && (
            <Button
              variant="link"
              className="gap-1.5 text-sm"
              onClick={() => {
                setName(user.name);
                setEditing(true);
              }}
            >
              <Pencil aria-hidden="true" className="size-3.5" />
              {t('profile.edit')}
            </Button>
          )}
        </div>
        <div className="flex items-center gap-6">
          <div className="relative shrink-0">
            <Avatar name={user.name} size="lg" src={user.avatarUrl} />
            <input
              ref={photo}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              aria-label={t('profile.choosePhoto')}
              onChange={(event) => {
                const chosen = event.target.files?.[0];
                event.target.value = '';
                const problem = chosen && photoProblem(chosen);
                if (problem) {
                  toast.error(t(problem, { max: PHOTO_MAX_MB }));
                } else if (chosen) {
                  void withPhoto(
                    () => changeAvatar(chosen),
                    t('profile.photoSaved'),
                  );
                }
              }}
            />
            <button
              type="button"
              aria-label={
                user.avatarUrl
                  ? t('profile.replacePhoto')
                  : t('profile.addPhoto')
              }
              title={
                user.avatarUrl
                  ? t('profile.replacePhoto')
                  : t('profile.addPhoto')
              }
              aria-busy={photoBusy}
              disabled={photoBusy}
              onClick={() => photo.current?.click()}
              className="absolute bottom-0.5 right-0 flex size-7 items-center justify-center rounded-full border border-primary bg-white text-primary shadow-xs outline-none hover:bg-primary-soft focus-visible:ring-2 focus-visible:ring-primary/40 disabled:opacity-60"
            >
              <Camera
                aria-hidden="true"
                className={photoBusy ? 'size-3.5 animate-pulse' : 'size-3.5'}
              />
            </button>
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-3">
              <p className="min-w-0 text-xl font-semibold text-ink-soft">
                {user.name}
              </p>
              <Chip className="shrink-0 bg-primary-soft text-primary">
                {user.roleName}
              </Chip>
            </div>
            <p className="text-[15px] text-text">{user.email}</p>
            {user.avatarUrl && (
              <Button
                variant="link"
                size="sm"
                className="gap-1.5 self-start text-danger"
                disabled={photoBusy}
                onClick={() =>
                  void withPhoto(removeAvatar, t('profile.photoRemoved'))
                }
              >
                <Trash2 aria-hidden="true" className="size-3.5" />
                {t('profile.removePhoto')}
              </Button>
            )}
          </div>
        </div>
        <dl className="flex flex-col gap-4">
          <Row label={t('profile.fullName')}>
            {editing ? (
              <form
                className="flex max-w-md flex-col gap-3"
                onSubmit={async (event) => {
                  event.preventDefault();
                  if (nameProblem) return;
                  if (await save({ name: name.trim() })) {
                    setEditing(false);
                    toast.success(t('profile.nameSaved'));
                  }
                }}
              >
                <FormField
                  label={t('profile.fullName')}
                  hideLabel
                  error={nameProblem}
                >
                  {(control) => (
                    <TextField
                      {...control}
                      value={name}
                      autoFocus
                      onChange={(event) => setName(event.target.value)}
                    />
                  )}
                </FormField>
                <div className="flex gap-3">
                  <Button
                    type="submit"
                    size="sm"
                    loading={saving}
                    disabled={Boolean(nameProblem) || name.trim() === user.name}
                  >
                    {t('common.save')}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={saving}
                    onClick={() => setEditing(false)}
                  >
                    {t('common.cancel')}
                  </Button>
                </div>
              </form>
            ) : (
              user.name
            )}
          </Row>
          <Row label={t('profile.email')}>{user.email}</Row>
          <Row label={t('profile.role')}>
            <b className="font-semibold">{user.roleName}</b>
            {user.roleDescription && (
              <span className="text-text-muted"> · {user.roleDescription}</span>
            )}
          </Row>
          {user.createdAt && (
            <Row label={t('profile.memberSince')}>
              {formatDate(user.createdAt, when)}
            </Row>
          )}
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
              onValueChange={setChosen}
              options={languages.map(({ code, name }) => ({
                value: code,
                label: name,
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
            loading={saving}
            disabled={language === current}
            onClick={async () => {
              if (await save({ language })) {
                setLanguage(language);
                toast.success(t('profile.languageSaved'));
              }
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
        {user.passwordChangedAt && (
          <p className="-mt-3 text-[15px] text-text">
            {t('profile.lastChanged', {
              date: formatDate(user.passwordChangedAt, when),
            })}
          </p>
        )}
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

      <VersionLine />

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

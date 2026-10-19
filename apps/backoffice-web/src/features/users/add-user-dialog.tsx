import { Info, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/button';
import { Dialog } from '../../components/dialog';
import { FormField } from '../../components/form-field';
import { Select } from '../../components/select';
import { TextField } from '../../components/text-field';
import { useToast } from '../../components/toast-context';
import { generatePassword } from './generate-password';
import { ROLE_DESCRIPTIONS, ROLES, type Person } from '../../mocks/data';

/**
 * Add New User (and, with `person`, Edit user: the same box without the password): full name, email, the role with
 * what it allows, and a temporary password the person is asked to replace the first time they sign in.
 */
export function UserDialog({
  open,
  person,
  onClose,
}: {
  open: boolean;
  person?: Person | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const editing = !!person;
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('Fact-checker');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ name?: boolean; email?: boolean }>({});
  const [seen, setSeen] = useState<string | null>(null);

  const key = open ? (person?.id ?? 'new') : null;
  if (key !== seen) {
    setSeen(key);
    if (key) {
      setName(person?.name ?? '');
      setEmail(person?.email ?? '');
      setRole(person?.role ?? 'Fact-checker');
      setPassword(editing ? '' : generatePassword());
      setErrors({});
    }
  }

  const submit = () => {
    const next = {
      name: !name.trim(),
      email: !/^\S+@\S+\.\S+$/.test(email.trim()),
    };
    setErrors(next);
    if (next.name || next.email) return;
    toast.success(
      t(editing ? 'users.dialog.saved' : 'users.dialog.added', {
        name: name.trim(),
      }),
    );
    onClose();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title={t(editing ? 'users.dialog.editTitle' : 'users.dialog.title')}
      icon={<UserPlus />}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button onClick={submit}>
            {t(editing ? 'common.save' : 'users.dialog.submit')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <FormField
          label={t('users.dialog.name')}
          required
          error={errors.name ? t('users.dialog.nameRequired') : undefined}
        >
          {(control) => (
            <TextField
              {...control}
              placeholder={t('users.dialog.namePlaceholder')}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          )}
        </FormField>
        <FormField
          label={t('users.dialog.email')}
          required
          error={errors.email ? t('users.dialog.emailInvalid') : undefined}
        >
          {(control) => (
            <TextField
              {...control}
              type="email"
              readOnly={editing}
              placeholder="name@iverify.example.org"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          )}
        </FormField>
        <div className="flex flex-col gap-2">
          <FormField label={t('users.dialog.role')} required>
            {(control) => (
              <Select
                {...control}
                value={role}
                onValueChange={setRole}
                options={ROLES.map((item) => ({
                  value: item.name,
                  label: item.name,
                }))}
              />
            )}
          </FormField>
          <p className="flex items-start gap-2 rounded-md border border-line bg-surface px-3 py-2 text-[13px] leading-5 text-text-muted">
            <Info aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
            {ROLE_DESCRIPTIONS[role] ?? t('users.dialog.noDescription')}
          </p>
        </div>
        {!editing && (
          <div className="flex flex-col gap-2">
            <FormField
              label={t('users.dialog.password')}
              action={
                <Button
                  variant="link"
                  className="text-xs"
                  onClick={() => setPassword(generatePassword())}
                >
                  {t('users.dialog.generate')}
                </Button>
              }
            >
              {(control) => (
                <TextField
                  {...control}
                  readOnly
                  className="font-mono"
                  value={password}
                />
              )}
            </FormField>
            <p className="rounded-md border border-line bg-surface px-3 py-2 text-[13px] leading-5 text-text-muted">
              {t('users.dialog.passwordHint')}
            </p>
          </div>
        )}
      </div>
    </Dialog>
  );
}

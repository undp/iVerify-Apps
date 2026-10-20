import { Info, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { describeError } from '../../api/errors';
import { Button } from '../../components/button';
import { Dialog } from '../../components/dialog';
import { FormField } from '../../components/form-field';
import { Select } from '../../components/select';
import { TextField } from '../../components/text-field';
import { useToast } from '../../components/toast-context';
import { generatePassword } from './generate-password';
import { useUserActions, type RoleItem, type UserItem } from './users-api';

/**
 * Add New User (and, with `person`, Edit user: the same box without the password): full name, email, the role with
 * what it allows, and a temporary password the person is asked to replace the first time they sign in. The password
 * is made here so the admin sees it before adding the user and can pass it on.
 */
export function UserDialog({
  open,
  person,
  roles,
  onClose,
}: {
  open: boolean;
  person?: UserItem | null;
  roles: RoleItem[];
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const { create, update } = useUserActions();
  const editing = !!person;
  const busy = create.isPending || update.isPending;
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [roleId, setRoleId] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ name?: boolean; email?: boolean }>({});
  const [seen, setSeen] = useState<string | null>(null);

  const fallbackRole =
    roles.find((role) => role.key === 'FACT_CHECKER')?.id ?? roles[0]?.id ?? '';
  const key = open ? (person?.id ?? 'new') : null;
  if (key !== seen) {
    setSeen(key);
    if (key) {
      setName(person?.name ?? '');
      setEmail(person?.email ?? '');
      setRoleId(person?.roleId ?? fallbackRole);
      setPassword(editing ? '' : generatePassword());
      setErrors({});
    }
  }
  const chosen = roles.find((role) => role.id === (roleId || fallbackRole));

  const submit = async () => {
    const next = {
      name: !name.trim(),
      email: !editing && !/^\S+@\S+\.\S+$/.test(email.trim()),
    };
    setErrors(next);
    if (next.name || next.email || !chosen) return;
    try {
      if (person) {
        await update.mutateAsync({
          id: person.id,
          name: name.trim(),
          roleId: chosen.id,
        });
      } else {
        await create.mutateAsync({
          name: name.trim(),
          email: email.trim(),
          roleId: chosen.id,
          temporaryPassword: password,
        });
      }
      onClose();
    } catch (error) {
      toast.error(describeError(error, t));
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !next && !busy && onClose()}
      locked={busy}
      title={t(editing ? 'users.dialog.editTitle' : 'users.dialog.title')}
      icon={<UserPlus />}
      footer={
        <>
          <Button variant="secondary" disabled={busy} onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button loading={busy} onClick={() => void submit()}>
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
              maxLength={200}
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
              maxLength={320}
              onChange={(event) => setEmail(event.target.value)}
            />
          )}
        </FormField>
        <div className="flex flex-col gap-2">
          <FormField label={t('users.dialog.role')} required>
            {(control) => (
              <Select
                {...control}
                value={chosen?.id ?? ''}
                onValueChange={setRoleId}
                options={roles.map((item) => ({
                  value: item.id,
                  label: item.name,
                }))}
              />
            )}
          </FormField>
          <p className="flex items-start gap-2 rounded-md border border-line bg-surface px-3 py-2 text-[13px] leading-5 text-text-muted">
            <Info aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
            {chosen?.description || t('users.dialog.noDescription')}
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

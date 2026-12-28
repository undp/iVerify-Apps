import { Info, Mail, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { describeError } from '../../api/errors';
import { Button } from '../../components/button';
import { Dialog } from '../../components/dialog';
import { FormField } from '../../components/form-field';
import { Select } from '../../components/select';
import { TextField } from '../../components/text-field';
import { useToast } from '../../components/toast-context';
import { GraphqlError } from '../../graphql/transport';
import { type SentLink } from './invitation-link-dialog';
import {
  stateOf,
  useUserActions,
  type RoleItem,
  type UserItem,
} from './users-api';

/**
 * Add New User (and, with `person`, Edit user): full name, email and the role with what it allows. A new user is emailed a
 * one-time link to choose their own password; nobody has to pass a password on.
 */
export function UserDialog({
  open,
  person,
  roles,
  onClose,
  onInvited,
}: {
  open: boolean;
  person?: UserItem | null;
  roles: RoleItem[];
  onClose: () => void;
  /** The new user was added and their link was sent, or could not be (then it is in the answer) */
  onInvited?: (sent: SentLink) => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const { create, update } = useUserActions();
  const editing = !!person;
  const busy = create.isPending || update.isPending;
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [roleId, setRoleId] = useState('');
  const [errors, setErrors] = useState<{ name?: boolean; email?: boolean }>({});
  // The API refused the email because someone has it already
  const [taken, setTaken] = useState(false);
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
      setErrors({});
      setTaken(false);
    }
  }
  const chosen = roles.find((role) => role.id === (roleId || fallbackRole));

  const submit = async () => {
    const next = {
      name: !name.trim(),
      email: !/^\S+@\S+\.\S+$/.test(email.trim()),
    };
    setErrors(next);
    if (next.name || next.email || !chosen) return;
    try {
      if (person) {
        const { updateUser } = await update.mutateAsync({
          id: person.id,
          name: name.trim(),
          email: email.trim(),
          roleId: chosen.id,
        });
        // The links sent to the old address were withdrawn and a new one went to the new address, in the same step
        if (updateUser.invitation) onInvited?.(updateUser.invitation);
      } else {
        const { createUser } = await create.mutateAsync({
          name: name.trim(),
          email: email.trim(),
          roleId: chosen.id,
        });
        onInvited?.(createUser);
      }
      onClose();
    } catch (error) {
      if (error instanceof GraphqlError && error.code === 'CONFLICT') {
        setTaken(true);
        return;
      }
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
              onChange={(event) => {
                setName(event.target.value);
                setErrors((e) => ({ ...e, name: false }));
              }}
            />
          )}
        </FormField>
        <FormField
          label={t('users.dialog.email')}
          required
          error={
            errors.email
              ? t('users.dialog.emailInvalid')
              : taken
                ? t('users.dialog.emailTaken')
                : undefined
          }
        >
          {(control) => (
            <TextField
              {...control}
              type="email"
              placeholder="name@iverify.example.org"
              value={email}
              maxLength={320}
              onChange={(event) => {
                setEmail(event.target.value);
                setErrors((e) => ({ ...e, email: false }));
                setTaken(false);
              }}
            />
          )}
        </FormField>
        {editing &&
          person &&
          stateOf(person) === 'invited' &&
          email.trim().toLowerCase() !== person.email && (
            <p className="flex items-start gap-2 rounded-md border border-line bg-surface px-3 py-2 text-[13px] leading-5 text-text-muted">
              <Mail aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
              <span className="min-w-0 [overflow-wrap:anywhere]">
                {t('users.dialog.emailChangedInvited')}
              </span>
            </p>
          )}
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
            <span className="min-w-0 [overflow-wrap:anywhere]">
              {chosen?.description || t('users.dialog.noDescription')}
            </span>
          </p>
        </div>
        {!editing && (
          <p className="flex items-start gap-2 rounded-md border border-line bg-surface px-3 py-2 text-[13px] leading-5 text-text-muted">
            <Mail aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
            <span className="min-w-0 [overflow-wrap:anywhere]">
              {t('users.dialog.inviteHint')}
            </span>
          </p>
        )}
      </div>
    </Dialog>
  );
}

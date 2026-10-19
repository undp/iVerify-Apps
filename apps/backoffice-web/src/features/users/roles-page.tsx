import { Plus, Trash2, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Button } from '../../components/button';
import { Chip } from '../../components/badge';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { DataTable } from '../../components/data-table';
import { Dialog } from '../../components/dialog';
import { FormField } from '../../components/form-field';
import { PageHeader } from '../../components/page-header';
import { TextField } from '../../components/text-field';
import { useToast } from '../../components/toast-context';
import { ROLES, type Role } from '../../mocks/data';

const KEY = /^[A-Z][A-Z0-9_]*$/;

function AddRoleDialog({
  open,
  onClose,
  onAdd,
}: {
  open: boolean;
  onClose: () => void;
  onAdd: (role: Role) => void;
}) {
  const { t } = useTranslation();
  const [key, setKey] = useState('');
  const [english, setEnglish] = useState('');
  const [french, setFrench] = useState('');
  const [errors, setErrors] = useState<{ key?: string; name?: boolean }>({});

  const close = () => {
    setKey('');
    setEnglish('');
    setFrench('');
    setErrors({});
    onClose();
  };
  const submit = () => {
    const next = {
      key: !KEY.test(key)
        ? t('roles.dialog.keyInvalid')
        : ROLES.some((role) => role.key === key)
          ? t('roles.dialog.keyTaken')
          : undefined,
      name: !english.trim(),
    };
    setErrors(next);
    if (next.key || next.name) return;
    onAdd({ key, name: english.trim(), users: 0, builtIn: false });
    close();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !next && close()}
      size="lg"
      title={t('roles.dialog.title')}
      icon={<UserPlus />}
      footer={
        <>
          <Button variant="secondary" onClick={close}>
            {t('common.cancel')}
          </Button>
          <Button onClick={submit}>{t('roles.add')}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <FormField
          label={t('roles.dialog.key')}
          hint={t('roles.dialog.keyHint')}
          error={errors.key}
        >
          {(control) => (
            <TextField
              {...control}
              placeholder="SOCIAL_MEDIA_EDITOR"
              value={key}
              onChange={(event) => setKey(event.target.value.toUpperCase())}
            />
          )}
        </FormField>
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-1 text-sm font-semibold text-slate-700">
            {t('roles.dialog.name')}
          </legend>
          <FormField
            label={t('roles.dialog.english')}
            error={errors.name ? t('roles.dialog.nameRequired') : undefined}
          >
            {(control) => (
              <TextField
                {...control}
                value={english}
                onChange={(event) => setEnglish(event.target.value)}
              />
            )}
          </FormField>
          <FormField label={t('roles.dialog.french')}>
            {(control) => (
              <TextField
                {...control}
                value={french}
                onChange={(event) => setFrench(event.target.value)}
              />
            )}
          </FormField>
        </fieldset>
      </div>
    </Dialog>
  );
}

/** Settings / User roles: the roles people can hold, how many do, and which can be removed (those nobody holds). */
export function RolesPage() {
  const { t } = useTranslation();
  const toast = useToast();
  const [roles, setRoles] = useState<Role[]>(ROLES);
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<Role | null>(null);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        crumbs={[{ label: t('nav.settings') }, { label: t('nav.roles') }]}
        title={t('roles.title')}
        description={t('roles.description')}
        action={
          <Button className="gap-2" onClick={() => setAdding(true)}>
            <Plus aria-hidden="true" className="size-4" />
            {t('roles.add')}
          </Button>
        }
      />
      <DataTable
        label={t('roles.title')}
        rows={roles}
        rowId={(role) => role.key}
        columns={[
          {
            key: 'name',
            header: t('roles.columns.role'),
            cell: (role) => role.name,
          },
          {
            key: 'key',
            header: t('roles.columns.key'),
            cell: (role) => (
              <Chip className="font-mono text-[11px]">{role.key}</Chip>
            ),
          },
          {
            key: 'users',
            header: t('roles.columns.users'),
            cell: (role) =>
              role.users > 0 ? (
                <Link
                  to={`/settings/users?role=${encodeURIComponent(role.name)}`}
                  className="text-primary hover:underline"
                >
                  {t('roles.users', { count: role.users })}
                </Link>
              ) : (
                t('roles.users', { count: 0 })
              ),
          },
          {
            key: 'action',
            header: t('roles.columns.action'),
            className: 'w-32 text-right',
            cell: (role) => (
              <Button
                variant="dangerOutline"
                size="sm"
                className="gap-1.5"
                disabled={role.users > 0 || role.builtIn}
                aria-label={t('roles.deleteRole', { name: role.name })}
                onClick={() => setDeleting(role)}
              >
                <Trash2 aria-hidden="true" className="size-3.5" />
                {t('roles.delete')}
              </Button>
            ),
          },
        ]}
      />
      <p className="flex items-center gap-2 text-[13px] text-text-muted">
        <span
          aria-hidden="true"
          className="flex size-3.5 items-center justify-center rounded-full border border-text-muted text-[8px]"
        >
          i
        </span>
        {t('roles.note')}
      </p>
      <AddRoleDialog
        open={adding}
        onClose={() => setAdding(false)}
        onAdd={(role) => {
          setRoles((all) => [...all, role]);
          toast.success(t('roles.added', { name: role.name }));
        }}
      />
      <ConfirmDialog
        open={!!deleting}
        title={t('roles.deleteTitle')}
        confirmLabel={t('roles.deleteConfirm')}
        onClose={() => setDeleting(null)}
        onConfirm={() => {
          if (!deleting) return;
          setRoles((all) => all.filter((role) => role.key !== deleting.key));
          toast.success(t('roles.deleted', { name: deleting.name }));
          setDeleting(null);
        }}
      >
        {t('roles.deleteBody')}
      </ConfirmDialog>
    </div>
  );
}

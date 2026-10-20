import { Plus, Trash2, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { describeError } from '../../api/errors';
import { Chip } from '../../components/badge';
import { Button } from '../../components/button';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { DataTable } from '../../components/data-table';
import { Dialog } from '../../components/dialog';
import { FormField } from '../../components/form-field';
import { PageHeader } from '../../components/page-header';
import { QueryError } from '../../components/query-error';
import { TextField } from '../../components/text-field';
import { useToast } from '../../components/toast-context';
import { useRoleActions, useRoles, type RoleItem } from './users-api';

const KEY = /^[A-Z][A-Z0-9_]*$/;

function AddRoleDialog({
  open,
  roles,
  onClose,
}: {
  open: boolean;
  roles: RoleItem[];
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const { create } = useRoleActions();
  const [key, setKey] = useState('');
  const [name, setName] = useState('');
  const [errors, setErrors] = useState<{ key?: string; name?: boolean }>({});

  const close = () => {
    setKey('');
    setName('');
    setErrors({});
    onClose();
  };
  const submit = async () => {
    const next = {
      key: !KEY.test(key)
        ? t('roles.dialog.keyInvalid')
        : roles.some((role) => role.key === key)
          ? t('roles.dialog.keyTaken')
          : undefined,
      name: !name.trim(),
    };
    setErrors(next);
    if (next.key || next.name) return;
    try {
      await create.mutateAsync({
        key,
        name: name.trim(),
        permissions: [],
      });
      close();
    } catch (error) {
      toast.error(describeError(error, t));
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !next && !create.isPending && close()}
      locked={create.isPending}
      size="lg"
      title={t('roles.dialog.title')}
      icon={<UserPlus />}
      footer={
        <>
          <Button
            variant="secondary"
            disabled={create.isPending}
            onClick={close}
          >
            {t('common.cancel')}
          </Button>
          <Button loading={create.isPending} onClick={() => void submit()}>
            {t('roles.add')}
          </Button>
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
              maxLength={50}
              onChange={(event) => setKey(event.target.value.toUpperCase())}
            />
          )}
        </FormField>
        <FormField
          label={t('roles.dialog.name')}
          error={errors.name ? t('roles.dialog.nameRequired') : undefined}
        >
          {(control) => (
            <TextField
              {...control}
              value={name}
              maxLength={100}
              onChange={(event) => setName(event.target.value)}
            />
          )}
        </FormField>
      </div>
    </Dialog>
  );
}

/** Settings / User roles: the roles people can hold, how many do, and which can be removed (those nobody holds). */
export function RolesPage() {
  const { t } = useTranslation();
  const roles = useRoles();
  const { remove } = useRoleActions();
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<RoleItem | null>(null);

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
      {roles.isError && !roles.data ? (
        <QueryError error={roles.error} onRetry={() => void roles.refetch()} />
      ) : (
        <DataTable
          label={t('roles.title')}
          rows={roles.data ?? []}
          rowId={(role) => role.id}
          loading={roles.isPending}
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
                role.userCount > 0 ? (
                  <Link
                    to={`/settings/users?role=${encodeURIComponent(role.id)}`}
                    className="text-primary hover:underline"
                  >
                    {t('roles.users', { count: role.userCount })}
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
                  disabled={role.userCount > 0}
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
      )}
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
        roles={roles.data ?? []}
        onClose={() => setAdding(false)}
      />
      <ConfirmDialog
        open={!!deleting}
        title={t('roles.deleteTitle')}
        confirmLabel={t('roles.deleteConfirm')}
        busy={remove.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={() => {
          if (!deleting) return;
          remove.mutate(
            { id: deleting.id, name: deleting.name },
            { onSettled: () => setDeleting(null) },
          );
        }}
      >
        {t('roles.deleteBody')}
      </ConfirmDialog>
    </div>
  );
}

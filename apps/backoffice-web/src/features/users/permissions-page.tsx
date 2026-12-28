import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useBlocker } from 'react-router';
import { describeError } from '../../api/errors';
import { Chip } from '../../components/badge';
import { Button } from '../../components/button';
import { Checkbox } from '../../components/checkbox';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { PageHeader } from '../../components/page-header';
import { QueryError } from '../../components/query-error';
import { useToast } from '../../components/toast-context';
import { holds, PERMISSION_COLUMNS, withColumn } from './permission-columns';
import { useRoleActions, useRoles } from './users-api';

/**
 * Settings / Role permissions: one row per role and one column per group of permissions. Ticking a box gives the
 * role those permissions; nothing is stored until Save changes. The Admin always keeps user management, and the API
 * refuses any change that would leave nobody able to manage users or roles.
 */
export function PermissionsPage() {
  const { t } = useTranslation();
  const toast = useToast();
  const roles = useRoles();
  const { update } = useRoleActions();
  // What was changed since the last save: the whole list of permissions of each role that was touched
  const [edits, setEdits] = useState<Record<string, string[]>>({});
  const [saving, setSaving] = useState(false);

  const rows = roles.data ?? [];
  const permissionsOf = (id: string, saved: string[]) => edits[id] ?? saved;
  const changed = rows.filter((role) => {
    const now = edits[role.id];
    return (
      now &&
      (now.length !== role.permissions.length ||
        now.some((permission) => !role.permissions.includes(permission)))
    );
  });
  const dirty = changed.length > 0;
  // Leaving with boxes ticked and not saved asks first
  const blocker = useBlocker(dirty && !saving);

  const save = async () => {
    setSaving(true);
    let failed = false;
    for (const role of changed) {
      try {
        await update.mutateAsync({ id: role.id, permissions: edits[role.id] });
        setEdits((current) => {
          const rest = { ...current };
          delete rest[role.id];
          return rest;
        });
      } catch (error) {
        failed = true;
        toast.error(`${role.name}: ${describeError(error, t)}`);
      }
    }
    setSaving(false);
    if (!failed) toast.success(t('permissions.saved'));
  };

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        crumbs={[{ label: t('nav.settings') }, { label: t('nav.permissions') }]}
        title={t('permissions.title')}
        description={t('permissions.description')}
      />
      {roles.isError && !roles.data ? (
        <QueryError error={roles.error} onRetry={() => void roles.refetch()} />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-line bg-white">
          <table
            aria-label={t('permissions.title')}
            className="w-full min-w-[58rem] table-fixed border-collapse text-left"
          >
            <thead>
              <tr className="bg-surface align-bottom">
                <th
                  scope="col"
                  className="w-48 px-6 py-5 text-[15px] font-normal text-text-muted"
                >
                  {t('permissions.role')}
                </th>
                {PERMISSION_COLUMNS.map((column) => (
                  <th
                    key={column.key}
                    scope="col"
                    className="border-l border-line px-1 py-4 text-center font-normal"
                  >
                    <span className="block text-[15px] leading-5 font-semibold text-text">
                      {t(`permissions.columns.${column.key}.title`)}
                    </span>
                    <span className="mt-1 block text-[11px] leading-4 text-text-muted">
                      {t(`permissions.columns.${column.key}.hint`)}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((role) => {
                const current = permissionsOf(role.id, role.permissions);
                return (
                  <tr key={role.id} className="border-t border-line">
                    <th
                      scope="row"
                      className="px-6 py-5 text-left align-middle font-normal [overflow-wrap:anywhere]"
                    >
                      <span className="block text-[15px] text-text">
                        {role.name}
                      </span>
                      <Chip className="mt-2 font-mono text-[10px] uppercase">
                        {role.key}
                      </Chip>
                    </th>
                    {PERMISSION_COLUMNS.map((column) => {
                      const locked =
                        role.key === 'ADMIN' && column.key === 'users';
                      return (
                        <td
                          key={column.key}
                          className="border-l border-line px-3 py-5 text-center align-middle"
                        >
                          <div className="flex justify-center">
                            <Checkbox
                              aria-label={t('permissions.cell', {
                                role: role.name,
                                permission: t(
                                  `permissions.columns.${column.key}.title`,
                                ),
                              })}
                              checked={locked || holds(current, column)}
                              disabled={locked || saving}
                              onCheckedChange={(on) =>
                                setEdits((all) => ({
                                  ...all,
                                  [role.id]: withColumn(
                                    permissionsOf(role.id, role.permissions),
                                    column,
                                    on,
                                  ),
                                }))
                              }
                            />
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex justify-end gap-3">
        <Button
          variant="secondary"
          disabled={!dirty || saving}
          onClick={() => setEdits({})}
        >
          {t('common.cancel')}
        </Button>
        <Button disabled={!dirty} loading={saving} onClick={() => void save()}>
          {t('permissions.save')}
        </Button>
      </div>
      <ConfirmDialog
        open={blocker.state === 'blocked'}
        title={t('permissions.leave.title')}
        confirmLabel={t('permissions.leave.leave')}
        onClose={() => blocker.reset?.()}
        onConfirm={() => blocker.proceed?.()}
      >
        {t('permissions.leave.body')}
      </ConfirmDialog>
    </div>
  );
}

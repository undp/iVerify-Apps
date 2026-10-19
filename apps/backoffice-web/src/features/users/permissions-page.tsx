import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/button';
import { Chip } from '../../components/badge';
import { Checkbox } from '../../components/checkbox';
import { PageHeader } from '../../components/page-header';
import { useToast } from '../../components/toast-context';
import { PERMISSION_COLUMNS, PERMISSION_GRID, ROLES } from '../../mocks/data';

type Grid = Record<string, string[]>;

/**
 * Settings / Role permissions: one row per role and one column per group of permissions. Ticking a box gives the
 * role that permission; nothing is stored until Save changes. The Admin always keeps user management, so nobody can
 * lock everyone out.
 */
export function PermissionsPage() {
  const { t } = useTranslation();
  const toast = useToast();
  const [saved, setSaved] = useState<Grid>(PERMISSION_GRID);
  const [grid, setGrid] = useState<Grid>(PERMISSION_GRID);
  const dirty = JSON.stringify(grid) !== JSON.stringify(saved);

  const toggle = (role: string, column: string, on: boolean) =>
    setGrid((current) => ({
      ...current,
      [role]: on
        ? [...(current[role] ?? []), column]
        : (current[role] ?? []).filter((key) => key !== column),
    }));

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        crumbs={[{ label: t('nav.settings') }, { label: t('nav.permissions') }]}
        title={t('permissions.title')}
        description={t('permissions.description')}
      />
      <div className="overflow-x-auto rounded-xl border border-line bg-white">
        <table
          aria-label={t('permissions.title')}
          className="w-full border-collapse text-left"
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
                  className="border-l border-line px-3 py-4 text-center font-normal"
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
            {ROLES.map((role) => (
              <tr key={role.key} className="border-t border-line">
                <th
                  scope="row"
                  className="px-6 py-5 text-left align-middle font-normal"
                >
                  <span className="block text-[15px] text-text">
                    {role.name}
                  </span>
                  <Chip className="mt-2 font-mono text-[10px] uppercase">
                    {role.key}
                  </Chip>
                </th>
                {PERMISSION_COLUMNS.map((column) => {
                  const locked = role.key === 'ADMIN' && column.key === 'users';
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
                          checked={
                            locked ||
                            (grid[role.key] ?? []).includes(column.key)
                          }
                          disabled={locked}
                          onCheckedChange={(on) =>
                            toggle(role.key, column.key, on)
                          }
                        />
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex justify-end gap-3">
        <Button
          variant="secondary"
          disabled={!dirty}
          onClick={() => setGrid(saved)}
        >
          {t('common.cancel')}
        </Button>
        <Button
          disabled={!dirty}
          onClick={() => {
            setSaved(grid);
            toast.success(t('permissions.saved'));
          }}
        >
          {t('permissions.save')}
        </Button>
      </div>
    </div>
  );
}

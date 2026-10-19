import { KeyRound, Pencil, Plus, UserMinus, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '../../components/avatar';
import { Badge, Chip } from '../../components/badge';
import { Button } from '../../components/button';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { DataTable } from '../../components/data-table';
import { RowMenu } from '../../components/dropdown-menu';
import { EmptyState } from '../../components/empty-state';
import { FilterBar, SearchFilter } from '../../components/filter-bar';
import { FormField } from '../../components/form-field';
import { PageHeader } from '../../components/page-header';
import { Pagination } from '../../components/pagination';
import { Select } from '../../components/select';
import { useToast } from '../../components/toast-context';
import { pageOf, useListState } from '../../hooks/use-list-state';
import { PEOPLE, ROLES, type Person } from '../../mocks/data';
import { UserDialog } from './add-user-dialog';

const tone = {
  active: 'published',
  invited: 'review',
  deactivated: 'pending',
} as const;

/** Settings / Users: everyone who can sign in, with their role, state and last sign-in. */
export function UsersPage() {
  const { t } = useTranslation();
  const toast = useToast();
  const [people, setPeople] = useState<Person[]>(PEOPLE);
  const [dialog, setDialog] = useState<{ person: Person | null } | null>(null);
  const [toggling, setToggling] = useState<Person | null>(null);
  const list = useListState({ q: '', role: '', state: '' });
  const { q, role, state } = list.filters;

  const matching = people.filter(
    (person) =>
      (!role || person.role === role) &&
      (!state || person.state === state) &&
      (!q ||
        `${person.name} ${person.email}`
          .toLowerCase()
          .includes(q.toLowerCase())),
  );

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        crumbs={[{ label: t('nav.settings') }, { label: t('nav.users') }]}
        title={t('users.title')}
        description={t('users.description')}
        action={
          <Button className="gap-2" onClick={() => setDialog({ person: null })}>
            <Plus aria-hidden="true" className="size-4" />
            {t('users.add')}
          </Button>
        }
      />
      <FilterBar>
        <SearchFilter
          label={t('users.filters.search')}
          placeholder={t('users.filters.searchPlaceholder')}
          value={q}
          onChange={(value) => list.setFilter('q', value)}
          className="w-72"
        />
        <FormField label={t('users.filters.role')} className="w-44">
          {(control) => (
            <Select
              {...control}
              value={role}
              onValueChange={(value) => list.setFilter('role', value)}
              emptyLabel={t('users.filters.allRoles')}
              options={ROLES.map((item) => ({
                value: item.name,
                label: item.name,
              }))}
            />
          )}
        </FormField>
        <FormField label={t('users.filters.status')} className="w-44">
          {(control) => (
            <Select
              {...control}
              value={state}
              onValueChange={(value) => list.setFilter('state', value)}
              emptyLabel={t('users.filters.allStatuses')}
              options={(['active', 'invited', 'deactivated'] as const).map(
                (value) => ({
                  value,
                  label: t(`users.state.${value}`),
                }),
              )}
            />
          )}
        </FormField>
      </FilterBar>
      <div className="flex flex-col gap-6">
        <DataTable
          label={t('users.title')}
          rows={pageOf(matching, list.page, list.pageSize)}
          rowId={(person) => person.id}
          empty={
            <EmptyState
              title={t('users.empty')}
              description={t('users.emptyHint')}
            />
          }
          columns={[
            {
              key: 'name',
              header: t('users.columns.name'),
              cell: (person) => (
                <div className="flex items-center gap-3">
                  <Avatar
                    name={person.name}
                    muted={person.state === 'deactivated'}
                  />
                  <div className="flex flex-col">
                    <span className="text-[15px] text-text">{person.name}</span>
                    <span className="text-[13px] text-text-muted">
                      {person.email}
                    </span>
                  </div>
                </div>
              ),
            },
            {
              key: 'role',
              header: t('users.columns.role'),
              cell: (person) => <Chip>{person.role}</Chip>,
            },
            {
              key: 'state',
              header: t('users.columns.status'),
              cell: (person) => (
                <Badge tone={tone[person.state]}>
                  {t(`users.state.${person.state}`)}
                </Badge>
              ),
            },
            {
              key: 'open',
              header: t('users.columns.open'),
              cell: (person) => person.openStories,
            },
            {
              key: 'login',
              header: t('users.columns.login'),
              cell: (person) => (
                <div className="flex flex-col">
                  <span>{person.lastLogin || t('users.never')}</span>
                  <span className="text-[13px] text-text-muted">
                    {person.lastLoginAgo}
                  </span>
                </div>
              ),
            },
            {
              key: 'action',
              header: t('users.columns.action'),
              className: 'w-20 text-right',
              cell: (person) => (
                <RowMenu
                  name={person.name}
                  items={[
                    {
                      label: t('users.menu.edit'),
                      icon: <Pencil />,
                      onSelect: () => setDialog({ person }),
                    },
                    {
                      label: t('users.menu.reset'),
                      icon: <KeyRound />,
                      onSelect: () =>
                        toast.success(
                          t('users.resetDone', { name: person.name }),
                        ),
                    },
                    {
                      label: t(
                        person.state === 'deactivated'
                          ? 'users.menu.activate'
                          : 'users.menu.deactivate',
                      ),
                      icon:
                        person.state === 'deactivated' ? (
                          <UserPlus />
                        ) : (
                          <UserMinus />
                        ),
                      danger: person.state !== 'deactivated',
                      onSelect: () => setToggling(person),
                    },
                  ]}
                />
              ),
            },
          ]}
        />
        <Pagination
          page={list.page}
          pageSize={list.pageSize}
          total={matching.length}
          onPageChange={list.setPage}
          onPageSizeChange={list.setPageSize}
        />
      </div>
      <UserDialog
        open={!!dialog}
        person={dialog?.person}
        onClose={() => setDialog(null)}
      />
      <ConfirmDialog
        open={!!toggling}
        title={t(
          toggling?.state === 'deactivated'
            ? 'users.activate.title'
            : 'users.deactivate.title',
        )}
        confirmLabel={t(
          toggling?.state === 'deactivated'
            ? 'users.menu.activate'
            : 'users.menu.deactivate',
        )}
        icon={<UserMinus />}
        onClose={() => setToggling(null)}
        onConfirm={() => {
          if (!toggling) return;
          const next =
            toggling.state === 'deactivated' ? 'active' : 'deactivated';
          setPeople((all) =>
            all.map((person) =>
              person.id === toggling.id ? { ...person, state: next } : person,
            ),
          );
          toast.success(t('users.toggled', { name: toggling.name }));
          setToggling(null);
        }}
      >
        {t(
          toggling?.state === 'deactivated'
            ? 'users.activate.body'
            : 'users.deactivate.body',
          {
            name: toggling?.name,
          },
        )}
      </ConfirmDialog>
    </div>
  );
}

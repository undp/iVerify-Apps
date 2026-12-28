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
import { activeFilters } from '../../lib/saved-filters';
import { FormField } from '../../components/form-field';
import { PageHeader } from '../../components/page-header';
import { Pagination } from '../../components/pagination';
import { QueryError } from '../../components/query-error';
import { Select } from '../../components/select';
import { useToast } from '../../components/toast-context';
import { pageOf, useListState } from '../../hooks/use-list-state';
import { formatDate, formatDateTime, formatRelative } from '../../lib/format';
import { UserDialog } from './add-user-dialog';
import { InvitationLinkDialog, type SentLink } from './invitation-link-dialog';
import {
  stateOf,
  useRoles,
  useUserActions,
  useUsers,
  type UserItem,
} from './users-api';

const tone = {
  active: 'published',
  invited: 'review',
  deactivated: 'pending',
} as const;

/** Settings / Users: everyone who can sign in, with their role, state and last sign-in. */
export function UsersPage() {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const users = useUsers();
  const roles = useRoles();
  const { setActive, reset } = useUserActions();
  const toast = useToast();

  /** Tells the admin what happened to the link: it was emailed, or here it is. */
  const linkSent = (sent: SentLink) => {
    if (sent.emailSent) {
      toast.success(
        t(sent.purpose === 'reset' ? 'users.linkSent' : 'users.invited', {
          name: sent.user.name,
          email: sent.user.email,
        }),
      );
    } else {
      setHandOver(sent);
    }
  };
  const sendLink = (person: UserItem) =>
    reset.mutate(person.id, {
      onSuccess: (data) => linkSent(data.resetUserPassword),
    });
  const [dialog, setDialog] = useState<{ person: UserItem | null } | null>(
    null,
  );
  const [toggling, setToggling] = useState<UserItem | null>(null);
  // The link to pass on, when the email with it could not go out
  const [handOver, setHandOver] = useState<SentLink | null>(null);
  // A person who has signed in before, who is about to lose their password until they use the link
  const [resetting, setResetting] = useState<UserItem | null>(null);
  const list = useListState({ q: '', role: '', state: '' });
  const { q, role, state } = list.filters;

  const matching = (users.data ?? []).filter(
    (person) =>
      (!role || person.roleId === role) &&
      (!state || stateOf(person) === state) &&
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
          <Button
            className="gap-2"
            disabled={!roles.data}
            onClick={() => setDialog({ person: null })}
          >
            <Plus aria-hidden="true" className="size-4" />
            {t('users.add')}
          </Button>
        }
      />
      <FilterBar
        active={activeFilters(list.filters)}
        onClear={
          Object.values(list.filters).some(Boolean) ? list.clear : undefined
        }
        search={
          <SearchFilter
            label={t('users.filters.search')}
            placeholder={t('users.filters.searchPlaceholder')}
            value={q}
            onChange={(value) => list.setFilter('q', value)}
            className="w-72"
          />
        }
      >
        <FormField label={t('users.filters.role')} className="w-44">
          {(control) => (
            <Select
              {...control}
              value={role}
              onValueChange={(value) => list.setFilter('role', value)}
              emptyLabel={t('users.filters.allRoles')}
              options={(roles.data ?? []).map((item) => ({
                value: item.id,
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
      {users.isError && !users.data ? (
        <QueryError error={users.error} onRetry={() => void users.refetch()} />
      ) : (
        <div className="flex flex-col gap-6">
          <DataTable
            label={t('users.title')}
            rows={pageOf(matching, list.page, list.pageSize)}
            rowId={(person) => person.id}
            loading={users.isPending}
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
                  <div className="flex max-w-80 items-center gap-3">
                    <Avatar
                      name={person.name}
                      src={person.avatarUrl}
                      muted={stateOf(person) === 'deactivated'}
                    />
                    <div className="flex min-w-0 flex-col">
                      <span
                        className="truncate text-[15px] text-text"
                        title={person.name}
                      >
                        {person.name}
                      </span>
                      <span
                        className="truncate text-[13px] text-text-muted"
                        title={person.email}
                      >
                        {person.email}
                      </span>
                    </div>
                  </div>
                ),
              },
              {
                key: 'role',
                header: t('users.columns.role'),
                cell: (person) => (
                  <Chip>
                    {roles.data?.find((item) => item.id === person.roleId)
                      ?.name ?? person.roleName}
                  </Chip>
                ),
              },
              {
                key: 'state',
                header: t('users.columns.status'),
                cell: (person) => (
                  <Badge tone={tone[stateOf(person)]}>
                    {t(`users.state.${stateOf(person)}`)}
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
                cell: (person) =>
                  person.lastLoginAt ? (
                    <div className="flex flex-col">
                      <span>
                        {formatDateTime(person.lastLoginAt, language)}
                      </span>
                      <span className="text-[13px] text-text-muted">
                        {formatRelative(person.lastLoginAt, language)}
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-col">
                      <span>{t('users.never')}</span>
                      {stateOf(person) === 'invited' && (
                        <span className="text-[13px] text-text-muted">
                          {t('users.inviteSent', {
                            date: formatDate(
                              person.passwordChangedAt ?? person.createdAt,
                              language,
                            ),
                          })}
                          {' · '}
                          {person.invitationExpiresAt &&
                          new Date(person.invitationExpiresAt) > new Date()
                            ? t('users.inviteExpires', {
                                date: formatDate(
                                  person.invitationExpiresAt,
                                  language,
                                ),
                              })
                            : t('users.inviteExpired')}
                        </span>
                      )}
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
                      ...(person.isActive
                        ? [
                            {
                              label: t(
                                stateOf(person) === 'invited'
                                  ? 'users.menu.resend'
                                  : 'users.menu.reset',
                              ),
                              icon: <KeyRound />,
                              onSelect: () =>
                                stateOf(person) === 'invited'
                                  ? sendLink(person)
                                  : setResetting(person),
                            },
                          ]
                        : []),
                      {
                        label: t(
                          person.isActive
                            ? 'users.menu.deactivate'
                            : 'users.menu.activate',
                        ),
                        icon: person.isActive ? <UserMinus /> : <UserPlus />,
                        danger: person.isActive,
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
      )}
      <UserDialog
        open={!!dialog}
        person={dialog?.person}
        roles={roles.data ?? []}
        onClose={() => setDialog(null)}
        onInvited={linkSent}
      />
      <InvitationLinkDialog
        result={handOver}
        onClose={() => setHandOver(null)}
      />
      <ConfirmDialog
        open={!!resetting}
        title={t('users.resetConfirm.title')}
        confirmLabel={t('users.resetConfirm.confirm')}
        busy={reset.isPending}
        onClose={() => setResetting(null)}
        onConfirm={() => {
          if (!resetting) return;
          reset.mutate(resetting.id, {
            onSuccess: (data) => linkSent(data.resetUserPassword),
            onSettled: () => setResetting(null),
          });
        }}
      >
        {t('users.resetConfirm.body', { name: resetting?.name })}
      </ConfirmDialog>
      <ConfirmDialog
        open={!!toggling}
        title={t(
          toggling?.isActive
            ? 'users.deactivate.title'
            : 'users.activate.title',
        )}
        confirmLabel={t(
          toggling?.isActive ? 'users.menu.deactivate' : 'users.menu.activate',
        )}
        icon={<UserMinus />}
        busy={setActive.isPending}
        onClose={() => setToggling(null)}
        onConfirm={() => {
          if (!toggling) return;
          setActive.mutate(
            { id: toggling.id, isActive: !toggling.isActive },
            { onSettled: () => setToggling(null) },
          );
        }}
      >
        {t(
          toggling?.isActive ? 'users.deactivate.body' : 'users.activate.body',
          { name: toggling?.name },
        )}
      </ConfirmDialog>
    </div>
  );
}

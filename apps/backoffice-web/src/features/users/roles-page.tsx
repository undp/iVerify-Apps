import { Pencil, Plus, Trash2, UserPlus } from 'lucide-react';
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
import { Textarea, TextField } from '../../components/text-field';
import { useToast } from '../../components/toast-context';
import { DialogTabs, TranslationBlocks } from '../configurations/config-parts';
import {
  nameDraftOf,
  nameTranslationsOf,
  type NameDraft,
} from '../configurations/translation-drafts';
import { useTranslationLanguages } from '../configurations/translation-languages';
import { useRoleActions, useRoles, type RoleItem } from './users-api';

const KEY = /^[A-Z][A-Z0-9_]*$/;

/** Adds a role, or (with `role`) changes its name and description and the translations of them. */
function RoleDialog({
  open,
  role,
  roles,
  onClose,
}: {
  open: boolean;
  role: RoleItem | null;
  roles: RoleItem[];
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const languages = useTranslationLanguages();
  const { create, update } = useRoleActions();
  const [tab, setTab] = useState('details');
  const [key, setKey] = useState('');
  const [draft, setDraft] = useState<NameDraft>(nameDraftOf(undefined));
  const [errors, setErrors] = useState<{ key?: string; name?: boolean }>({});
  const [seen, setSeen] = useState<string | null>(null);
  const saving = create.isPending || update.isPending;

  const opened = open ? (role?.id ?? 'new') : null;
  if (opened !== seen) {
    setSeen(opened);
    if (opened) {
      setKey(role?.key ?? '');
      setDraft(nameDraftOf(role?.translations));
      setTab('details');
      setErrors({});
    }
  }

  const submit = async () => {
    const next = {
      key: role
        ? undefined
        : !KEY.test(key)
          ? t('roles.dialog.keyInvalid')
          : roles.some((other) => other.key === key)
            ? t('roles.dialog.keyTaken')
            : undefined,
      name: !draft.name.trim(),
    };
    setErrors(next);
    if (next.key || next.name) {
      setTab('details');
      return;
    }
    // English is the role's own name and description; the other languages follow
    const translations = nameTranslationsOf(draft, languages).filter(
      (texts) => texts.languageCode !== 'en',
    );
    try {
      if (role) {
        await update.mutateAsync({
          id: role.id,
          name: draft.name.trim(),
          description: draft.description.trim() || null,
          translations,
        });
        toast.success(t('roles.saved', { name: draft.name.trim() }));
      } else {
        await create.mutateAsync({
          key,
          name: draft.name.trim(),
          description: draft.description.trim() || null,
          permissions: [],
          translations,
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
      onOpenChange={(next) => !next && !saving && onClose()}
      locked={saving}
      size="lg"
      title={t(role ? 'roles.dialog.editTitle' : 'roles.dialog.title')}
      icon={role ? <Pencil /> : <UserPlus />}
      footer={
        <>
          <Button variant="secondary" disabled={saving} onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button loading={saving} onClick={() => void submit()}>
            {t(role ? 'config.saveChanges' : 'roles.add')}
          </Button>
        </>
      }
    >
      <DialogTabs
        tab={tab}
        onTab={setTab}
        details={
          <div className="flex flex-col gap-5">
            <FormField
              label={t('roles.dialog.key')}
              hint={t(role ? 'roles.dialog.keyFixed' : 'roles.dialog.keyHint')}
              required
              error={errors.key}
            >
              {(control) => (
                <TextField
                  {...control}
                  placeholder="SOCIAL_MEDIA_EDITOR"
                  value={key}
                  maxLength={50}
                  disabled={!!role}
                  onChange={(event) => {
                    setKey(event.target.value.toUpperCase());
                    setErrors((e) => ({ ...e, key: undefined }));
                  }}
                />
              )}
            </FormField>
            <FormField
              label={t('roles.dialog.name')}
              required
              error={errors.name ? t('roles.dialog.nameRequired') : undefined}
            >
              {(control) => (
                <TextField
                  {...control}
                  value={draft.name}
                  maxLength={100}
                  onChange={(event) => {
                    setDraft((d) => ({ ...d, name: event.target.value }));
                    setErrors((e) => ({ ...e, name: false }));
                  }}
                />
              )}
            </FormField>
            <FormField label={t('roles.dialog.description')}>
              {(control) => (
                <Textarea
                  {...control}
                  rows={3}
                  maxLength={255}
                  value={draft.description}
                  onChange={(event) =>
                    setDraft((d) => ({ ...d, description: event.target.value }))
                  }
                />
              )}
            </FormField>
          </div>
        }
        language={
          <TranslationBlocks
            intro={t('roles.dialog.translateIntro')}
            languages={languages}
            fields={[
              {
                key: 'name',
                label: (language) =>
                  t('roles.dialog.languageName', { language }),
              },
              {
                key: 'description',
                label: (language) =>
                  t('roles.dialog.languageDescription', { language }),
                multiline: true,
              },
            ]}
            values={draft.translations}
            onChange={(code, field, value) =>
              setDraft((d) => ({
                ...d,
                translations: {
                  ...d.translations,
                  [code]: { ...d.translations[code], [field]: value },
                },
              }))
            }
          />
        }
      />
    </Dialog>
  );
}

/** Settings / User roles: the roles people can hold, how many do, and which can be removed (those nobody holds). */
export function RolesPage() {
  const { t } = useTranslation();
  const roles = useRoles();
  const { remove } = useRoleActions();
  const [editing, setEditing] = useState<RoleItem | 'new' | null>(null);
  const [deleting, setDeleting] = useState<RoleItem | null>(null);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        crumbs={[{ label: t('nav.settings') }, { label: t('nav.roles') }]}
        title={t('roles.title')}
        description={t('roles.description')}
        action={
          <Button className="gap-2" onClick={() => setEditing('new')}>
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
              className: 'w-56 text-right',
              cell: (role) => (
                <div className="flex justify-end gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    className="gap-1.5"
                    aria-label={t('roles.editRole', { name: role.name })}
                    onClick={() => setEditing(role)}
                  >
                    <Pencil aria-hidden="true" className="size-3.5" />
                    {t('roles.edit')}
                  </Button>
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
                </div>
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
      <RoleDialog
        open={editing !== null}
        role={editing === 'new' ? null : editing}
        roles={roles.data ?? []}
        onClose={() => setEditing(null)}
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

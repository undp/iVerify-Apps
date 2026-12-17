import { CreditCard, Lock, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { describeError } from '../../api/errors';
import { Button } from '../../components/button';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { Dialog } from '../../components/dialog';
import { FormField } from '../../components/form-field';
import { QueryError } from '../../components/query-error';
import { Select } from '../../components/select';
import { Skeleton } from '../../components/spinner';
import { TextField } from '../../components/text-field';
import { useToast } from '../../components/toast-context';
import { useUnsavedClose } from '../../hooks/use-unsaved-close';
import { ListCard, SectionHeader } from './config-parts';
import {
  useConfigActions,
  useLanguages,
  type LanguageItem,
} from './configurations-api';

/** 2 or 3 letters, optionally followed by parts of letters or digits, such as pt or pt-cv (as the API asks). */
const CODE = /^[a-z]{2,3}(-[a-z0-9]{2,8}){0,2}$/;

function AddLanguageDialog({
  open,
  languages,
  onClose,
}: {
  open: boolean;
  languages: LanguageItem[];
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const { createLanguage } = useConfigActions();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [base, setBase] = useState('en');
  const [errors, setErrors] = useState<{ name?: boolean; code?: string }>({});

  const close = () => {
    setName('');
    setCode('');
    setBase('en');
    setErrors({});
    onClose();
  };

  const dirty = !!name.trim() || !!code || base !== 'en';
  const unsaved = useUnsavedClose(dirty, close);

  const submit = async () => {
    const next = {
      name: !name.trim(),
      code: !CODE.test(code)
        ? t('config.languages.codeInvalid')
        : languages.some((language) => language.code === code)
          ? t('config.languages.codeTaken')
          : undefined,
    };
    setErrors(next);
    const parent = languages.find((language) => language.code === base);
    if (next.name || next.code || !parent) return;
    try {
      await createLanguage.mutateAsync({
        name: name.trim(),
        code,
        baseLanguageId: parent.id,
      });
      toast.success(t('config.languages.added', { name: name.trim() }));
      close();
    } catch (error) {
      toast.error(describeError(error, t));
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) =>
        !next && !createLanguage.isPending && unsaved.request()
      }
      locked={createLanguage.isPending}
      size="md"
      title={t('config.languages.addTitle')}
      icon={<CreditCard />}
      footer={
        <>
          <Button
            variant="secondary"
            disabled={createLanguage.isPending}
            onClick={unsaved.request}
          >
            {t('common.cancel')}
          </Button>
          <Button
            loading={createLanguage.isPending}
            onClick={() => void submit()}
          >
            {t('config.saveChanges')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <FormField
          label={t('config.languages.name')}
          required
          error={errors.name ? t('config.languages.nameRequired') : undefined}
        >
          {(control) => (
            <TextField
              {...control}
              placeholder="Portuguese"
              maxLength={100}
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setErrors((e) => ({ ...e, name: false }));
              }}
            />
          )}
        </FormField>
        <FormField
          label={t('config.languages.code')}
          hint={t('config.languages.codeHint')}
          required
          error={errors.code}
        >
          {(control) => (
            <TextField
              {...control}
              maxLength={35}
              placeholder="pt"
              value={code}
              onChange={(event) => {
                setCode(event.target.value.toLowerCase());
                setErrors((e) => ({ ...e, code: undefined }));
              }}
            />
          )}
        </FormField>
        <FormField
          label={t('config.languages.base')}
          hint={t('config.languages.baseHint')}
        >
          {(control) => (
            <Select
              {...control}
              value={base}
              onValueChange={setBase}
              options={languages.map((language) => ({
                value: language.code,
                label: `${language.name} (${language.code})`,
              }))}
            />
          )}
        </FormField>
      </div>
      {unsaved.dialog}
    </Dialog>
  );
}

/** Configurations / Languages: the languages the portal and the website are translated into, and the default one. */
export function LanguagesTab() {
  const { t } = useTranslation();
  const toast = useToast();
  const languages = useLanguages();
  const { removeLanguage, setDefaultLanguage } = useConfigActions();
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<LanguageItem | null>(null);
  const [defaulting, setDefaulting] = useState<LanguageItem | null>(null);
  const all = languages.data ?? [];
  const nameOf = (code: string | null) =>
    all.find((language) => language.code === code)?.name ?? '';

  return (
    <div className="flex flex-col gap-6">
      <SectionHeader
        title={t('config.languages.title')}
        hint={t('config.languages.hint')}
        addLabel={t('config.languages.add')}
        onAdd={() => setAdding(true)}
      />
      {languages.isError && !languages.data ? (
        <QueryError
          error={languages.error}
          onRetry={() => void languages.refetch()}
        />
      ) : languages.isPending ? (
        <Skeleton className="h-20 w-full" />
      ) : (
        <div className="flex flex-col gap-4">
          {all.map((language) => (
            <ListCard
              key={language.id}
              highlighted={language.isDefault}
              className="flex flex-wrap items-center gap-x-4 gap-y-3 !py-4"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-line bg-white text-xs font-bold text-text-muted uppercase">
                {language.code.slice(0, 2)}
              </span>
              <div className="flex min-w-[10rem] flex-1 flex-col">
                <span className="text-[15px] text-text">
                  <b className="font-semibold">{language.name}</b> (
                  {language.code})
                </span>
                <span className="text-[13px] text-text-muted">
                  {language.baseLanguageCode
                    ? t('config.languages.basedOn', {
                        name: nameOf(language.baseLanguageCode),
                      })
                    : t('config.languages.builtIn')}
                </span>
              </div>
              {language.isDefault ? (
                <span className="flex items-center gap-3 text-[13px] font-medium text-primary">
                  <span className="flex items-center gap-1.5">
                    <span className="size-1.5 rounded-full bg-primary" />
                    {t('config.languages.current')}
                  </span>
                  <Lock
                    aria-label={t('config.languages.locked')}
                    className="size-3.5 text-slate-400"
                  />
                </span>
              ) : (
                <div className="flex items-center gap-4">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setDefaulting(language)}
                  >
                    {t('config.languages.setDefault')}
                  </Button>
                  {!language.isBuiltIn && (
                    <button
                      type="button"
                      aria-label={t('config.languages.removeLanguage', {
                        name: language.name,
                      })}
                      onClick={() => setRemoving(language)}
                      className="rounded p-1 text-danger hover:bg-red-50"
                    >
                      <Trash2 aria-hidden="true" className="size-4" />
                    </button>
                  )}
                </div>
              )}
            </ListCard>
          ))}
        </div>
      )}
      <p className="text-[13px] text-text-muted">
        {t('config.languages.note')}
      </p>
      <AddLanguageDialog
        open={adding}
        languages={all}
        onClose={() => setAdding(false)}
      />
      <ConfirmDialog
        open={!!defaulting}
        title={t('config.languages.defaultTitle')}
        confirmLabel={t('config.languages.setDefault')}
        busy={setDefaultLanguage.isPending}
        onClose={() => setDefaulting(null)}
        onConfirm={() => {
          if (!defaulting) return;
          setDefaultLanguage.mutate(defaulting.id, {
            onSuccess: () =>
              toast.success(
                t('config.languages.defaultSet', { name: defaulting.name }),
              ),
            onSettled: () => setDefaulting(null),
          });
        }}
      >
        {t('config.languages.defaultBody', { name: defaulting?.name ?? '' })}
      </ConfirmDialog>
      <ConfirmDialog
        open={!!removing}
        title={t('config.languages.removeTitle')}
        confirmLabel={t('config.remove')}
        busy={removeLanguage.isPending}
        onClose={() => setRemoving(null)}
        onConfirm={() => {
          if (!removing) return;
          removeLanguage.mutate(removing.id, {
            onSuccess: () =>
              toast.success(
                t('config.languages.removed', { name: removing.name }),
              ),
            onSettled: () => setRemoving(null),
          });
        }}
      >
        {t('config.languages.removeBody')}
      </ConfirmDialog>
    </div>
  );
}

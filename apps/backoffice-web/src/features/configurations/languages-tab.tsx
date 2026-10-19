import { CreditCard, Lock, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/button';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { cx } from '../../components/cx';
import { Dialog } from '../../components/dialog';
import { FormField } from '../../components/form-field';
import { Select } from '../../components/select';
import { TextField } from '../../components/text-field';
import { useToast } from '../../components/toast-context';
import { LANGUAGES, type LanguageConfig } from '../../mocks/data';
import { ListCard, SectionHeader } from './config-parts';

const CODE = /^[a-z]{2}$/;

function AddLanguageDialog({
  open,
  languages,
  onClose,
  onAdd,
}: {
  open: boolean;
  languages: LanguageConfig[];
  onClose: () => void;
  onAdd: (language: LanguageConfig) => void;
}) {
  const { t } = useTranslation();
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

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !next && close()}
      size="md"
      title={t('config.languages.addTitle')}
      icon={<CreditCard />}
      footer={
        <>
          <Button variant="secondary" onClick={close}>
            {t('common.cancel')}
          </Button>
          <Button
            onClick={() => {
              const next = {
                name: !name.trim(),
                code: !CODE.test(code)
                  ? t('config.languages.codeInvalid')
                  : languages.some((language) => language.code === code)
                    ? t('config.languages.codeTaken')
                    : undefined,
              };
              setErrors(next);
              if (next.name || next.code) return;
              const parent = languages.find(
                (language) => language.code === base,
              );
              onAdd({
                code,
                name: name.trim(),
                basedOn: parent?.name ?? 'English',
                isDefault: false,
                builtIn: false,
              });
              close();
            }}
          >
            {t('config.saveChanges')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <FormField
          label={t('config.languages.name')}
          error={errors.name ? t('config.languages.nameRequired') : undefined}
        >
          {(control) => (
            <TextField
              {...control}
              placeholder="Portuguese"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          )}
        </FormField>
        <FormField
          label={t('config.languages.code')}
          hint={t('config.languages.codeHint')}
          error={errors.code}
        >
          {(control) => (
            <TextField
              {...control}
              maxLength={2}
              placeholder="pt"
              value={code}
              onChange={(event) => setCode(event.target.value.toLowerCase())}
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
    </Dialog>
  );
}

/** Configurations / Languages: the languages the portal and the website are translated into, and the default one. */
export function LanguagesTab() {
  const { t } = useTranslation();
  const toast = useToast();
  const [languages, setLanguages] = useState<LanguageConfig[]>(LANGUAGES);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<LanguageConfig | null>(null);

  return (
    <div className="flex flex-col gap-6">
      <SectionHeader
        title={t('config.languages.title')}
        hint={t('config.languages.hint')}
        addLabel={t('config.languages.add')}
        onAdd={() => setAdding(true)}
      />
      <div className="flex flex-col gap-4">
        {languages.map((language) => (
          <ListCard
            key={language.code}
            highlighted={language.isDefault}
            className="flex items-center gap-4 !py-4"
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-line bg-white text-xs font-bold text-text-muted uppercase">
              {language.code}
            </span>
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="text-[15px] text-text">
                <b className="font-semibold">{language.name}</b> (
                {language.code})
              </span>
              <span className="text-[13px] text-text-muted">
                {language.builtIn
                  ? t('config.languages.builtIn')
                  : t('config.languages.basedOn', { name: language.basedOn })}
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
                  onClick={() => {
                    setLanguages((all) =>
                      all.map((item) => ({
                        ...item,
                        isDefault: item.code === language.code,
                      })),
                    );
                    toast.success(
                      t('config.languages.defaultSet', { name: language.name }),
                    );
                  }}
                >
                  {t('config.languages.setDefault')}
                </Button>
                <button
                  type="button"
                  aria-label={t('config.languages.removeLanguage', {
                    name: language.name,
                  })}
                  onClick={() => setRemoving(language)}
                  className={cx('rounded p-1 text-danger hover:bg-red-50')}
                >
                  <Trash2 aria-hidden="true" className="size-4" />
                </button>
              </div>
            )}
          </ListCard>
        ))}
      </div>
      <p className="text-[13px] text-text-muted">
        {t('config.languages.note')}
      </p>
      <AddLanguageDialog
        open={adding}
        languages={languages}
        onClose={() => setAdding(false)}
        onAdd={(language) => {
          setLanguages((all) => [...all, language]);
          toast.success(t('config.languages.added', { name: language.name }));
        }}
      />
      <ConfirmDialog
        open={!!removing}
        title={t('config.languages.removeTitle')}
        confirmLabel={t('config.remove')}
        onClose={() => setRemoving(null)}
        onConfirm={() => {
          if (!removing) return;
          setLanguages((all) =>
            all.filter((item) => item.code !== removing.code),
          );
          toast.success(t('config.languages.removed', { name: removing.name }));
          setRemoving(null);
        }}
      >
        {t('config.languages.removeBody')}
      </ConfirmDialog>
    </div>
  );
}

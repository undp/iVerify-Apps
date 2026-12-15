import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/button';
import { cx } from '../../components/cx';
import { Plus } from 'lucide-react';
import { FormField } from '../../components/form-field';
import { Tabs } from '../../components/tabs';
import { Textarea, TextField } from '../../components/text-field';

/** The heading of a configuration tab: its title, a line about it, and the button that adds one. */
export function SectionHeader({
  title,
  hint,
  addLabel,
  onAdd,
}: {
  title: string;
  hint: string;
  addLabel?: string;
  onAdd?: () => void;
}) {
  return (
    <div className="flex items-start justify-between gap-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold text-ink-soft">{title}</h2>
        <p className="text-sm text-text-muted">{hint}</p>
      </div>
      {addLabel && (
        <Button className="shrink-0 gap-2" onClick={onAdd}>
          <Plus aria-hidden="true" className="size-4" />
          {addLabel}
        </Button>
      )}
    </div>
  );
}

/** FR and ES beside an item: green when that language has its own text, amber when it falls back to English. */
export function LanguageChips({
  translations,
}: {
  translations: Record<string, boolean>;
}) {
  const { t } = useTranslation();
  return (
    <span className="flex min-w-0 flex-wrap gap-1.5">
      {Object.entries(translations).map(([code, done]) => (
        <span
          key={code}
          title={t(done ? 'config.translated' : 'config.missing')}
          className={cx(
            'rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase',
            done
              ? 'border-emerald-200 bg-emerald-50 text-status-published-text'
              : 'border-amber-200 bg-amber-50 text-amber-700',
          )}
        >
          {code}
          <span className="sr-only">
            {' '}
            {t(done ? 'config.translated' : 'config.missing')}
          </span>
        </span>
      ))}
    </span>
  );
}

/** The white rounded row of a configuration list. */
export function ListCard({
  children,
  className,
  highlighted = false,
}: {
  children: ReactNode;
  className?: string;
  highlighted?: boolean;
}) {
  return (
    <div
      className={cx(
        'rounded-xl border px-6 py-5',
        highlighted
          ? 'border-azure-200 bg-azure-50/40'
          : 'border-line bg-white',
        className,
      )}
    >
      {children}
    </div>
  );
}

export interface TranslationField {
  key: string;
  label: string;
  multiline?: boolean;
}

/**
 * The Language support tab of the add and edit dialogs: for each language but the English one, the same fields,
 * with a Translated or Missing badge. Empty fields fall back to English on the website.
 */
export function TranslationBlocks({
  intro,
  languages,
  fields,
  values,
  onChange,
}: {
  intro: string;
  languages: { code: string; name: string }[];
  /** `label` is given the language's name */
  fields: {
    key: string;
    label: (language: string) => string;
    multiline?: boolean;
  }[];
  values: Record<string, Record<string, string>>;
  onChange: (code: string, key: string, value: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm leading-6 text-text">{intro}</p>
      {languages.map((language) => {
        // The first field is the text itself; the others (an explanation) may stay empty
        const done = !!values[language.code]?.[fields[0].key]?.trim();
        const name = language.name;
        return (
          <section key={language.code} className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-text">{name}</h3>
              <span
                className={cx(
                  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium',
                  done
                    ? 'border-emerald-200 bg-emerald-50 text-status-published-text'
                    : 'border-amber-200 bg-amber-50 text-amber-700',
                )}
              >
                <span
                  className={cx(
                    'size-1.5 rounded-full',
                    done ? 'bg-success' : 'bg-warning',
                  )}
                />
                {t(done ? 'config.translated' : 'config.missing')}
              </span>
            </div>
            {fields.map((field) => (
              <FormField key={field.key} label={field.label(name)}>
                {(control) =>
                  field.multiline ? (
                    <Textarea
                      {...control}
                      rows={3}
                      value={values[language.code]?.[field.key] ?? ''}
                      onChange={(event) =>
                        onChange(language.code, field.key, event.target.value)
                      }
                    />
                  ) : (
                    <TextField
                      {...control}
                      value={values[language.code]?.[field.key] ?? ''}
                      onChange={(event) =>
                        onChange(language.code, field.key, event.target.value)
                      }
                    />
                  )
                }
              </FormField>
            ))}
          </section>
        );
      })}
    </div>
  );
}

/** The Details / Language support tabs inside an add or edit dialog. */
export function DialogTabs({
  tab,
  onTab,
  details,
  language,
}: {
  tab: string;
  onTab: (tab: string) => void;
  details: ReactNode;
  language: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <Tabs
      label={t('config.dialogTabs')}
      value={tab}
      onValueChange={onTab}
      tabs={[
        { value: 'details', label: t('config.details'), content: details },
        {
          value: 'language',
          label: t('config.languageSupport'),
          content: language,
        },
      ]}
    />
  );
}

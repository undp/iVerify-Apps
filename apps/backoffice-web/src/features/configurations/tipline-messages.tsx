import {
  ChevronDown,
  ChevronRight,
  CircleHelp,
  ImagePlus,
  RotateCcw,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useBlocker } from 'react-router';
import { describeError } from '../../api/errors';
import { useAuth } from '../../auth/auth-context';
import { Button } from '../../components/button';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { cx } from '../../components/cx';
import { QueryError } from '../../components/query-error';
import { Skeleton } from '../../components/spinner';
import { Textarea } from '../../components/text-field';
import { useToast } from '../../components/toast-context';
import { Tooltip } from '../../components/tooltip';
import { useLanguages, type LanguageItem } from './configurations-api';
import {
  useTiplineActions,
  useTiplineMessages,
  type TiplineMessage,
} from './tipline-api';

/** The button label of a list message is much shorter than the other texts. */
const limitOf = (key: string) =>
  key === 'menu_button' ? 20 : key === 'menu_prompt' ? 1024 : 1000;

/** The order a person meets them in: the three on the screen of the design first, then the rest. */
const ORDER = [
  'welcome',
  'claim_prompt',
  'inactive',
  'menu_prompt',
  'menu_button',
  'acknowledgement',
];

/** What was typed and not saved yet: per message, per language. */
type Edits = Record<string, Record<string, string>>;

/** The text a language wrote for a message, or nothing when it uses its base language's. */
const ownText = (message: TiplineMessage, code: string): string => {
  const found = message.translations.find((own) => own.languageCode === code);
  return found && !found.inherited ? found.text : '';
};

/** The delivered text for a language: its own, else its base language's, and so on, else English. */
const defaultText = (
  message: TiplineMessage,
  code: string,
  languages: LanguageItem[],
): string => {
  const seen = new Set<string>();
  let current: string | null | undefined = code;
  while (current && !seen.has(current)) {
    seen.add(current);
    const found = message.defaults.find((one) => one.languageCode === current);
    if (found) return found.text;
    current = languages.find((one) => one.code === current)?.baseLanguageCode;
  }
  return message.defaults.find((one) => one.languageCode === 'en')?.text ?? '';
};

function Section({
  message,
  code,
  languages,
  value,
  editable,
  error,
  open,
  onToggle,
  onChange,
}: {
  message: TiplineMessage;
  code: string;
  languages: LanguageItem[];
  value: string;
  editable: boolean;
  error: boolean;
  open: boolean;
  onToggle: () => void;
  onChange: (text: string) => void;
}) {
  const { t } = useTranslation();
  const [defaultOpen, setDefaultOpen] = useState(true);
  const title = t(`tipline.messages.keys.${message.key}.title`);
  const delivered = defaultText(message, code, languages);
  const customized = value.trim() !== '' && value.trim() !== delivered;
  const limit = limitOf(message.key);
  const inherited = message.translations.find(
    (own) => own.languageCode === code,
  );
  const base = languages.find((one) => one.code === code)?.baseLanguageCode;
  const id = `bot-${message.key}`;

  return (
    <section className="rounded-xl border border-line bg-white">
      <div className="flex items-center gap-3 px-5 py-4">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={onToggle}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
        >
          {open ? (
            <ChevronDown aria-hidden="true" className="size-4 text-slate-500" />
          ) : (
            <ChevronRight
              aria-hidden="true"
              className="size-4 text-slate-500"
            />
          )}
          <span className="text-base font-semibold text-text">{title}</span>
        </button>
        <span
          className={cx(
            'text-xs',
            customized
              ? 'rounded bg-emerald-50 px-2 py-1 font-medium text-emerald-700'
              : 'text-text-subtle',
          )}
        >
          {customized
            ? t('tipline.messages.customized')
            : t('tipline.messages.default')}
        </span>
        <Tooltip
          align="end"
          content={t(`tipline.messages.keys.${message.key}.hint`)}
        >
          <button
            type="button"
            aria-label={t('tipline.messages.about', { name: title })}
            className="rounded-full text-slate-400 hover:text-text"
          >
            <CircleHelp aria-hidden="true" className="size-4" />
          </button>
        </Tooltip>
      </div>
      {open && (
        <div
          id={id}
          className="flex flex-col gap-4 border-t border-line px-5 py-5"
        >
          <div className="flex flex-col gap-2">
            <label
              htmlFor={`${id}-text`}
              className="text-xs font-semibold tracking-wider text-text-muted uppercase"
            >
              {t('tipline.messages.custom')}
            </label>
            <Textarea
              id={`${id}-text`}
              aria-label={t('tipline.messages.textOf', { name: title })}
              aria-invalid={error || undefined}
              rows={3}
              maxLength={limit}
              readOnly={!editable}
              value={value}
              placeholder={
                code !== 'en' && inherited?.inherited ? inherited.text : ''
              }
              onChange={(event) => onChange(event.target.value)}
            />
            <div className="flex items-start justify-between gap-4 text-xs">
              <span
                className={error ? 'text-danger' : 'text-text-muted'}
                role={error ? 'alert' : undefined}
              >
                {error
                  ? t('tipline.messages.textRequired')
                  : code !== 'en' && base
                    ? t('tipline.messages.emptyUses', {
                        language:
                          languages.find((one) => one.code === base)?.name ??
                          base,
                      })
                    : ''}
              </span>
              <span className="shrink-0 text-text-subtle">
                {t('common.characters', { count: value.length, max: limit })}
              </span>
            </div>
          </div>

          {message.key === 'welcome' && (
            <div
              aria-disabled="true"
              className="flex flex-col items-center gap-1.5 rounded-lg border-2 border-dashed border-line-strong bg-surface px-4 py-6 text-center opacity-70"
            >
              <ImagePlus
                aria-hidden="true"
                className="mb-1 size-5 text-slate-500"
              />
              <p className="text-sm text-text">
                {t('tipline.messages.imageTitle')}
              </p>
              <p className="text-xs text-text-muted">
                {t('tipline.messages.imageSoon')}
              </p>
              <p className="text-xs text-text-muted">
                {t('tipline.messages.imageRules')}
              </p>
            </div>
          )}

          <div className="flex flex-col gap-2">
            <button
              type="button"
              aria-expanded={defaultOpen}
              onClick={() => setDefaultOpen((was) => !was)}
              className="flex items-center gap-1.5 self-start text-xs font-medium text-text-muted"
            >
              {defaultOpen ? (
                <ChevronDown aria-hidden="true" className="size-3.5" />
              ) : (
                <ChevronRight aria-hidden="true" className="size-3.5" />
              )}
              {t('tipline.messages.defaultToggle')}
            </button>
            {defaultOpen && (
              <div className="flex flex-col gap-3 rounded-lg border border-indigo-200 bg-indigo-50/60 p-4">
                <p className="text-sm text-primary">
                  <b className="block text-xs font-semibold">
                    {t('tipline.messages.defaultLabel')}
                  </b>
                  {delivered}
                </p>
                {editable && value !== delivered && (
                  <Button
                    variant="link"
                    className="gap-1.5 self-start text-xs"
                    onClick={() =>
                      onChange(
                        message.defaults.some(
                          (one) => one.languageCode === code,
                        )
                          ? delivered
                          : '',
                      )
                    }
                  >
                    <RotateCcw aria-hidden="true" className="size-3.5" />
                    {t('tipline.messages.restore')}
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

/**
 * Tipline / Bot Content & Translations: the messages the bot sends, one collapsible section each, with the text of the
 * language chosen at the top. What is typed is kept on the page until Save changes; Discard drops it.
 */
export function TiplineMessages({
  onDirtyChange,
}: {
  /** Tells the page around whether something is typed and not saved, so it can ask before moving to another part */
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const { can } = useAuth();
  const editable = can('config.manage');
  const messages = useTiplineMessages();
  const configured = useLanguages();
  const languages = configured.data ?? [];
  const { updateMessage } = useTiplineActions();
  const [code, setCode] = useState('en');
  const [edits, setEdits] = useState<Edits>({});
  const [opened, setOpened] = useState<Record<string, boolean>>({
    welcome: true,
    claim_prompt: true,
  });
  const [errors, setErrors] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const dirty = Object.keys(edits).length > 0;

  useEffect(() => {
    onDirtyChange?.(dirty);
    return () => onDirtyChange?.(false);
  }, [dirty, onDirtyChange]);

  // Leaving with something not saved asks first, whether for another tab or another page, or closing the window
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty &&
      currentLocation.pathname + currentLocation.search !==
        nextLocation.pathname + nextLocation.search,
  );
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const valueOf = (message: TiplineMessage, language: string) =>
    edits[message.id]?.[language] ?? ownText(message, language);

  const change = (message: TiplineMessage, text: string) => {
    setEdits((all) => {
      const next = { ...all };
      const forMessage = { ...next[message.id] };
      if (text === ownText(message, code)) delete forMessage[code];
      else forMessage[code] = text;
      if (Object.keys(forMessage).length) next[message.id] = forMessage;
      else delete next[message.id];
      return next;
    });
    setErrors((all) => ({ ...all, [message.id]: false }));
  };

  const save = async () => {
    const list = messages.data ?? [];
    // English is the language every message must be written in
    const missing = list.filter(
      (message) => edits[message.id] && valueOf(message, 'en').trim() === '',
    );
    if (missing.length) {
      setCode('en');
      setErrors(Object.fromEntries(missing.map((one) => [one.id, true])));
      setOpened((all) => ({
        ...all,
        ...Object.fromEntries(missing.map((one) => [one.key, true])),
      }));
      return;
    }
    setSaving(true);
    try {
      for (const message of list) {
        const changes = edits[message.id];
        if (!changes) continue;
        await updateMessage.mutateAsync({
          id: message.id,
          translations: Object.entries(changes).map(([languageCode, text]) => ({
            languageCode,
            text: text.trim() || null,
          })),
        });
        setEdits((all) => {
          const next = { ...all };
          delete next[message.id];
          return next;
        });
      }
      toast.success(t('tipline.messages.saved'));
    } catch (failure) {
      toast.error(describeError(failure, t));
    } finally {
      setSaving(false);
    }
  };

  const shown = ORDER.flatMap((key) =>
    (messages.data ?? []).filter((message) => message.key === key),
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h3 className="text-xl font-semibold text-ink-soft">
            {t('tipline.messages.title')}
          </h3>
          <p className="text-sm leading-6 text-text-muted">
            {t('tipline.messages.hint')}
          </p>
        </div>
        {languages.length > 1 && (
          <div
            role="group"
            aria-label={t('tipline.messages.language')}
            className="flex flex-wrap gap-1.5"
          >
            {languages.map((language) => (
              <button
                key={language.code}
                type="button"
                aria-pressed={language.code === code}
                onClick={() => setCode(language.code)}
                className={cx(
                  'rounded-md border px-3 py-1.5 text-sm font-medium transition-colors',
                  language.code === code
                    ? 'border-primary bg-primary text-white'
                    : 'border-line-strong bg-white text-ink-soft hover:bg-surface',
                )}
              >
                {language.name}
              </button>
            ))}
          </div>
        )}
      </div>
      {messages.isError && !messages.data ? (
        <QueryError
          error={messages.error}
          onRetry={() => void messages.refetch()}
        />
      ) : messages.isPending ? (
        <Skeleton className="h-14 w-full" />
      ) : (
        <div className="flex flex-col gap-4">
          {shown.map((message) => (
            <Section
              key={message.id}
              message={message}
              code={code}
              languages={languages}
              value={valueOf(message, code)}
              editable={editable}
              error={!!errors[message.id] && code === 'en'}
              open={!!opened[message.key]}
              onToggle={() =>
                setOpened((all) => ({
                  ...all,
                  [message.key]: !all[message.key],
                }))
              }
              onChange={(text) => change(message, text)}
            />
          ))}
        </div>
      )}
      {editable && (
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-5">
          <p
            role="status"
            className="flex items-center gap-2 text-xs text-text-muted"
          >
            <span
              aria-hidden="true"
              className={cx(
                'size-2 rounded-full',
                dirty ? 'bg-amber-500' : 'bg-emerald-500',
              )}
            />
            {dirty
              ? t('tipline.messages.unsavedNote')
              : t('tipline.messages.savedNote')}
          </p>
          <div className="flex gap-3">
            <Button
              variant="secondary"
              disabled={!dirty || saving}
              onClick={() => {
                setEdits({});
                setErrors({});
              }}
            >
              {t('tipline.messages.discard')}
            </Button>
            <Button
              loading={saving}
              disabled={!dirty}
              onClick={() => void save()}
            >
              {t('config.saveChanges')}
            </Button>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={blocker.state === 'blocked'}
        title={t('tipline.messages.unsaved.title')}
        confirmLabel={t('tipline.messages.unsaved.leave')}
        onClose={() => blocker.reset?.()}
        onConfirm={() => blocker.proceed?.()}
      >
        {t('tipline.messages.unsaved.body')}
      </ConfirmDialog>
    </div>
  );
}

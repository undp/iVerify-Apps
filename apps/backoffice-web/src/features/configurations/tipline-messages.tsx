import { CreditCard, Pencil } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { describeError } from '../../api/errors';
import { Button } from '../../components/button';
import { Dialog } from '../../components/dialog';
import { FormField } from '../../components/form-field';
import { QueryError } from '../../components/query-error';
import { Skeleton } from '../../components/spinner';
import { Textarea } from '../../components/text-field';
import { useToast } from '../../components/toast-context';
import {
  DialogTabs,
  LanguageChips,
  ListCard,
  TranslationBlocks,
} from './config-parts';
import {
  useTiplineActions,
  useTiplineMessages,
  type TiplineMessage,
} from './tipline-api';
import { useTranslationLanguages } from './translation-languages';

/** The button label of a list message is much shorter than the other texts. */
const limitOf = (key: string) =>
  key === 'menu_button' ? 20 : key === 'menu_prompt' ? 1024 : 1000;

function MessageDialog({
  open,
  message,
  onClose,
}: {
  open: boolean;
  message: TiplineMessage | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const languages = useTranslationLanguages();
  const { updateMessage } = useTiplineActions();
  const [tab, setTab] = useState('details');
  const [text, setText] = useState('');
  const [translations, setTranslations] = useState<
    Record<string, Record<string, string>>
  >({});
  const [error, setError] = useState(false);
  const [seen, setSeen] = useState<string | null>(null);
  const saving = updateMessage.isPending;

  const key = open ? (message?.id ?? null) : null;
  if (key !== seen) {
    setSeen(key);
    if (key && message) {
      setText(
        message.translations.find((own) => own.languageCode === 'en')?.text ??
          '',
      );
      setTranslations(
        Object.fromEntries(
          message.translations
            .filter((own) => own.languageCode !== 'en')
            .map((own) => [
              own.languageCode,
              { text: own.inherited ? '' : own.text },
            ]),
        ),
      );
      setTab('details');
      setError(false);
    }
  }
  const limit = limitOf(message?.key ?? '');

  const save = async () => {
    if (!message) return;
    if (!text.trim()) {
      setError(true);
      setTab('details');
      return;
    }
    try {
      await updateMessage.mutateAsync({
        id: message.id,
        translations: [
          { languageCode: 'en', text: text.trim() },
          ...languages.map((language) => ({
            languageCode: language.code,
            text: translations[language.code]?.text?.trim() || null,
          })),
        ],
      });
      toast.success(t('tipline.messages.saved'));
      onClose();
    } catch (failure) {
      toast.error(describeError(failure, t));
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !next && !saving && onClose()}
      locked={saving}
      size="lg"
      title={message ? t(`tipline.messages.keys.${message.key}.title`) : ''}
      icon={<CreditCard />}
      footer={
        <>
          <Button variant="secondary" disabled={saving} onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button loading={saving} onClick={() => void save()}>
            {t('config.saveChanges')}
          </Button>
        </>
      }
    >
      <DialogTabs
        tab={tab}
        onTab={setTab}
        details={
          <FormField
            label={t('tipline.messages.text')}
            required
            hint={message ? t(`tipline.messages.keys.${message.key}.hint`) : ''}
            counter={{ count: text.length, max: limit }}
            error={error ? t('tipline.messages.textRequired') : undefined}
          >
            {(control) => (
              <Textarea
                {...control}
                rows={4}
                maxLength={limit}
                value={text}
                onChange={(event) => {
                  setText(event.target.value);
                  setError(false);
                }}
              />
            )}
          </FormField>
        }
        language={
          <TranslationBlocks
            intro={t('tipline.messages.translateIntro')}
            languages={languages}
            fields={[
              {
                key: 'text',
                label: (language) =>
                  t('tipline.messages.languageText', { language }),
                multiline: true,
              },
            ]}
            values={translations}
            onChange={(code, field, value) =>
              setTranslations((all) => ({
                ...all,
                [code]: { ...all[code], [field]: value },
              }))
            }
          />
        }
      />
    </Dialog>
  );
}

/** Tipline / Bot Content & Translations: the messages the bot sends, each with its text in every language. */
export function TiplineMessages() {
  const { t } = useTranslation();
  const messages = useTiplineMessages();
  const languages = useTranslationLanguages();
  const [editing, setEditing] = useState<TiplineMessage | null>(null);

  return (
    <section className="flex flex-col gap-6 rounded-xl border border-line bg-white p-6">
      <div className="flex flex-col gap-2">
        <h3 className="text-xl font-semibold text-ink-soft">
          {t('tipline.messages.title')}
        </h3>
        <p className="text-sm leading-6 text-text-muted">
          {t('tipline.messages.hint')}
        </p>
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
          {ORDER.flatMap((key) =>
            (messages.data ?? []).filter((message) => message.key === key),
          ).map((message) => (
            <ListCard key={message.id} className="flex items-start gap-4 !py-4">
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <b className="text-[15px] font-semibold text-text">
                  {t(`tipline.messages.keys.${message.key}.title`)}
                </b>
                <p className="text-[13px] whitespace-pre-line text-text-muted">
                  {message.text}
                </p>
                <LanguageChips
                  translations={Object.fromEntries(
                    languages.map((language) => [
                      language.code,
                      !message.translations.find(
                        (own) => own.languageCode === language.code,
                      )?.inherited,
                    ]),
                  )}
                />
              </div>
              <Button
                variant="secondary"
                size="sm"
                className="gap-2"
                aria-label={t('tipline.messages.edit', {
                  name: t(`tipline.messages.keys.${message.key}.title`),
                })}
                onClick={() => setEditing(message)}
              >
                <Pencil aria-hidden="true" className="size-3.5" />
                {t('config.edit')}
              </Button>
            </ListCard>
          ))}
        </div>
      )}
      <MessageDialog
        open={!!editing}
        message={editing}
        onClose={() => setEditing(null)}
      />
    </section>
  );
}

/** The order a person meets them in */
const ORDER = [
  'welcome',
  'menu_prompt',
  'menu_button',
  'claim_prompt',
  'acknowledgement',
  'inactive',
];

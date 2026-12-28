import { CreditCard, Pencil, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { describeError } from '../../api/errors';
import { Badge } from '../../components/badge';
import { Button } from '../../components/button';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { Dialog } from '../../components/dialog';
import { RowMenu } from '../../components/dropdown-menu';
import { FormField } from '../../components/form-field';
import { QueryError } from '../../components/query-error';
import { RadioCards } from '../../components/radio-cards';
import { SortableList } from '../../components/sortable-list';
import { Skeleton } from '../../components/spinner';
import { Textarea, TextField } from '../../components/text-field';
import { useToast } from '../../components/toast-context';
import {
  DialogTabs,
  LanguageChips,
  ListCard,
  TranslationBlocks,
} from './config-parts';
import {
  useTiplineActions,
  useTiplineMenu,
  type MenuKind,
  type TiplineMenuItem,
} from './tipline-api';
import { useTranslationLanguages } from './translation-languages';

/** What WhatsApp allows in a list message */
const LIMITS = { options: 10, label: 24, reply: 1000 };

type Draft = {
  kind: MenuKind;
  label: string;
  reply: string;
  /** What is written in each language but English; empty goes back to English's text */
  translations: Record<string, Record<string, string>>;
};

const draftOf = (item: TiplineMenuItem | null): Draft => {
  const english = item?.translations.find((own) => own.languageCode === 'en');
  return {
    kind: item?.kind ?? 'SUBMIT_CLAIM',
    label: english?.label ?? '',
    reply: english?.reply ?? '',
    translations: Object.fromEntries(
      (item?.translations ?? [])
        .filter((own) => own.languageCode !== 'en')
        .map((own) => [
          own.languageCode,
          {
            label: own.labelInherited ? '' : own.label,
            reply: own.replyInherited ? '' : own.reply,
          },
        ]),
    ),
  };
};

function MenuItemDialog({
  open,
  item,
  onClose,
}: {
  open: boolean;
  item: TiplineMenuItem | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const languages = useTranslationLanguages();
  const { createMenuItem, updateMenuItem } = useTiplineActions();
  const [tab, setTab] = useState('details');
  const [draft, setDraft] = useState<Draft>(draftOf(null));
  const [errors, setErrors] = useState<{ label?: boolean; reply?: boolean }>(
    {},
  );
  const [seen, setSeen] = useState<string | null>(null);
  const saving = createMenuItem.isPending || updateMenuItem.isPending;

  const key = open ? (item?.id ?? 'new') : null;
  if (key !== seen) {
    setSeen(key);
    if (key) {
      setDraft(draftOf(item));
      setTab('details');
      setErrors({});
    }
  }
  const replies = draft.kind === 'REPLY';

  const save = async () => {
    const next = {
      label: !draft.label.trim(),
      reply: replies && !draft.reply.trim(),
    };
    setErrors(next);
    if (next.label || next.reply) {
      setTab('details');
      return;
    }
    const translations = [
      {
        languageCode: 'en',
        label: draft.label.trim(),
        reply: replies ? draft.reply.trim() : undefined,
      },
      ...languages.map((language) => ({
        languageCode: language.code,
        label: draft.translations[language.code]?.label?.trim() || null,
        reply: replies
          ? draft.translations[language.code]?.reply?.trim() || null
          : undefined,
      })),
    ];
    try {
      if (item) {
        await updateMenuItem.mutateAsync({ id: item.id, translations });
      } else {
        await createMenuItem.mutateAsync({ kind: draft.kind, translations });
      }
      toast.success(t('tipline.menu.saved', { name: draft.label.trim() }));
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
      title={t(item ? 'tipline.menu.editTitle' : 'tipline.menu.addTitle')}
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
          <div className="flex flex-col gap-5">
            {!item && (
              <RadioCards
                label={t('tipline.menu.kind')}
                columns={2}
                variant="plain"
                value={draft.kind}
                onValueChange={(kind) =>
                  setDraft((d) => ({ ...d, kind: kind as MenuKind }))
                }
                options={[
                  {
                    value: 'SUBMIT_CLAIM',
                    label: t('tipline.menu.kinds.SUBMIT_CLAIM'),
                    description: t('tipline.menu.kindHints.SUBMIT_CLAIM'),
                  },
                  {
                    value: 'REPLY',
                    label: t('tipline.menu.kinds.REPLY'),
                    description: t('tipline.menu.kindHints.REPLY'),
                  },
                ]}
              />
            )}
            <FormField
              label={t('tipline.menu.label')}
              hint={t('tipline.menu.labelHint')}
              required
              counter={{ count: draft.label.length, max: LIMITS.label }}
              error={errors.label ? t('tipline.menu.labelRequired') : undefined}
            >
              {(control) => (
                <TextField
                  {...control}
                  maxLength={LIMITS.label}
                  value={draft.label}
                  onChange={(event) => {
                    setDraft((d) => ({ ...d, label: event.target.value }));
                    setErrors((e) => ({ ...e, label: false }));
                  }}
                />
              )}
            </FormField>
            {replies && (
              <FormField
                label={t('tipline.menu.reply')}
                hint={t('tipline.menu.replyHint')}
                required
                error={
                  errors.reply ? t('tipline.menu.replyRequired') : undefined
                }
              >
                {(control) => (
                  <Textarea
                    {...control}
                    rows={4}
                    maxLength={LIMITS.reply}
                    value={draft.reply}
                    onChange={(event) => {
                      setDraft((d) => ({ ...d, reply: event.target.value }));
                      setErrors((e) => ({ ...e, reply: false }));
                    }}
                  />
                )}
              </FormField>
            )}
          </div>
        }
        language={
          <TranslationBlocks
            intro={t('tipline.menu.translateIntro')}
            languages={languages}
            fields={[
              {
                key: 'label',
                label: (language) =>
                  t('tipline.menu.languageLabel', { language }),
              },
              ...(replies
                ? [
                    {
                      key: 'reply',
                      label: (language: string) =>
                        t('tipline.menu.languageReply', { language }),
                      multiline: true,
                    },
                  ]
                : []),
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

/** Tipline / Main Menu: what the bot offers a person who writes to it, in order. */
export function TiplineMenu() {
  const { t } = useTranslation();
  const toast = useToast();
  const menu = useTiplineMenu();
  const languages = useTranslationLanguages();
  const { removeMenuItem, reorderMenu } = useTiplineActions();
  const [dialog, setDialog] = useState<{ item: TiplineMenuItem | null } | null>(
    null,
  );
  const [removing, setRemoving] = useState<TiplineMenuItem | null>(null);
  // The order just chosen, shown until the API has answered
  const [order, setOrder] = useState<string[] | null>(null);
  const items = order
    ? order.flatMap((id) => (menu.data ?? []).filter((item) => item.id === id))
    : (menu.data ?? []);
  const full = (menu.data?.length ?? 0) >= LIMITS.options;

  return (
    <section className="flex flex-col gap-6 rounded-xl border border-line bg-white p-6">
      <div className="flex items-start justify-between gap-6">
        <div className="flex flex-col gap-2">
          <h3 className="text-xl font-semibold text-ink-soft">
            {t('tipline.menu.title')}
          </h3>
          <p className="text-sm leading-6 text-text-muted">
            {t('tipline.menu.hint', { max: LIMITS.options })}
          </p>
          <p
            aria-live="polite"
            className="text-[13px] font-medium text-text-muted"
          >
            {t('tipline.menu.count', {
              used: menu.data?.length ?? 0,
              max: LIMITS.options,
            })}
          </p>
        </div>
        <Button
          className="shrink-0 gap-2"
          disabled={full || !menu.data}
          title={
            full ? t('tipline.menu.full', { max: LIMITS.options }) : undefined
          }
          onClick={() => setDialog({ item: null })}
        >
          <Plus aria-hidden="true" className="size-4" />
          {t('tipline.menu.add')}
        </Button>
      </div>
      {menu.isError && !menu.data ? (
        <QueryError error={menu.error} onRetry={() => void menu.refetch()} />
      ) : menu.isPending ? (
        <Skeleton className="h-14 w-full" />
      ) : items.length === 0 ? (
        <p className="text-sm text-text-muted">{t('tipline.menu.empty')}</p>
      ) : (
        <SortableList
          label={t('tipline.menu.title')}
          items={items}
          onReorder={(ids) => {
            setOrder(ids);
            reorderMenu.mutate(ids, { onSettled: () => setOrder(null) });
          }}
        >
          {(item, handle) => (
            <ListCard className="flex items-center gap-4 !py-4">
              {handle}
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <div className="flex items-center gap-2">
                  <b className="text-[15px] font-semibold text-text">
                    {item.label}
                  </b>
                  <Badge tone="pending">
                    {t(`tipline.menu.kinds.${item.kind}`)}
                  </Badge>
                </div>
                {item.kind === 'REPLY' && (
                  <p className="line-clamp-2 text-[13px] text-text-muted">
                    {item.reply}
                  </p>
                )}
                <LanguageChips
                  translations={Object.fromEntries(
                    languages.map((language) => [
                      language.code,
                      !item.translations.find(
                        (own) => own.languageCode === language.code,
                      )?.labelInherited,
                    ]),
                  )}
                />
              </div>
              <RowMenu
                name={item.label}
                items={[
                  {
                    label: t('config.edit'),
                    icon: <Pencil />,
                    onSelect: () => setDialog({ item }),
                  },
                  {
                    label: t('config.remove'),
                    icon: <X />,
                    danger: true,
                    onSelect: () => setRemoving(item),
                  },
                ]}
              />
            </ListCard>
          )}
        </SortableList>
      )}
      <MenuItemDialog
        open={!!dialog}
        item={dialog?.item ?? null}
        onClose={() => setDialog(null)}
      />
      <ConfirmDialog
        open={!!removing}
        title={t('tipline.menu.removeTitle')}
        confirmLabel={t('config.remove')}
        busy={removeMenuItem.isPending}
        onClose={() => setRemoving(null)}
        onConfirm={() => {
          if (!removing) return;
          removeMenuItem.mutate(removing.id, {
            onSuccess: () =>
              toast.success(
                t('tipline.menu.removed', { name: removing.label }),
              ),
            onSettled: () => setRemoving(null),
          });
        }}
      >
        {t('tipline.menu.removeBody')}
      </ConfirmDialog>
    </section>
  );
}

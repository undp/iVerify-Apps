import { FileText, Info } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useCriteria } from '../../api/lookups';
import { Button } from '../../components/button';
import { SummaryBox } from '../../components/card';
import { Checkbox } from '../../components/checkbox';
import { Dialog } from '../../components/dialog';
import { FormField } from '../../components/form-field';
import { Spinner } from '../../components/spinner';
import { TextField } from '../../components/text-field';
import { Tooltip } from '../../components/tooltip';
import {
  useIntakeActions,
  useSimilarIntakes,
  type IntakeItem,
} from './intake-api';
import { Block, IntakeChips, MediaAndSender } from './intake-parts';
import { useChannelLabel } from './use-channel-label';

/**
 * Admit Intake: the title the story will have, the request as it came in, who sent it, the similar submissions
 * that can be admitted with it, and the intake checklist. The button waits until every required item is ticked (an optional
 * one that is ticked flags the story), and says so when the pointer is over it. Reject is beside it, for an intake that should not become a story.
 */
export function AdmitDialog({
  intake,
  onClose,
  onReject,
}: {
  intake: IntakeItem | null;
  onClose: () => void;
  /** Rejects this intake instead: the page closes this dialog and opens the reject one */
  onReject?: (intake: IntakeItem) => void;
}) {
  const { t } = useTranslation();
  const channelLabel = useChannelLabel();
  const { admit } = useIntakeActions();
  const criteria = useCriteria('INTAKE');
  const similar = useSimilarIntakes(intake?.id);
  const [title, setTitle] = useState('');
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [attach, setAttach] = useState<Record<string, boolean>>({});
  const [showSimilar, setShowSimilar] = useState(false);
  const [seen, setSeen] = useState<string | null>(null);

  // Every time the dialog is opened it starts from the intake's own suggested title and an empty checklist: what was
  // changed before it was closed is not kept
  if (!intake && seen !== null) setSeen(null);
  if (intake && seen !== intake.id) {
    setSeen(intake.id);
    setTitle(intake.suggestedTitle);
    setChecked({});
    setAttach({});
    setShowSimilar(false);
  }

  const items = criteria.data ?? [];
  // Only the required items hold the button back: an optional one is for flagging the story
  const done =
    items.length > 0 &&
    items
      .filter((criterion) => criterion.required)
      .every((criterion) => checked[criterion.id]);
  const suggestions = similar.data ?? [];
  const others = suggestions.map((suggestion) => suggestion.intake);
  // Why the button is not available yet, said when the pointer is over it
  const waiting = !done
    ? t('intake.admit.needChecklist')
    : !title.trim()
      ? t('intake.admit.needTitle')
      : undefined;

  return (
    <Dialog
      open={!!intake}
      onOpenChange={(open) => !open && !admit.isPending && onClose()}
      locked={admit.isPending}
      size="xl"
      title={t('intake.admit.title')}
      icon={<FileText />}
      meta={intake && <IntakeChips intake={intake} />}
      footer={
        <>
          <Button
            variant="secondary"
            onClick={onClose}
            disabled={admit.isPending}
          >
            {t('common.cancel')}
          </Button>
          {onReject && intake && (
            <Button
              variant="dangerOutline"
              onClick={() => onReject(intake)}
              disabled={admit.isPending}
            >
              {t('intake.menu.reject')}
            </Button>
          )}
          <Tooltip content={waiting} align="end">
            <Button
              disabled={!!waiting}
              loading={admit.isPending}
              onClick={() =>
                intake &&
                admit.mutate(
                  {
                    intakeId: intake.id,
                    title: title.trim(),
                    checklist: items.map((criterion) => ({
                      criterionId: criterion.id,
                      checked: !!checked[criterion.id],
                    })),
                    additionalIntakeIds: others
                      .filter((other) => attach[other.id])
                      .map((other) => other.id),
                  },
                  { onSuccess: onClose },
                )
              }
            >
              {t('intake.admit.submit')}
            </Button>
          </Tooltip>
        </>
      }
    >
      {intake && (
        <div className="flex flex-col gap-6">
          <FormField
            label={
              <span className="text-xs tracking-wider text-text-muted uppercase">
                {t('intake.admit.storyTitle')}
              </span>
            }
          >
            {(control) => (
              <TextField
                {...control}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
              />
            )}
          </FormField>

          <Block title={t('intake.dialog.description')}>
            <SummaryBox className="text-[15px] leading-6 text-text">
              {intake.description}
            </SummaryBox>
          </Block>

          <Block title={t('intake.dialog.media')}>
            <MediaAndSender intake={intake}>
              {others.length > 0 && (
                <SummaryBox
                  tone="notice"
                  className="flex flex-col gap-3 text-[13px] text-amber-900"
                >
                  <div className="flex items-start justify-between gap-4">
                    <span className="flex min-w-0 items-start gap-2">
                      <Info
                        aria-hidden="true"
                        className="mt-0.5 size-4 shrink-0 text-amber-600"
                      />
                      {t('intake.admit.similar', { count: others.length })}
                    </span>
                    <button
                      type="button"
                      className="shrink-0 underline"
                      aria-expanded={showSimilar}
                      onClick={() => setShowSimilar((value) => !value)}
                    >
                      {t(
                        showSimilar
                          ? 'intake.admit.hide'
                          : 'intake.admit.viewAll',
                      )}
                    </button>
                  </div>
                  {showSimilar && (
                    <>
                      <p>{t('intake.admit.similarHelp')}</p>
                      <ul className="flex flex-col gap-2">
                        {suggestions.map(({ intake: other, reasons }) => {
                          // Only an intake that is still new can join a story: the API refuses the others
                          const open = other.state === 'NEW';
                          return (
                            <li key={other.id}>
                              <Checkbox
                                className={open ? undefined : 'opacity-60'}
                                checked={open && !!attach[other.id]}
                                disabled={!open}
                                onCheckedChange={(next) =>
                                  setAttach((all) => ({
                                    ...all,
                                    [other.id]: next,
                                  }))
                                }
                                label={
                                  <span
                                    title={
                                      open
                                        ? undefined
                                        : t('intake.admit.similarClosed')
                                    }
                                  >
                                    <b>{other.intakeId}</b> ·{' '}
                                    <b className="font-semibold">
                                      {t(
                                        `intake.admit.state${other.state === 'NEW' ? 'New' : other.state === 'ADMITTED' ? 'Admitted' : 'Rejected'}`,
                                      )}
                                    </b>{' '}
                                    · {channelLabel(other.channel)} ·{' '}
                                    {reasons.map((reason) => (
                                      <span
                                        key={reason}
                                        className="mr-1.5 inline-block rounded-md border border-amber-300 bg-white px-1.5 py-px text-xs font-medium text-amber-900"
                                      >
                                        {t(
                                          `intake.admit.reason.${reason.toLowerCase()}`,
                                        )}
                                      </span>
                                    ))}
                                    {other.description}
                                  </span>
                                }
                              />
                            </li>
                          );
                        })}
                      </ul>
                    </>
                  )}
                </SummaryBox>
              )}
            </MediaAndSender>
          </Block>

          <Block title={t('intake.admit.checklist')}>
            {criteria.isPending ? (
              <Spinner />
            ) : (
              <div className="flex flex-col gap-4">
                {items.some((criterion) => !criterion.required) && (
                  <p className="text-[13px] text-text-muted">
                    {t('intake.admit.checklistHint')}
                  </p>
                )}
                <div className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2">
                  {items.map((criterion) => (
                    <Checkbox
                      key={criterion.id}
                      label={
                        <span className="flex flex-col gap-1">
                          <span>{criterion.text}</span>
                          {!criterion.required && (
                            <span className="flex flex-wrap items-center gap-2 text-xs text-text-muted">
                              <span className="rounded-md bg-slate-100 px-1.5 py-px font-medium">
                                {t('intake.admit.optional')}
                              </span>
                              {criterion.flag && (
                                <span>
                                  {t('intake.admit.flagNote', {
                                    flag: t(`stories.flags.${criterion.flag}`),
                                  })}
                                </span>
                              )}
                            </span>
                          )}
                        </span>
                      }
                      checked={!!checked[criterion.id]}
                      onCheckedChange={(next) =>
                        setChecked((all) => ({ ...all, [criterion.id]: next }))
                      }
                    />
                  ))}
                </div>
              </div>
            )}
          </Block>
        </div>
      )}
    </Dialog>
  );
}

import { FileText } from 'lucide-react';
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
 * that can be admitted with it, and the intake checklist. The button waits until every item is ticked, and says so when
 * the pointer is over it. Reject is beside it, for an intake that should not become a story.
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

  // A new intake starts from its own suggested title and an empty checklist
  if (intake && seen !== intake.id) {
    setSeen(intake.id);
    setTitle(intake.suggestedTitle);
    setChecked({});
    setAttach({});
    setShowSimilar(false);
  }

  const items = criteria.data ?? [];
  const done =
    items.length > 0 && items.every((criterion) => checked[criterion.id]);
  const others = similar.data ?? [];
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
          <FormField label={t('intake.admit.storyTitle')}>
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
                    <span>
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
                    <ul className="flex flex-col gap-2">
                      {others.map((other) => (
                        <li key={other.id}>
                          <Checkbox
                            checked={!!attach[other.id]}
                            onCheckedChange={(next) =>
                              setAttach((all) => ({ ...all, [other.id]: next }))
                            }
                            label={
                              <span>
                                <b>{other.intakeId}</b> ·{' '}
                                {channelLabel(other.channel)} ·{' '}
                                {other.description}
                              </span>
                            }
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                </SummaryBox>
              )}
            </MediaAndSender>
          </Block>

          <Block title={t('intake.admit.checklist')}>
            {criteria.isPending ? (
              <Spinner />
            ) : (
              <div className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2">
                {items.map((criterion) => (
                  <Checkbox
                    key={criterion.id}
                    label={criterion.text}
                    checked={!!checked[criterion.id]}
                    onCheckedChange={(next) =>
                      setChecked((all) => ({ ...all, [criterion.id]: next }))
                    }
                  />
                ))}
              </div>
            )}
          </Block>
        </div>
      )}
    </Dialog>
  );
}

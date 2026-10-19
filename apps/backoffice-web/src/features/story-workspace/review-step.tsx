import { ChevronLeft } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import {
  useCriteria,
  useDefaultCriteria,
  useVerdicts,
} from '../../api/lookups';
import { useAuth } from '../../auth/auth-context';
import { Button } from '../../components/button';
import {
  Card,
  CardEyebrow,
  CardTitle,
  DetailList,
} from '../../components/card';
import { Checkbox } from '../../components/checkbox';
import { FormField } from '../../components/form-field';
import { ProgressBar } from '../../components/progress-bar';
import { RadioCards } from '../../components/radio-cards';
import { Textarea } from '../../components/text-field';
import { VerdictIcon } from '../../components/verdict-badge';
import { lower, useStoryActions } from './story-api';
import { StepFooter, StepGrid, StepIntro } from './step-parts';
import { useStoryContext } from './story-context';
import { ReportPreview } from './story-previews';
import { usePreviewData } from './use-preview-data';

/** Step 3, Editorial review: read the report as readers will, set the verdict, tick every criterion, approve or send back. */
export function ReviewStep() {
  const { t } = useTranslation();
  const { story, facts } = useStoryContext();
  const { can } = useAuth();
  const navigate = useNavigate();
  const actions = useStoryActions(story.id);
  const verdicts = useVerdicts();
  const criteria = useCriteria('REVIEW');
  const recorded = useDefaultCriteria('REVIEW');
  const data = usePreviewData(story, facts);
  const base = `/stories/${story.storyId}`;
  const inReview =
    lower(story.status) === 'ready_for_review' && !story.archivedAt;

  // Which items are ticked, by item: the story keeps the text of each ticked item, so the items are found by it
  const serverTicks = Object.fromEntries(
    (recorded.data ?? []).map((item) => [
      item.id,
      story.reviewChecklist.some(
        (line) => line.checked && line.text === item.text,
      ),
    ]),
  );
  const [ticks, setTicks] = useState<Record<string, boolean>>(serverTicks);
  // While ticks are being saved, the latest ones, updated at once: two clicks before the screen is drawn again must
  // both count
  const latest = useRef(ticks);
  const inFlight = useRef(0);
  const serverKey = JSON.stringify(serverTicks);
  const [seenKey, setSeenKey] = useState(serverKey);
  // The ticks are saved one after the other, each with the whole set, so a quick run of clicks ends as it looks
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const [saving, setSaving] = useState(0);
  // The ticks the server now has replace the ones shown (after a refetch, or another person ticking)
  // (not while a tick is being saved: the server does not have it yet)
  if (saving === 0 && serverKey !== seenKey) {
    setSeenKey(serverKey);
    setTicks(JSON.parse(serverKey) as Record<string, boolean>);
  }

  const [notes, setNotes] = useState('');
  const [notesError, setNotesError] = useState(false);

  const items = criteria.data ?? [];
  const count = items.filter((item) => ticks[item.id]).length;
  const total = items.length;
  const all = total > 0 && count === total;
  const mayReview = can('story.review') && inReview;

  const tick = (id: string, checked: boolean) => {
    const next = {
      ...(inFlight.current > 0 ? latest.current : ticks),
      [id]: checked,
    };
    latest.current = next;
    inFlight.current += 1;
    setTicks(next);
    setSaving((count) => count + 1);
    queue.current = queue.current
      .then(() =>
        actions.setChecks.mutateAsync(
          items.map((item) => ({
            criterionId: item.id,
            checked: !!next[item.id],
          })),
        ),
      )
      .catch(() => undefined)
      .finally(() => {
        inFlight.current -= 1;
        setSaving((count) => count - 1);
      });
  };

  return (
    <>
      <StepIntro title={t('story.review.title')}>
        {t('story.review.intro')}
      </StepIntro>
      <StepGrid
        main={
          <>
            <ReportPreview data={data} />
            {mayReview && (
              <Card className="flex flex-col gap-3">
                <CardEyebrow>{t('story.review.notesFor')}</CardEyebrow>
                <FormField
                  label={t('story.review.notes')}
                  hint={t('story.review.notesHint')}
                  error={
                    notesError ? t('story.review.notesRequired') : undefined
                  }
                >
                  {(control) => (
                    <Textarea
                      {...control}
                      rows={3}
                      placeholder={t('story.review.notesPlaceholder')}
                      value={notes}
                      onChange={(event) => {
                        setNotes(event.target.value);
                        setNotesError(false);
                      }}
                    />
                  )}
                </FormField>
              </Card>
            )}
          </>
        }
        aside={
          <>
            <Card className="flex flex-col gap-3">
              <CardTitle>{t('story.writing.classification')}</CardTitle>
              <p className="text-sm font-semibold text-slate-700">
                {t('story.review.verdict')}
              </p>
              <RadioCards
                label={t('story.review.verdict')}
                value={story.verdictId ?? ''}
                onValueChange={(verdictId) =>
                  can('story.set_verdict') &&
                  inReview &&
                  actions.setVerdict.mutate(verdictId)
                }
                options={(verdicts.data ?? []).map((item) => ({
                  value: item.id,
                  label: item.name,
                  description: item.description,
                  leading: (
                    <VerdictIcon verdict={item} className="mt-0.5 size-5" />
                  ),
                }))}
              />
            </Card>

            <Card className="flex flex-col gap-4">
              <CardEyebrow>{t('story.review.criteria')}</CardEyebrow>
              <p className="-mt-2 text-[13px] text-text-muted">
                {t('story.review.criteriaHint')}
              </p>
              <div className="flex flex-col gap-2">
                <div className="flex justify-between text-[13px] text-text-muted">
                  <span>{t('story.checked', { count, total })}</span>
                  <span>{total ? Math.round((count / total) * 100) : 0}%</span>
                </div>
                <ProgressBar
                  value={count}
                  max={total}
                  label={t('story.review.criteria')}
                />
              </div>
              <div className="flex flex-col gap-3">
                {items.map((criterion) => (
                  <Checkbox
                    key={criterion.id}
                    label={criterion.text}
                    checked={!!ticks[criterion.id]}
                    disabled={!mayReview}
                    onCheckedChange={(checked) => tick(criterion.id, checked)}
                    className="text-[13px]"
                  />
                ))}
              </div>
            </Card>

            <Card className="flex flex-col gap-4">
              <CardEyebrow>{t('story.review.details')}</CardEyebrow>
              <DetailList
                items={[
                  { label: t('story.review.storyId'), value: story.storyId },
                  ...(story.intakes.length
                    ? [
                        {
                          label: t('story.research.intakeId'),
                          value: story.intakes
                            .map((i) => i.intakeId)
                            .join(', '),
                        },
                      ]
                    : []),
                  {
                    label: t('story.review.factChecker'),
                    value: story.assignee?.name ?? t('stories.unassigned'),
                  },
                ]}
              />
              <div className="flex flex-col gap-2 border-t border-line pt-3 text-[13px]">
                <Link
                  to={`${base}/research`}
                  className="text-primary hover:underline"
                >
                  {t('story.review.viewResearch')}
                </Link>
                <Link
                  to={`${base}/writing`}
                  className="text-primary hover:underline"
                >
                  {t('story.review.openEditor')}
                </Link>
              </div>
            </Card>
          </>
        }
      />
      <StepFooter
        left={
          mayReview && (
            <Button
              variant="secondary"
              className="gap-2"
              loading={actions.moveBack.isPending}
              onClick={() => {
                if (!notes.trim()) {
                  setNotesError(true);
                  return;
                }
                actions.moveBack.mutate(
                  { toStatus: 'IN_PROGRESS', remark: notes.trim() },
                  { onSuccess: () => navigate(`${base}/writing`) },
                );
              }}
            >
              <ChevronLeft aria-hidden="true" className="size-4" />
              {t('story.review.sendBack')}
            </Button>
          )
        }
        right={
          mayReview ? (
            <>
              {!all && (
                <span className="text-sm text-text-muted">
                  {t('story.review.checkAll')}
                </span>
              )}
              <Button
                disabled={!all || saving > 0}
                loading={actions.approve.isPending}
                onClick={() =>
                  actions.approve.mutate(undefined, {
                    onSuccess: () => navigate(`${base}/approval`),
                  })
                }
              >
                {t('story.review.approve')}
              </Button>
            </>
          ) : (
            <span className="text-sm text-text-muted">
              {inReview
                ? t('story.review.notYours')
                : t('story.review.notInReview')}
            </span>
          )
        }
      />
    </>
  );
}

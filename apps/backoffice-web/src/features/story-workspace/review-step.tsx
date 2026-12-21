import { ChevronLeft } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { useCategories, useVerdicts } from '../../api/lookups';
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
import { StoryFlags } from '../../components/story-flags';
import { Textarea } from '../../components/text-field';
import { VerdictIcon } from '../../components/verdict-badge';
import { lower, useStoryActions } from './story-api';
import { useMayHandle } from './use-may-handle';
import { StepFooter, StepGrid, StepIntro } from './step-parts';
import { useStoryContext } from './story-context';
import { useChecklist } from './use-checklist';
import { WithdrawReport } from './withdraw-report';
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
  const categories = useCategories();
  const data = usePreviewData(story, facts);
  const base = `/stories/${story.storyId}`;
  const inReview =
    lower(story.status) === 'ready_for_review' && !story.archivedAt;

  const { items, ticks, count, total, saving, tick } = useChecklist(
    'REVIEW',
    story.reviewChecklist,
    actions.setChecks.mutateAsync,
  );
  // A review with no criteria cannot be approved
  const all = total > 0 && count === total;
  // The editor sets the rating in this step, and a story without one cannot be approved
  const hasVerdict = !!story.verdictId;
  const proposed = (verdicts.data ?? []).find(
    (item) => item.id === story.proposedVerdictId,
  );

  const [notes, setNotes] = useState('');
  const [notesError, setNotesError] = useState(false);

  const mayHandle = useMayHandle(story);
  const mayReview = can('story.review') && mayHandle && inReview;
  // Reviewing and setting the verdict are separate permissions, so a role can have the first and not the second
  const maySetVerdict = can('story.set_verdict') && mayHandle;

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
                disabled={!maySetVerdict || !inReview}
                onValueChange={(verdictId) =>
                  maySetVerdict &&
                  inReview &&
                  actions.setVerdict.mutate(verdictId)
                }
                options={(verdicts.data ?? []).map((item) => ({
                  value: item.id,
                  label:
                    item.id === story.proposedVerdictId ? (
                      <>
                        {item.name}
                        <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                          {t('story.review.proposedBadge')}
                        </span>
                      </>
                    ) : (
                      item.name
                    ),
                  description: item.description,
                  leading: (
                    <VerdictIcon verdict={item} className="mt-0.5 size-5" />
                  ),
                }))}
              />
              {proposed && story.verdictId && (
                <p className="text-[13px] leading-5 text-text-muted">
                  {t(
                    story.verdictId === story.proposedVerdictId
                      ? 'story.review.proposedKept'
                      : 'story.review.proposedChanged',
                    { name: proposed.name },
                  )}
                </p>
              )}
              {mayReview && !maySetVerdict && !hasVerdict && (
                <p className="text-[13px] leading-5 text-text-muted">
                  {t('story.review.verdictNotYours')}
                </p>
              )}
            </Card>

            <Card className="flex flex-col gap-4">
              <CardTitle hint={t('story.review.criteriaHint')}>
                {t('story.review.criteria')}
              </CardTitle>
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
                    label: t('story.research.category'),
                    value:
                      (categories.data ?? []).find(
                        (item) => item.id === story.categoryId,
                      )?.name ?? t('story.research.noCategory'),
                  },
                  {
                    label: t('story.review.factChecker'),
                    value: story.assignee?.name ?? t('stories.unassigned'),
                  },
                  {
                    label: t('story.review.references'),
                    value: story.evidence.length,
                  },
                  ...(story.flags.length
                    ? [
                        {
                          label: t('stories.flags.label'),
                          value: <StoryFlags flags={story.flags} />,
                        },
                      ]
                    : []),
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
          <div className="flex flex-wrap items-center gap-3">
            {mayReview && (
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
            )}
            <WithdrawReport />
          </div>
        }
        right={
          mayReview ? (
            <>
              {(!all || !hasVerdict) && (
                <span className="text-sm text-text-muted">
                  {t(
                    !hasVerdict
                      ? all
                        ? maySetVerdict
                          ? 'story.review.needVerdict'
                          : 'story.review.needVerdictOther'
                        : maySetVerdict
                          ? 'story.review.needVerdictAndChecks'
                          : 'story.review.needVerdictAndChecksOther'
                      : 'story.review.checkAll',
                  )}
                </span>
              )}
              <Button
                disabled={!all || !hasVerdict || saving > 0}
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

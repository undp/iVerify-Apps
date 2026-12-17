import { CornerUpLeft } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useVerdicts } from '../../api/lookups';
import { useAuth } from '../../auth/auth-context';
import { Button } from '../../components/button';
import { Card, CardTitle } from '../../components/card';
import { Checkbox } from '../../components/checkbox';
import { ProgressBar } from '../../components/progress-bar';
import { VerdictIcon } from '../../components/verdict-badge';
import { ApprovalTrail } from './approval-trail';
import { PublishedView } from './published-view';
import { PublishDialog } from './publish-dialog';
import { RemarkDialog } from './remark-dialog';
import { StepFooter, StepGrid, StepIntro } from './step-parts';
import { lower, usePublishingConfigured, useStoryActions } from './story-api';
import { useStoryContext } from './story-context';
import { showsPublication } from './story-facts';
import {
  MetaCardPreviews,
  StoryPreview,
  WebsiteCardPreview,
} from './story-previews';
import { useChecklist } from './use-checklist';
import { usePreviewData } from './use-preview-data';

/** Step 4, Final approval and publishing: the last quality check, the previews, and the publish button. */
function FinalApproval() {
  const { t } = useTranslation();
  const { story, facts } = useStoryContext();
  const { can } = useAuth();
  const navigate = useNavigate();
  const actions = useStoryActions(story.id);
  const configured = usePublishingConfigured();
  const verdicts = useVerdicts();
  const data = usePreviewData(story, facts);
  const base = `/stories/${story.storyId}`;
  const [confirming, setConfirming] = useState(false);
  const [returning, setReturning] = useState(false);
  const verdict = verdicts.data?.find((item) => item.id === story.verdictId);
  const atThisStep =
    lower(story.status) === 'final_approval' && !story.archivedAt;
  // Taken off the website: its text cannot be changed until it is returned, and publishing it again returns it first
  const takenOff = story.status === 'UNPUBLISHED';
  const mayPublish = atThisStep && can('story.publish');
  // The verdict is set in the editorial review; a story without one goes back there
  const hasVerdict = !!story.verdictId;
  const {
    items,
    ticks,
    count: done,
    total: CHECKS,
    all,
    saving,
    tick,
  } = useChecklist(
    'FINAL',
    story.finalChecklist,
    actions.setFinalChecks.mutateAsync,
  );

  return (
    <>
      <StepIntro title={t('story.approval.title')}>
        {t('story.approval.intro')}
      </StepIntro>
      {takenOff && (
        <div className="rounded-xl border border-line bg-surface p-5 text-sm leading-6 text-text">
          <b className="block font-semibold">
            {t('story.approval.takenOff', {
              remark: story.publication?.remark ?? '',
            })}
          </b>
          {t('story.approval.takenOffNote')}
        </div>
      )}
      <StepGrid
        main={
          <>
            {/* On a phone the notes on who gave and confirmed the verdict go under it, still at the right */}
            <Card className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
              <div className="flex min-w-[12rem] flex-1 flex-col gap-3">
                <p className="text-[13px] font-semibold text-text">
                  {t('story.review.verdict')}
                </p>
                {verdict ? (
                  <div className="flex items-center gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface">
                      <VerdictIcon verdict={verdict} className="size-6" />
                    </span>
                    <div className="flex flex-col">
                      <b className="text-base text-text">{verdict.name}</b>
                      <span className="text-[13px] text-text-muted">
                        {verdict.description}
                      </span>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-text-muted">
                    {t('stories.notRated')}
                  </p>
                )}
              </div>
              {(facts.approvedBy || story.verdictSetByName) && (
                <div className="ml-auto flex max-w-full min-w-0 flex-col items-end gap-1 text-right text-[11px] break-words text-text-subtle">
                  {facts.approvedBy && (
                    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] max-w-full truncate font-medium whitespace-nowrap text-status-published-text">
                      •{' '}
                      {facts.approvedByRole
                        ? t('story.approval.confirmedByRole', {
                            role: facts.approvedByRole,
                          })
                        : t('story.approval.confirmedChip')}
                    </span>
                  )}
                  {story.verdictSetByName && verdict && (
                    <span>
                      {t('story.approval.givenBy', {
                        name: story.verdictSetByName,
                      })}
                    </span>
                  )}
                  {facts.approvedBy && (
                    <span>
                      {t('story.approval.confirmedBy', {
                        name: facts.approvedBy,
                      })}
                    </span>
                  )}
                </div>
              )}
            </Card>
            <StoryPreview data={data} />
            <WebsiteCardPreview data={data} />
            <MetaCardPreviews data={data} />
          </>
        }
        aside={
          <>
            <Card className="flex flex-col gap-4">
              <CardTitle hint={t('story.approval.checkHint')}>
                {t('story.approval.checkTitle')}
              </CardTitle>
              <div className="flex flex-col gap-2">
                <div className="flex justify-between text-[13px] text-text-muted">
                  <span>
                    {t('story.checked', { count: done, total: CHECKS })}
                  </span>
                  <span>{CHECKS ? Math.round((done / CHECKS) * 100) : 0}%</span>
                </div>
                <ProgressBar
                  value={done}
                  max={CHECKS}
                  label={t('story.approval.checkTitle')}
                />
              </div>
              <div className="flex flex-col gap-3">
                {items.map((criterion) => (
                  <Checkbox
                    key={criterion.id}
                    label={criterion.text}
                    checked={!!ticks[criterion.id]}
                    disabled={!mayPublish}
                    onCheckedChange={(next) => tick(criterion.id, next)}
                    className="text-[13px]"
                  />
                ))}
              </div>
            </Card>
            <ApprovalTrail story={story} facts={facts} />
          </>
        }
      />
      <StepFooter
        left={
          mayPublish && (
            <Button
              variant="secondary"
              className="gap-2"
              onClick={() => setReturning(true)}
            >
              <CornerUpLeft aria-hidden="true" className="size-4" />
              {t('story.approval.return')}
            </Button>
          )
        }
        right={
          mayPublish ? (
            <>
              {configured.data === false ? (
                <span className="text-sm text-danger">
                  {t('story.approval.notConfigured')}
                </span>
              ) : !hasVerdict ? (
                <span className="text-sm text-danger">
                  {t('story.approval.needVerdict')}
                </span>
              ) : (
                !all && (
                  <span className="text-sm text-text-subtle">
                    {t('story.approval.completeFirst')}
                  </span>
                )
              )}
              <Button
                disabled={
                  !all || !hasVerdict || saving > 0 || configured.data === false
                }
                onClick={() => setConfirming(true)}
              >
                {t('story.approval.publish')}
              </Button>
            </>
          ) : (
            <span className="text-sm text-text-muted">
              {atThisStep
                ? t('story.approval.notYours')
                : t('story.approval.notAtThisStep')}
            </span>
          )
        }
      />
      <PublishDialog
        story={confirming ? story : null}
        category={data.category}
        verdict={verdict}
        checks={{ done, total: CHECKS }}
        busy={actions.publish.isPending || actions.moveBack.isPending}
        onClose={() => setConfirming(false)}
        onConfirm={async () => {
          if (takenOff) {
            try {
              await actions.moveBack.mutateAsync({
                toStatus: 'FINAL_APPROVAL',
                remark: t('story.approval.republishRemark'),
              });
            } catch {
              return;
            }
          }
          actions.publish.mutate(undefined, {
            onSuccess: () => setConfirming(false),
          });
        }}
      />
      <RemarkDialog
        open={returning}
        title={t('story.approval.return')}
        description={t('story.approval.returnBody')}
        confirmLabel={t('story.approval.return')}
        placeholder={t('story.review.notesPlaceholder')}
        busy={actions.moveBack.isPending}
        onClose={() => setReturning(false)}
        onConfirm={(remark) =>
          actions.moveBack.mutate(
            { toStatus: 'READY_FOR_REVIEW', remark },
            {
              onSuccess: () => {
                setReturning(false);
                navigate(`${base}/review`);
              },
            },
          )
        }
      />
    </>
  );
}

/**
 * Step 4. Before publishing it is the final approval: the last quality check, the previews and the publish button.
 * After publishing it is what happens next: the live article and what is needed to share it.
 */
export function ApprovalStep() {
  const { story } = useStoryContext();
  return showsPublication(story) ? <PublishedView /> : <FinalApproval />;
}

import { CornerUpLeft, Pencil } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { useAuth } from '../../auth/auth-context';
import { Button } from '../../components/button';
import { Card, CardTitle } from '../../components/card';
import { Checkbox } from '../../components/checkbox';
import { ProgressBar } from '../../components/progress-bar';
import { useToast } from '../../components/toast-context';
import { VerdictGauge } from '../../components/verdict-badge';
import { FINAL_CHECKS } from '../../mocks/data';
import { PublishDialog } from './publish-dialog';
import { StepFooter, StepGrid, StepIntro } from './step-parts';
import { useStoryContext } from './story-context';
import {
  MetaCardPreviews,
  StoryPreview,
  WebsiteCardPreview,
} from './story-previews';

/** The "Approval trail" card: who did each step and when, with links back to the work. */
export function ApprovalTrail({ published = false }: { published?: boolean }) {
  const { t } = useTranslation();
  const { story } = useStoryContext();
  const base = `/stories/${story.id}`;
  const rows = [
    ...story.trail,
    ...(published
      ? [
          {
            title: t('story.trail.published'),
            by: 'Amina Diallo',
            at: '2 Oct, 16:20',
          },
        ]
      : []),
  ];
  return (
    <Card className="flex flex-col gap-4">
      <CardTitle>{t('story.trail.title')}</CardTitle>
      <ol className="flex flex-col gap-4">
        {rows.map((row) => (
          <li key={row.title} className="flex items-start gap-3 text-[13px]">
            <span
              aria-hidden="true"
              className="mt-0.5 flex size-4 items-center justify-center rounded-full bg-status-published-bg text-[9px] text-success"
            >
              ✓
            </span>
            <div className="flex flex-1 justify-between gap-3">
              <div className="flex flex-col">
                <b className="font-medium text-text">{row.title}</b>
                <span className="text-xs text-text-muted">{row.by}</span>
              </div>
              <span className="shrink-0 text-xs text-text-subtle">
                {row.at}
              </span>
            </div>
          </li>
        ))}
      </ol>
      {!published && (
        <div className="flex flex-col gap-2 border-t border-line pt-4 text-[13px]">
          <Link to={`${base}/review`} className="text-primary hover:underline">
            {t('story.trail.viewReview')}
          </Link>
          <Link
            to={`${base}/research`}
            className="text-primary hover:underline"
          >
            {t('story.review.viewResearch')}
          </Link>
        </div>
      )}
    </Card>
  );
}

/** Step 4, Final approval and publishing: the last quality check, the previews and the publish button. */
export function ApprovalStep() {
  const { t } = useTranslation();
  const { story } = useStoryContext();
  const { can } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const base = `/stories/${story.id}`;
  const [checked, setChecked] = useState<boolean[]>(
    FINAL_CHECKS.map((_, index) => index < 3),
  );
  const [confirming, setConfirming] = useState(false);
  const done = checked.filter(Boolean).length;
  const all = done === FINAL_CHECKS.length;

  return (
    <>
      <StepIntro title={t('story.approval.title')}>
        {t('story.approval.intro')}
      </StepIntro>
      <StepGrid
        main={
          <>
            <Card className="flex items-start justify-between gap-6">
              <div className="flex flex-col gap-3">
                <p className="text-[13px] font-semibold text-text">
                  {t('story.review.verdict')}
                </p>
                <div className="flex items-center gap-3">
                  <span className="flex size-10 items-center justify-center rounded-full bg-amber-50">
                    <VerdictGauge kind={story.verdict} className="size-6" />
                  </span>
                  <div className="flex flex-col">
                    <b className="text-base text-text">
                      {t(`stories.verdict.${story.verdict}`)}
                    </b>
                    <span className="text-[13px] text-text-muted">
                      {t(`story.verdictText.${story.verdict}`)}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex flex-col items-end gap-1 text-[11px] text-text-subtle">
                <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-status-published-text">
                  • {t('story.approval.confirmedByEditor')}
                </span>
                <span>
                  {t('story.approval.givenBy', { name: story.writtenBy })}
                </span>
                <span>
                  {t('story.approval.confirmedBy', { name: story.approvedBy })}
                </span>
              </div>
            </Card>
            <StoryPreview
              story={story}
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  className="gap-1.5"
                  onClick={() => navigate(`${base}/writing`)}
                >
                  <Pencil aria-hidden="true" className="size-3" />
                  {t('story.approval.editContent')}
                </Button>
              }
            />
            <WebsiteCardPreview story={story} />
            <MetaCardPreviews story={story} />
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
                    {t('story.checked', {
                      count: done,
                      total: FINAL_CHECKS.length,
                    })}
                  </span>
                  <span>{Math.round((done / FINAL_CHECKS.length) * 100)}%</span>
                </div>
                <ProgressBar
                  value={done}
                  max={FINAL_CHECKS.length}
                  label={t('story.approval.checkTitle')}
                />
              </div>
              <div className="flex flex-col gap-3">
                {FINAL_CHECKS.map((key, index) => (
                  <Checkbox
                    key={key}
                    label={t(`story.approval.checks.${index}`)}
                    checked={checked[index]}
                    onCheckedChange={(next) =>
                      setChecked((all) =>
                        all.map((value, i) => (i === index ? next : value)),
                      )
                    }
                    className="text-[13px]"
                  />
                ))}
              </div>
            </Card>
            <ApprovalTrail />
          </>
        }
      />
      <StepFooter
        left={
          <Button
            variant="secondary"
            className="gap-2"
            onClick={() => {
              toast.success(t('story.approval.returned'));
              navigate(`${base}/review`);
            }}
          >
            <CornerUpLeft aria-hidden="true" className="size-4" />
            {t('story.approval.return')}
          </Button>
        }
        right={
          <>
            {!all && (
              <span className="text-sm text-text-subtle">
                {t('story.approval.completeFirst')}
              </span>
            )}
            {can('story.publish') && (
              <Button disabled={!all} onClick={() => setConfirming(true)}>
                {t('story.approval.publish')}
              </Button>
            )}
          </>
        }
      />
      <PublishDialog
        story={confirming ? story : null}
        checks={{ done, total: FINAL_CHECKS.length }}
        onClose={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false);
          toast.success(t('story.publish.done'));
          navigate(`${base}/published`);
        }}
      />
    </>
  );
}

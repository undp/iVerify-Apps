import { ChevronLeft } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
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
import { useToast } from '../../components/toast-context';
import { VerdictGauge } from '../../components/verdict-badge';
import { REVIEW_CRITERIA, VERDICTS } from '../../mocks/data';
import { StepFooter, StepGrid, StepIntro } from './step-parts';
import { ReportPreview } from './story-previews';
import { useStoryContext } from './story-context';

/** Step 3, Editorial review: read the report as readers will, set the verdict, tick every criterion, approve or send back. */
export function ReviewStep() {
  const { t } = useTranslation();
  const { story } = useStoryContext();
  const toast = useToast();
  const navigate = useNavigate();
  const base = `/stories/${story.id}`;
  const [verdict, setVerdict] = useState('misleading');
  const [checked, setChecked] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(REVIEW_CRITERIA.map((c, index) => [c.id, index < 5])),
  );
  const [notes, setNotes] = useState('');
  const [error, setError] = useState(false);

  const count = REVIEW_CRITERIA.filter((c) => checked[c.id]).length;
  const total = REVIEW_CRITERIA.length;
  const all = count === total;

  return (
    <>
      <StepIntro title={t('story.review.title')}>
        {t('story.review.intro')}
      </StepIntro>
      <StepGrid
        main={
          <>
            <ReportPreview story={story} />
            <Card className="flex flex-col gap-3">
              <CardEyebrow>{t('story.review.notesFor')}</CardEyebrow>
              <FormField
                label={t('story.review.notes')}
                hint={t('story.review.notesHint')}
                error={error ? t('story.review.notesRequired') : undefined}
              >
                {(control) => (
                  <Textarea
                    {...control}
                    rows={3}
                    placeholder={t('story.review.notesPlaceholder')}
                    value={notes}
                    onChange={(event) => {
                      setNotes(event.target.value);
                      setError(false);
                    }}
                  />
                )}
              </FormField>
            </Card>
          </>
        }
        aside={
          <>
            <Card className="flex flex-col gap-3">
              <CardTitle>{t('story.writing.classification')}</CardTitle>
              <p className="text-sm font-semibold text-slate-700">
                {t('story.review.verdict')}{' '}
                <span className="text-danger">*</span>
              </p>
              <RadioCards
                label={t('story.review.verdict')}
                value={verdict}
                onValueChange={setVerdict}
                options={VERDICTS.map((item) => ({
                  value: item.kind,
                  label: t(`stories.verdict.${item.kind}`),
                  description: t(`story.verdictText.${item.kind}`),
                  leading: (
                    <VerdictGauge kind={item.kind} className="mt-0.5 size-5" />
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
                  <span>{Math.round((count / total) * 100)}%</span>
                </div>
                <ProgressBar
                  value={count}
                  max={total}
                  label={t('story.review.criteria')}
                />
              </div>
              <div className="flex flex-col gap-3">
                {REVIEW_CRITERIA.map((criterion) => (
                  <Checkbox
                    key={criterion.id}
                    label={criterion.text}
                    checked={!!checked[criterion.id]}
                    onCheckedChange={(next) =>
                      setChecked((current) => ({
                        ...current,
                        [criterion.id]: next,
                      }))
                    }
                    className="text-[13px]"
                  />
                ))}
              </div>
            </Card>

            <Card className="flex flex-col gap-4">
              <CardEyebrow>{t('story.review.details')}</CardEyebrow>
              <DetailList
                items={[
                  { label: t('story.review.storyId'), value: story.id },
                  {
                    label: t('story.research.intakeId'),
                    value: story.intakeId,
                  },
                  {
                    label: t('story.research.category'),
                    value: story.category,
                  },
                  {
                    label: t('story.review.factChecker'),
                    value: story.writtenBy,
                  },
                  {
                    label: t('story.review.references'),
                    value: t('story.review.cited', {
                      count: story.references.length,
                    }),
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
          <Button
            variant="secondary"
            className="gap-2"
            onClick={() => {
              if (!notes.trim()) {
                setError(true);
                return;
              }
              toast.success(t('story.review.sentBack'));
              navigate(`${base}/writing`);
            }}
          >
            <ChevronLeft aria-hidden="true" className="size-4" />
            {t('story.review.sendBack')}
          </Button>
        }
        right={
          <>
            {!all && (
              <span className="text-sm text-text-muted">
                {t('story.review.checkAll')}
              </span>
            )}
            <Button
              disabled={!all}
              onClick={() => {
                toast.success(t('story.review.approved'));
                navigate(`${base}/approval`);
              }}
            >
              {t('story.review.approve')}
            </Button>
          </>
        }
      />
    </>
  );
}

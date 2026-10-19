import { ChevronLeft, Lock, Plus, Upload } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { Button } from '../../components/button';
import { Card, CardTitle } from '../../components/card';
import { FormField } from '../../components/form-field';
import { ImagePlaceholder } from '../../components/image-placeholder';
import { RichTextEditor } from '../../components/rich-text-editor';
import { Select } from '../../components/select';
import { Textarea, TextField } from '../../components/text-field';
import { useToast } from '../../components/toast-context';
import {
  CATEGORY_NAMES,
  REVIEW_CRITERIA,
  type Reference,
} from '../../mocks/data';
import { AddReferenceDialog } from './add-reference-dialog';
import { ReferenceList, StepFooter, StepGrid, StepIntro } from './step-parts';
import { useStoryContext } from './story-context';

const HEADLINE_MAX = 90;

/** Step 2, Writing the report: headline, thumbnail, claim, summary and justification, and the references to cite. */
export function WritingStep() {
  const { t } = useTranslation();
  const { story } = useStoryContext();
  const toast = useToast();
  const navigate = useNavigate();
  const [headline, setHeadline] = useState(story.headline);
  const [altText, setAltText] = useState(story.altText);
  const [claim, setClaim] = useState(story.claim);
  const [summary, setSummary] = useState(story.summary);
  const [justification, setJustification] = useState(story.justification);
  const [category, setCategory] = useState(story.category);
  const [references, setReferences] = useState<Reference[]>(story.references);
  const [adding, setAdding] = useState(false);
  const [errors, setErrors] = useState<Record<string, boolean>>({});
  const base = `/stories/${story.id}`;

  const submit = () => {
    const missing = {
      headline: !headline.trim(),
      summary: !summary.replace(/<[^>]*>/g, '').trim(),
      justification: !justification.replace(/<[^>]*>/g, '').trim(),
    };
    setErrors(missing);
    if (Object.values(missing).some(Boolean)) return;
    toast.success(t('story.writing.submitted'));
    navigate(`${base}/review`);
  };

  return (
    <>
      <StepIntro title={t('story.writing.title')}>
        {t('story.writing.intro')}
      </StepIntro>
      <StepGrid
        main={
          <>
            <Card className="flex flex-col gap-6">
              <FormField
                label={t('story.writing.headline')}
                hint={t('story.writing.headlineHint')}
                counter={{ count: headline.length, max: HEADLINE_MAX }}
                error={
                  errors.headline ? t('story.writing.required') : undefined
                }
              >
                {(control) => (
                  <TextField
                    {...control}
                    value={headline}
                    onChange={(event) => setHeadline(event.target.value)}
                  />
                )}
              </FormField>

              <div className="flex flex-col gap-2">
                <span className="text-sm font-semibold text-slate-700">
                  {t('story.writing.thumbnail')}
                </span>
                <div className="grid grid-cols-[13.5rem_1fr] gap-4">
                  <div className="flex aspect-[16/11] flex-col items-center justify-center gap-2 rounded-lg border border-line bg-surface text-xs text-text-muted">
                    <ImagePlaceholder className="bg-transparent" tone="grey" />
                    {story.thumbnailName}
                  </div>
                  <div className="flex flex-col gap-3">
                    <FormField
                      label={t('story.writing.altText')}
                      hint={t('story.writing.altHint')}
                    >
                      {(control) => (
                        <TextField
                          {...control}
                          value={altText}
                          onChange={(event) => setAltText(event.target.value)}
                        />
                      )}
                    </FormField>
                    <div className="flex items-center gap-4">
                      <Button variant="secondary" size="sm" className="gap-2">
                        <Upload aria-hidden="true" className="size-3.5" />
                        {t('story.writing.replaceImage')}
                      </Button>
                      <Button variant="link" className="text-sm">
                        {t('story.writing.useFrame')}
                      </Button>
                    </div>
                    <p className="text-xs text-text-subtle">
                      {t('story.writing.imageHint')}
                    </p>
                  </div>
                </div>
              </div>

              <FormField
                label={t('story.writing.claim')}
                hint={t('story.writing.claimHint')}
              >
                {(control) => (
                  <Textarea
                    {...control}
                    rows={2}
                    value={claim}
                    onChange={(event) => setClaim(event.target.value)}
                  />
                )}
              </FormField>

              <FormField
                label={t('story.writing.summary')}
                required
                hint={t('story.writing.summaryHint')}
                error={errors.summary ? t('story.writing.required') : undefined}
              >
                {(control) => (
                  <RichTextEditor
                    id={control.id}
                    aria-describedby={control['aria-describedby']}
                    label={t('story.writing.summary')}
                    value={summary}
                    onChange={setSummary}
                  />
                )}
              </FormField>

              <FormField
                label={t('story.writing.justification')}
                required
                hint={t('story.writing.justificationHint')}
                error={
                  errors.justification ? t('story.writing.required') : undefined
                }
              >
                {(control) => (
                  <RichTextEditor
                    id={control.id}
                    aria-describedby={control['aria-describedby']}
                    label={t('story.writing.justification')}
                    value={justification}
                    onChange={setJustification}
                    minHeight={180}
                  />
                )}
              </FormField>
            </Card>

            <Card className="flex flex-col gap-2">
              <CardTitle
                hint={t('story.writing.evidenceHint')}
                action={
                  <Button
                    variant="link"
                    className="gap-1 text-sm"
                    onClick={() => setAdding(true)}
                  >
                    <Plus aria-hidden="true" className="size-3.5" />
                    {t('story.research.addReference')}
                  </Button>
                }
              >
                {t('story.writing.evidence')}
              </CardTitle>
              <div className="pt-3">
                <ReferenceList
                  numbered
                  references={references}
                  onRemove={(reference) =>
                    setReferences((all) =>
                      all.filter((item) => item.id !== reference.id),
                    )
                  }
                />
              </div>
            </Card>
          </>
        }
        aside={
          <>
            <Card className="flex flex-col gap-4">
              <CardTitle>{t('story.writing.classification')}</CardTitle>
              <FormField label={t('story.research.category')}>
                {(control) => (
                  <Select
                    {...control}
                    value={category}
                    onValueChange={setCategory}
                    options={CATEGORY_NAMES.map((name) => ({
                      value: name,
                      label: name,
                    }))}
                  />
                )}
              </FormField>
            </Card>
            <Card tone="muted" className="flex flex-col gap-4">
              <CardTitle
                hint={t('story.writing.criteriaHint')}
                action={
                  <Lock
                    aria-hidden="true"
                    className="size-3.5 text-slate-400"
                  />
                }
              >
                {t('story.writing.criteria')}
              </CardTitle>
              <ul className="flex flex-col gap-3 text-[13px] text-text">
                {REVIEW_CRITERIA.map((criterion) => (
                  <li key={criterion.id} className="flex items-start gap-3">
                    <span
                      aria-hidden="true"
                      className="mt-1.5 size-2 shrink-0 rounded-full bg-slate-400"
                    />
                    {criterion.text}
                  </li>
                ))}
              </ul>
            </Card>
          </>
        }
      />
      <StepFooter
        left={
          <Button
            variant="secondary"
            className="gap-2"
            onClick={() => navigate(`${base}/research`)}
          >
            <ChevronLeft aria-hidden="true" className="size-4" />
            {t('story.writing.back')}
          </Button>
        }
        right={
          <>
            <Button
              variant="secondary"
              onClick={() => toast.success(t('story.draftSavedToast'))}
            >
              {t('story.saveDraft')}
            </Button>
            <Button onClick={submit}>{t('story.writing.submit')}</Button>
          </>
        }
      />
      <AddReferenceDialog
        open={adding}
        onClose={() => setAdding(false)}
        onAdd={(reference) => setReferences((all) => [...all, reference])}
      />
    </>
  );
}

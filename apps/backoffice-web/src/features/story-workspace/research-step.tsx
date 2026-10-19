import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { Button } from '../../components/button';
import { Card, CardEyebrow } from '../../components/card';
import { FormField } from '../../components/form-field';
import { RichTextEditor } from '../../components/rich-text-editor';
import { Select } from '../../components/select';
import { Textarea } from '../../components/text-field';
import { useToast } from '../../components/toast-context';
import { CATEGORY_NAMES, type Reference } from '../../mocks/data';
import { AddReferenceDialog } from './add-reference-dialog';
import {
  OriginalClaimCard,
  ReferenceList,
  StepFooter,
  StepGrid,
  StepIntro,
} from './step-parts';
import { useStoryContext } from './story-context';

/** Step 1, Research: the claim to check, the methodology and notes, and the evidence collected. */
export function ResearchStep() {
  const { t } = useTranslation();
  const { story } = useStoryContext();
  const toast = useToast();
  const navigate = useNavigate();
  const [claim, setClaim] = useState(story.claim);
  const [category, setCategory] = useState(story.category);
  const [methodology, setMethodology] = useState(story.methodology);
  const [notes, setNotes] = useState(story.notes);
  const [references, setReferences] = useState<Reference[]>(story.references);
  const [adding, setAdding] = useState(false);

  return (
    <>
      <StepIntro title={t('story.research.title')}>
        {t('story.research.intro')}
      </StepIntro>
      <StepGrid
        main={
          <>
            <Card className="flex flex-col gap-5">
              <CardEyebrow>{t('story.research.theClaim')}</CardEyebrow>
              <FormField
                label={t('story.research.claimToCheck')}
                hint={t('story.research.claimHint')}
              >
                {(control) => (
                  <Textarea
                    {...control}
                    rows={3}
                    value={claim}
                    onChange={(event) => setClaim(event.target.value)}
                  />
                )}
              </FormField>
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

            <Card className="flex flex-col gap-5">
              <CardEyebrow>{t('story.research.details')}</CardEyebrow>
              <FormField
                label={t('story.research.methodology')}
                hint={t('story.research.methodologyHint')}
              >
                {(control) => (
                  <RichTextEditor
                    id={control.id}
                    aria-describedby={control['aria-describedby']}
                    label={t('story.research.methodology')}
                    value={methodology}
                    onChange={setMethodology}
                  />
                )}
              </FormField>
              <FormField
                label={t('story.research.notes')}
                hint={t('story.research.notesHint')}
              >
                {(control) => (
                  <RichTextEditor
                    id={control.id}
                    aria-describedby={control['aria-describedby']}
                    label={t('story.research.notes')}
                    value={notes}
                    onChange={setNotes}
                    minHeight={120}
                  />
                )}
              </FormField>
            </Card>

            <Card className="flex flex-col gap-1">
              <div className="flex items-start justify-between gap-4">
                <div className="flex flex-col gap-1">
                  <CardEyebrow>{t('story.research.evidence')}</CardEyebrow>
                  <p className="text-[13px] text-text-muted">
                    {t('story.research.evidenceHint')}
                  </p>
                </div>
                <Button
                  variant="link"
                  className="gap-1 text-sm"
                  onClick={() => setAdding(true)}
                >
                  <Plus aria-hidden="true" className="size-3.5" />
                  {t('story.research.addReference')}
                </Button>
              </div>
              <div className="pt-3">
                <ReferenceList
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
        aside={<OriginalClaimCard story={story} />}
      />
      <StepFooter
        left={
          <Button
            variant="secondary"
            onClick={() => toast.success(t('story.draftSavedToast'))}
          >
            {t('story.saveDraft')}
          </Button>
        }
        right={
          <>
            <span className="text-sm text-text-muted">
              {t('story.research.next')}
            </span>
            <Button
              disabled={references.length === 0}
              onClick={() => navigate(`/stories/${story.id}/writing`)}
            >
              {t('story.research.continue')}
            </Button>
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

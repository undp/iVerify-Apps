import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useCategories } from '../../api/lookups';
import { Button } from '../../components/button';
import { Card, CardEyebrow } from '../../components/card';
import { FormField } from '../../components/form-field';
import { RichTextEditor } from '../../components/rich-text-editor';
import { Select } from '../../components/select';
import { Textarea } from '../../components/text-field';
import { useDraft } from './draft-context';
import { EvidenceEditor } from './evidence-editor';
import {
  StepFooter,
  StepGrid,
  StepIntro,
  OriginalClaimCard,
} from './step-parts';
import { useStoryContext } from './story-context';

const plain = (html: string) => html.replace(/<[^>]*>/g, '').trim();

/** Step 1, Research: the claim to check, the research notes, and the evidence collected. */
export function ResearchStep() {
  const { t } = useTranslation();
  const { story, facts } = useStoryContext();
  const { draft, setField, editable, save, saving, dirty } = useDraft();
  const categories = useCategories();
  const navigate = useNavigate();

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
                    disabled={!editable}
                    value={draft.claim}
                    onChange={(event) => setField('claim', event.target.value)}
                  />
                )}
              </FormField>
              <FormField label={t('story.research.category')}>
                {(control) => (
                  <Select
                    {...control}
                    value={draft.categoryId}
                    disabled={!editable}
                    onValueChange={(value) => setField('categoryId', value)}
                    placeholder={t('story.research.noCategory')}
                    emptyLabel={t('story.research.noCategory')}
                    options={(categories.data ?? []).map((item) => ({
                      value: item.id,
                      label: item.name,
                    }))}
                  />
                )}
              </FormField>
            </Card>

            <Card className="flex flex-col gap-5">
              <CardEyebrow>{t('story.research.details')}</CardEyebrow>
              <FormField
                label={t('story.research.notes')}
                hint={t('story.research.notesHint')}
              >
                {(control) => (
                  <RichTextEditor
                    id={control.id}
                    aria-describedby={control['aria-describedby']}
                    label={t('story.research.notes')}
                    value={draft.researchNotes}
                    onChange={(html) => setField('researchNotes', html)}
                    editable={editable}
                    minHeight={160}
                  />
                )}
              </FormField>
            </Card>

            <Card className="flex flex-col gap-3">
              <CardEyebrow>{t('story.research.evidence')}</CardEyebrow>
              <p className="-mt-1 text-[13px] text-text-muted">
                {t('story.research.evidenceHint')}
              </p>
              <EvidenceEditor
                label={t('story.research.evidence')}
                value={draft.evidenceAndReferences}
                onChange={(html) => setField('evidenceAndReferences', html)}
                editable={editable}
              />
            </Card>
          </>
        }
        aside={<OriginalClaimCard story={story} facts={facts} />}
      />
      <StepFooter
        left={
          <Button
            variant="secondary"
            disabled={!editable || !dirty}
            loading={saving}
            onClick={() => void save()}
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
              disabled={editable && !plain(draft.evidenceAndReferences)}
              onClick={async () => {
                if (editable && !(await save(true))) return;
                navigate(`/stories/${story.storyId}/writing`);
              }}
            >
              {t('story.research.continue')}
            </Button>
          </>
        }
      />
    </>
  );
}

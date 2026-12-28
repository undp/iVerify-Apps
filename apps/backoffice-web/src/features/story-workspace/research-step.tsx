import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { Button } from '../../components/button';
import { Card, CardEyebrow } from '../../components/card';
import { FormField } from '../../components/form-field';
import { RichTextEditor } from '../../components/rich-text-editor';
import { isBlankRichText } from '../../lib/clean-html';
import { useDraft } from './draft-context';
import {
  LockedNotice,
  StepFooter,
  StepGrid,
  StepIntro,
  OriginalClaimCard,
} from './step-parts';
import { useStoryContext } from './story-context';

/** Step 1, Research: how the claim was checked (methodology) and what was found (research notes). */
export function ResearchStep() {
  const { t } = useTranslation();
  const { story, facts } = useStoryContext();
  const { draft, setField, editable, lockedBy, save, saving, dirty } =
    useDraft();
  const navigate = useNavigate();
  // The fields that were refused as empty when the person tried to go on; each loses its message as soon as it is typed in
  const [errors, setErrors] = useState({
    methodology: false,
    researchNotes: false,
  });
  const change = (field: 'methodology' | 'researchNotes', html: string) => {
    setField(field, html);
    setErrors((now) => (now[field] ? { ...now, [field]: false } : now));
  };

  return (
    <>
      <StepIntro title={t('story.research.title')}>
        {t('story.research.intro')}
      </StepIntro>
      <LockedNotice reason={lockedBy} />
      <StepGrid
        main={
          <>
            <Card className="flex flex-col gap-5">
              <CardEyebrow>{t('story.research.details')}</CardEyebrow>
              <FormField
                label={t('story.research.methodology')}
                required
                hint={t('story.research.methodologyHint')}
                error={
                  errors.methodology ? t('story.research.required') : undefined
                }
              >
                {(control) => (
                  <RichTextEditor
                    id={control.id}
                    aria-describedby={control['aria-describedby']}
                    label={t('story.research.methodology')}
                    value={draft.methodology}
                    onChange={(html) => change('methodology', html)}
                    editable={editable}
                    minHeight={120}
                  />
                )}
              </FormField>
              <FormField
                label={t('story.research.notes')}
                required
                hint={t('story.research.notesHint')}
                error={
                  errors.researchNotes
                    ? t('story.research.required')
                    : undefined
                }
              >
                {(control) => (
                  <RichTextEditor
                    id={control.id}
                    aria-describedby={control['aria-describedby']}
                    label={t('story.research.notes')}
                    value={draft.researchNotes}
                    onChange={(html) => change('researchNotes', html)}
                    editable={editable}
                    minHeight={160}
                  />
                )}
              </FormField>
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
              onClick={async () => {
                if (editable) {
                  // The draft can be saved with these empty, but the report cannot go on without them
                  const missing = {
                    methodology: isBlankRichText(draft.methodology),
                    researchNotes: isBlankRichText(draft.researchNotes),
                  };
                  setErrors(missing);
                  if (missing.methodology || missing.researchNotes) return;
                  if (!(await save(true))) return;
                }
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

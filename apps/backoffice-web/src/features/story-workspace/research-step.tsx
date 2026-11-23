import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { Button } from '../../components/button';
import { Card, CardEyebrow } from '../../components/card';
import { FormField } from '../../components/form-field';
import { RichTextEditor } from '../../components/rich-text-editor';
import { useDraft } from './draft-context';
import {
  LockedNotice,
  StepFooter,
  StepGrid,
  StepIntro,
  OriginalClaimCard,
} from './step-parts';
import { useStoryContext } from './story-context';
import { useAttachReference } from './use-add-reference';

/** Step 1, Research: how the claim was checked (methodology) and what was found (research notes). */
export function ResearchStep() {
  const { t } = useTranslation();
  const { story, facts } = useStoryContext();
  const { draft, setField, editable, lockedBy, save, saving, dirty } =
    useDraft();
  const navigate = useNavigate();
  const attach = useAttachReference();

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
                hint={t('story.research.methodologyHint')}
              >
                {(control) => (
                  <RichTextEditor
                    id={control.id}
                    aria-describedby={control['aria-describedby']}
                    label={t('story.research.methodology')}
                    value={draft.methodology}
                    onChange={(html) => setField('methodology', html)}
                    editable={editable}
                    onAttach={attach.onAttach}
                    minHeight={120}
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
                    value={draft.researchNotes}
                    onChange={(html) => setField('researchNotes', html)}
                    editable={editable}
                    onAttach={attach.onAttach}
                    minHeight={160}
                  />
                )}
              </FormField>
            </Card>
          </>
        }
        aside={<OriginalClaimCard story={story} facts={facts} />}
      />
      {attach.dialog}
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

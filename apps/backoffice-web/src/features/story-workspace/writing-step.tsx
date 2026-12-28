import { ChevronLeft, Lock, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { describeError } from '../../api/errors';
import { useCategories, useCriteria, useVerdicts } from '../../api/lookups';
import { useAuth } from '../../auth/auth-context';
import { Button } from '../../components/button';
import { Card, CardTitle } from '../../components/card';
import { FormField } from '../../components/form-field';
import { ImagePlaceholder } from '../../components/image-placeholder';
import { RadioCards } from '../../components/radio-cards';
import { RichTextEditor } from '../../components/rich-text-editor';
import { Select } from '../../components/select';
import { TagInput } from '../../components/tag-input';
import { Textarea, TextField } from '../../components/text-field';
import { useToast } from '../../components/toast-context';
import { VerdictIcon } from '../../components/verdict-badge';
import { isBlankRichText } from '../../lib/clean-html';
import { cropStoryPicture, STORY_PICTURE_MAX_BYTES } from '../../lib/image-fit';
import { useStoryRatio } from '../configurations/configurations-api';
import { useStoryTags } from '../stories/stories-api';
import { useDraft } from './draft-context';
import { ClaimFrameDialog } from './claim-frame-dialog';
import { claimMediaOf, formatSize } from './evidence';
import { EvidenceCard } from './evidence-list';
import { LockedNotice, StepFooter, StepGrid, StepIntro } from './step-parts';
import { lower, useStoryActions } from './story-api';
import { WithdrawReport } from './withdraw-report';
import {
  removeStoryPicture,
  uploadStoryPicture,
  useStoryPicture,
  uploadTextPicture,
} from './story-image';
import { useQueryClient } from '@tanstack/react-query';

/** The longest headline: the counter under it counts towards this, and a longer one is not saved */
const HEADLINE_MAX = 90;
/** What the API keeps as a story picture, so a wrong file is turned away before it is sent */
const PICTURE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const plain = (html: string) => html.replace(/<[^>]*>/g, '').trim();

/** Step 2, Writing the report: headline, picture, claim, summary and justification, and the evidence to cite. */
export function WritingStep() {
  const { t } = useTranslation();
  const {
    story,
    draft,
    setField: setDraftField,
    editable,
    lockedBy,
    save,
    saving,
    dirty,
  } = useDraft();
  const { can } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const categories = useCategories();
  const verdicts = useVerdicts();
  const tagsInUse = useStoryTags();
  const criteria = useCriteria('REVIEW');
  const { submit } = useStoryActions(story.id);
  const picture = useStoryPicture(story.imageUrl);
  const ratio = useStoryRatio();
  const shape = { aspectRatio: `${ratio.width} / ${ratio.height}` };
  const file = useRef<HTMLInputElement>(null);
  const [errors, setErrors] = useState<Record<string, boolean>>({});
  // A field that was refused as empty loses its message as soon as it is typed in
  const setField = ((...args: Parameters<typeof setDraftField>) => {
    setDraftField(...args);
    setErrors((e) =>
      e[String(args[0])] ? { ...e, [String(args[0])]: false } : e,
    );
  }) as typeof setDraftField;
  const [uploading, setUploading] = useState(false);
  const [framing, setFraming] = useState(false);
  const claimMedia = claimMediaOf(story.intakes);
  const base = `/stories/${story.storyId}`;
  const status = lower(story.status);
  const tooLong = draft.title.trim().length > HEADLINE_MAX;
  const canSubmit = editable && status === 'in_progress' && !tooLong;
  // Why the last picture chosen was turned away, shown under the buttons until another is chosen
  const [pictureError, setPictureError] = useState<string | null>(null);

  const changePicture = async (action: () => Promise<unknown>) => {
    setUploading(true);
    try {
      await action();
      await queryClient.invalidateQueries({ queryKey: ['story'] });
    } catch (error) {
      toast.error(describeError(error, t));
    } finally {
      setUploading(false);
    }
  };

  /** Cuts the picture to the configured shape, from its middle, and sets it; true when it was set. */
  const sendPicture = async (chosen: File): Promise<boolean> => {
    let sent = false;
    setPictureError(null);
    // Said before anything is cut or sent; a photo of the claim is checked too
    if (chosen.size > STORY_PICTURE_MAX_BYTES) {
      const message = t('story.writing.imageTooBig', {
        size: formatSize(STORY_PICTURE_MAX_BYTES),
      });
      setPictureError(message);
      toast.error(message);
      return false;
    }
    await changePicture(async () => {
      const cut = await cropStoryPicture(chosen, ratio.width, ratio.height);
      if (!cut) {
        // Under the buttons, and as a message too, since the frame dialog covers them
        setPictureError(t('story.writing.imageCannotCrop'));
        toast.error(t('story.writing.imageCannotCrop'));
        return;
      }
      await uploadStoryPicture(story.id, cut);
      sent = true;
    });
    return sent;
  };

  // The report cannot be submitted without the research, also when the person came straight to this step
  const [researchMissing, setResearchMissing] = useState(false);

  const submitForReview = async () => {
    if (tooLong) return;
    const withoutResearch =
      isBlankRichText(draft.methodology) ||
      isBlankRichText(draft.researchNotes);
    setResearchMissing(withoutResearch);
    const missing = {
      title: !draft.title.trim(),
      claim: !draft.claim.trim(),
      subtitle: !plain(draft.subtitle),
      ratingJustification: !plain(draft.ratingJustification),
      proposedVerdictId: !draft.proposedVerdictId,
    };
    setErrors(missing);
    if (withoutResearch || Object.values(missing).some(Boolean)) return;
    if (!(await save(true))) return;
    submit.mutate(undefined, {
      onSuccess: () => navigate(`${base}/review`),
    });
  };

  return (
    <>
      <StepIntro title={t('story.writing.title')}>
        {t('story.writing.intro')}
      </StepIntro>
      <LockedNotice reason={lockedBy} />
      <StepGrid
        main={
          <>
            <Card className="flex flex-col gap-6">
              <FormField
                label={t('story.writing.headline')}
                required
                hint={t('story.writing.headlineHint')}
                counter={{ count: draft.title.length, max: HEADLINE_MAX }}
                error={
                  tooLong
                    ? t('story.writing.headlineTooLong', { max: HEADLINE_MAX })
                    : errors.title
                      ? t('story.writing.required')
                      : undefined
                }
              >
                {(control) => (
                  <TextField
                    {...control}
                    disabled={!editable}
                    value={draft.title}
                    onChange={(event) => setField('title', event.target.value)}
                  />
                )}
              </FormField>

              <div className="flex flex-col gap-2">
                <span className="text-base font-semibold text-text">
                  {t('story.writing.thumbnail')}
                </span>
                <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 sm:grid-cols-[13.5rem_minmax(0,1fr)]">
                  <div className="overflow-hidden rounded-lg border border-line bg-surface">
                    {picture ? (
                      <img
                        src={picture}
                        alt=""
                        className="w-full object-cover"
                        style={shape}
                      />
                    ) : (
                      <ImagePlaceholder className="w-full" style={shape} />
                    )}
                  </div>
                  <div className="flex min-w-0 flex-col gap-3">
                    <FormField
                      label={t('story.writing.altText')}
                      hint={t('story.writing.altTextHint')}
                    >
                      {(control) => (
                        <TextField
                          {...control}
                          disabled={!editable}
                          maxLength={300}
                          value={draft.imageAltText}
                          onChange={(event) =>
                            setField('imageAltText', event.target.value)
                          }
                        />
                      )}
                    </FormField>
                    {can('story.edit') && (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                        <input
                          ref={file}
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="sr-only"
                          aria-label={t('story.writing.chooseImage')}
                          onChange={(event) => {
                            const chosen = event.target.files?.[0];
                            event.target.value = '';
                            if (!chosen) return;
                            // Said here, under the buttons, before anything is sent
                            if (!PICTURE_TYPES.includes(chosen.type)) {
                              setPictureError(
                                t('story.writing.imageWrongType'),
                              );
                              return;
                            }
                            void sendPicture(chosen);
                          }}
                        />
                        <Button
                          variant="secondary"
                          size="sm"
                          className="gap-2"
                          disabled={!editable}
                          loading={uploading}
                          onClick={() => file.current?.click()}
                        >
                          <Upload aria-hidden="true" className="size-3.5" />
                          {story.imageUrl
                            ? t('story.writing.replaceImage')
                            : t('story.writing.uploadImage')}
                        </Button>
                        {story.imageUrl && (
                          <Button
                            variant="link"
                            className="gap-1 text-sm text-danger"
                            disabled={!editable || uploading}
                            onClick={() =>
                              void changePicture(() =>
                                removeStoryPicture(story.id),
                              )
                            }
                          >
                            <Trash2 aria-hidden="true" className="size-3.5" />
                            {t('story.writing.removeImage')}
                          </Button>
                        )}
                        {claimMedia.length > 0 && (
                          <Button
                            variant="link"
                            className="text-sm"
                            disabled={!editable || uploading}
                            onClick={() => setFraming(true)}
                          >
                            {t('story.writing.useFrame')}
                          </Button>
                        )}
                      </div>
                    )}
                    <p
                      role={pictureError ? 'alert' : undefined}
                      className={
                        pictureError
                          ? 'text-xs text-danger'
                          : 'text-xs text-text-subtle'
                      }
                    >
                      {pictureError ??
                        t('story.writing.imageHint', {
                          ratio: `${ratio.width}:${ratio.height}`,
                        })}
                    </p>
                  </div>
                </div>
              </div>

              <FormField
                label={t('story.writing.claim')}
                required
                hint={t('story.writing.claimHint')}
                error={errors.claim ? t('story.writing.required') : undefined}
              >
                {(control) => (
                  <Textarea
                    {...control}
                    rows={2}
                    disabled={!editable}
                    value={draft.claim}
                    onChange={(event) => setField('claim', event.target.value)}
                  />
                )}
              </FormField>

              <FormField
                label={t('story.writing.summary')}
                required
                hint={t('story.writing.summaryHint')}
                error={
                  errors.subtitle ? t('story.writing.required') : undefined
                }
              >
                {(control) => (
                  <RichTextEditor
                    id={control.id}
                    aria-describedby={control['aria-describedby']}
                    label={t('story.writing.summary')}
                    value={draft.subtitle}
                    onChange={(html) => setField('subtitle', html)}
                    editable={editable}
                  />
                )}
              </FormField>

              <FormField
                label={t('story.writing.justification')}
                required
                hint={t('story.writing.justificationHint')}
                error={
                  errors.ratingJustification
                    ? t('story.writing.required')
                    : undefined
                }
              >
                {(control) => (
                  <RichTextEditor
                    id={control.id}
                    aria-describedby={control['aria-describedby']}
                    label={t('story.writing.justification')}
                    value={draft.ratingJustification}
                    onChange={(html) => setField('ratingJustification', html)}
                    editable={editable}
                    minHeight={180}
                    // Its own editor for each story: the pictures it takes are that story's
                    key={story.id}
                    pictures={{
                      storyId: story.id,
                      upload: (file) => uploadTextPicture(story.id, file),
                    }}
                  />
                )}
              </FormField>
            </Card>

            <EvidenceCard />
          </>
        }
        aside={
          <>
            <Card className="flex flex-col gap-4">
              <CardTitle>{t('story.writing.classification')}</CardTitle>
              <div className="flex flex-col gap-1.5">
                <p className="text-sm font-semibold text-text">
                  {t('story.writing.proposedVerdict')}
                  <span aria-hidden="true" className="text-danger">
                    {' *'}
                  </span>
                </p>
                <RadioCards
                  label={t('story.writing.proposedVerdict')}
                  required
                  invalid={!!errors.proposedVerdictId}
                  describedBy={
                    errors.proposedVerdictId
                      ? 'proposed-verdict-error proposed-verdict-hint'
                      : 'proposed-verdict-hint'
                  }
                  disabled={!editable}
                  value={draft.proposedVerdictId}
                  onValueChange={(value) =>
                    setField('proposedVerdictId', value)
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
                {errors.proposedVerdictId && (
                  <p
                    id="proposed-verdict-error"
                    role="alert"
                    className="text-xs text-danger"
                  >
                    {t('story.writing.required')}
                  </p>
                )}
                <p
                  id="proposed-verdict-hint"
                  className="text-xs text-text-muted"
                >
                  {t('story.writing.proposedVerdictHint')}
                </p>
              </div>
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
              <FormField
                label={t('story.writing.tags')}
                hint={t('story.writing.tagsHint')}
              >
                {(control) => (
                  <TagInput
                    id={control.id}
                    aria-describedby={control['aria-describedby']}
                    value={draft.tags}
                    onChange={(tags) => setField('tags', tags)}
                    suggestions={tagsInUse.data}
                    disabled={!editable}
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
                {(criteria.data ?? []).map((criterion) => (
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
      <ClaimFrameDialog
        open={framing}
        media={claimMedia}
        busy={uploading}
        onClose={() => setFraming(false)}
        onUse={(file) =>
          void sendPicture(file).then((sent) => sent && setFraming(false))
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
            <WithdrawReport />
            {editable && status === 'pending' && (
              <span className="text-sm text-text-muted">
                {t(
                  can('story.assign')
                    ? 'story.writing.assignFirst'
                    : 'story.writing.waitingForAssignee',
                )}
              </span>
            )}
            {researchMissing && (
              <span role="alert" className="text-sm text-danger">
                {t('story.writing.researchMissing')}{' '}
                <Link to={`${base}/research`} className="font-medium underline">
                  {t('story.writing.goToResearch')}
                </Link>
              </span>
            )}
            <Button
              variant="secondary"
              disabled={!editable || !dirty || tooLong}
              loading={saving}
              onClick={() => void save()}
            >
              {t('story.saveDraft')}
            </Button>
            <Button
              disabled={!canSubmit}
              loading={submit.isPending}
              onClick={() => void submitForReview()}
            >
              {t('story.writing.submit')}
            </Button>
          </>
        }
      />
    </>
  );
}

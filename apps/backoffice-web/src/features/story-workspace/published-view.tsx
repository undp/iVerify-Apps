import { CircleAlert, ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useVerdicts } from '../../api/lookups';
import { ImageDown } from 'lucide-react';
import { Button } from '../../components/button';
import { Card, CardTitle, DetailList } from '../../components/card';
import { ImagePlaceholder } from '../../components/image-placeholder';
import { Spinner } from '../../components/spinner';
import { Textarea, TextField } from '../../components/text-field';
import { useToast } from '../../components/toast-context';
import { plainText as plain } from '../../lib/clean-html';
import { formatDateTime } from '../../lib/format';
import { ApprovalTrail } from './approval-trail';
import { RemarkDialog } from './remark-dialog';
import { ShareButtons } from './share-buttons';
import { ShareCardDialog } from './share-card-dialog';
import { StepGrid } from './step-parts';
import { SubmitterNoticeCard } from './submitter-notice-card';
import { lower, useStoryActions } from './story-api';
import { useStoryContext } from './story-context';
import { useCanOn } from './use-may-handle';
import { usePreviewData } from './use-preview-data';

/**
 * After publishing (design frame "post publish Preview"): in the main column the confirmation and the card for sharing
 * the fact-check, with Unpublish and Back to stories under it; in the narrow column the live article and the approval
 * trail. The publication is sent to the website in the background, so the confirmation can still be "on its way" or a
 * failure with a way to try again.
 */
export function PublishedView() {
  const { t, i18n } = useTranslation();
  const { story, facts } = useStoryContext();
  const canOn = useCanOn(story);
  const toast = useToast();
  const navigate = useNavigate();
  const actions = useStoryActions(story.id);
  const verdicts = useVerdicts();
  const data = usePreviewData(story, facts);
  const language = i18n.resolvedLanguage ?? 'en';
  const status = lower(story.status);
  const publication = story.publication;
  const verdict = verdicts.data?.find((item) => item.id === story.verdictId);
  const url = publication?.state === 'DONE' ? publication.url : null;
  const [text, setText] = useState('');
  const [typed, setTyped] = useState(false);
  const [taking, setTaking] = useState(false);
  const [carding, setCarding] = useState(false);

  const suggested = t('story.published.postTemplate', {
    title: story.title,
    verdict: verdict?.name ?? '',
    summary: plain(story.subtitle),
  }).trim();
  const postText = typed ? text : suggested;

  const onItsWay =
    publication &&
    (publication.state === 'QUEUED' || publication.state === 'WORKING');
  const failed = publication?.state === 'FAILED';
  const live = status === 'published' && !!url;

  return (
    <>
      <StepGrid
        asideWidth="17.5rem"
        main={
          <>
            {onItsWay && (
              <div
                role="status"
                className="flex items-center gap-4 rounded-lg border border-azure-200 bg-azure-50 p-4 text-sm leading-6 text-azure-800"
              >
                <Spinner />
                <span>
                  <b className="block font-semibold">
                    {t(
                      publication.action === 'UNPUBLISH'
                        ? 'story.published.unpublishing'
                        : 'story.published.publishing',
                    )}
                  </b>
                  {t('story.published.publishingBody', {
                    attempts: publication.attempts,
                  })}
                </span>
              </div>
            )}
            {failed && publication && (
              <div
                role="alert"
                className="flex items-start justify-between gap-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm leading-6 text-red-800"
              >
                <span className="flex items-start gap-3">
                  <CircleAlert
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0"
                  />
                  <span>
                    <b className="block font-semibold">
                      {t(
                        publication.action === 'UNPUBLISH'
                          ? 'story.published.unpublishFailed'
                          : 'story.published.failed',
                      )}
                    </b>
                    {publication.lastError ?? t('errors.other')}
                  </span>
                </span>
                {canOn(
                  publication.action === 'UNPUBLISH'
                    ? 'story.unpublish'
                    : 'story.publish',
                ) && (
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={actions.retry.isPending}
                    onClick={() => actions.retry.mutate(publication.action)}
                  >
                    {t('story.published.retry')}
                  </Button>
                )}
              </div>
            )}
            {status === 'published' && !onItsWay && !failed && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm leading-5 text-emerald-700">
                <b className="block font-semibold text-emerald-800">
                  {t('story.published.banner')}
                </b>
                <Trans
                  i18nKey="story.published.bannerBody"
                  components={{
                    site: url ? (
                      <a
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold underline"
                      />
                    ) : (
                      <b className="font-semibold" />
                    ),
                  }}
                />
              </div>
            )}
            {status !== 'published' && !onItsWay && !failed && (
              <p className="text-sm text-text-muted">
                {t('story.published.notPublished')}
              </p>
            )}

            {live ? (
              <Card className="flex flex-col gap-5">
                <div className="flex flex-col gap-1 border-b border-line pb-3">
                  <h3 className="text-[15px] font-semibold text-text">
                    {t('story.published.share')}
                  </h3>
                  <p className="text-[13px] text-text-muted">
                    {t('story.published.shareHint')}
                  </p>
                </div>
                <div className="grid gap-6 md:grid-cols-2">
                  <div className="flex flex-col gap-4">
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="post-text"
                        className="text-[13px] font-medium text-slate-600"
                      >
                        {t('story.published.postText')}
                      </label>
                      <Textarea
                        id="post-text"
                        rows={5}
                        value={postText}
                        onChange={(event) => {
                          setTyped(true);
                          setText(event.target.value);
                        }}
                      />
                      <p className="text-xs text-text-muted">
                        {t('story.published.postHint')}
                      </p>
                    </div>
                    {canOn('story.publish') && (
                      <ShareButtons url={url} text={postText} />
                    )}
                    <div className="flex flex-col gap-1.5">
                      <Button
                        variant="secondary"
                        className="self-start"
                        onClick={() => setCarding(true)}
                      >
                        <ImageDown aria-hidden="true" className="size-4" />
                        {t('story.published.card.button')}
                      </Button>
                      <p className="text-xs text-text-muted">
                        {t('story.published.card.hint')}
                      </p>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="post-link"
                        className="text-[13px] font-medium text-slate-600"
                      >
                        {t('story.published.link')}
                      </label>
                      <div className="flex gap-2">
                        <TextField
                          id="post-link"
                          readOnly
                          className="text-[13px]"
                          value={url}
                        />
                        <Button
                          variant="secondary"
                          className="h-10! shrink-0"
                          onClick={() => {
                            void navigator.clipboard?.writeText(url);
                            toast.success(t('story.published.copied'));
                          }}
                        >
                          {t('story.published.copy')}
                        </Button>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-col gap-2">
                    <p className="text-[11px] font-semibold tracking-wider text-text-subtle uppercase">
                      {t('story.published.linkPreview')}
                    </p>
                    <div className="overflow-hidden rounded-lg border border-line">
                      <div className="relative">
                        {data.imageSrc ? (
                          <img
                            src={data.imageSrc}
                            alt=""
                            className="aspect-[2.15/1] w-full object-cover"
                          />
                        ) : (
                          <ImagePlaceholder className="aspect-[2.15/1]" />
                        )}
                        {verdict && (
                          <span className="absolute bottom-2 left-2 inline-flex items-center gap-1.5 rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-text shadow-xs">
                            <span
                              className="size-2 rounded-full"
                              style={{ backgroundColor: verdict.colour }}
                            />
                            {verdict.name}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-col gap-1 p-3">
                        <p className="text-[10px] font-semibold tracking-wider text-text-subtle uppercase">
                          {new URL(url).host}
                        </p>
                        <b className="text-[13px] leading-[1.35] text-text">
                          {story.title}
                        </b>
                        <span className="line-clamp-2 text-xs text-text-muted">
                          {plain(story.subtitle)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </Card>
            ) : (
              <Card className="text-sm text-text-muted">
                {t('story.published.nothingToShare')}
              </Card>
            )}
            <div className="flex justify-end gap-3">
              {canOn('story.unpublish') && status === 'published' && (
                <Button variant="dangerOutline" onClick={() => setTaking(true)}>
                  {t('story.published.unpublish')}
                </Button>
              )}
              <Button onClick={() => navigate('/stories')}>
                {t('story.published.back')}
              </Button>
            </div>
          </>
        }
        aside={
          <>
            <Card className="flex flex-col gap-4">
              <CardTitle>{t('story.published.live')}</CardTitle>
              <DetailList
                className="gap-3.5"
                items={[
                  ...(facts.publishedAt
                    ? [
                        {
                          label: t('story.published.publishedAt'),
                          value: (
                            <b className="font-semibold">
                              {formatDateTime(facts.publishedAt, language)}
                            </b>
                          ),
                        },
                      ]
                    : []),
                  ...(facts.publishedBy
                    ? [
                        {
                          label: t('story.published.by'),
                          value: (
                            <b className="font-semibold">{facts.publishedBy}</b>
                          ),
                        },
                      ]
                    : []),
                  {
                    label: t('story.review.verdict'),
                    value: verdict ? (
                      <span className="inline-flex items-center gap-1.5 font-semibold">
                        <span
                          aria-hidden="true"
                          className="size-2 rounded-full"
                          style={{ backgroundColor: verdict.colour }}
                        />
                        {verdict.name}
                      </span>
                    ) : (
                      t('stories.notRated')
                    ),
                  },
                ]}
              />
              {url && (
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-line-strong text-[13px] text-text hover:bg-surface"
                >
                  <ExternalLink aria-hidden="true" className="size-4" />
                  {t('story.published.view')}
                </a>
              )}
            </Card>
            <SubmitterNoticeCard />
            <ApprovalTrail story={story} facts={facts} links={false} />
          </>
        }
      />

      {live && url && (
        <ShareCardDialog
          open={carding}
          onClose={() => setCarding(false)}
          story={story}
          verdict={verdict ?? null}
          pictureSrc={data.imageSrc ?? null}
          url={url}
          publishedAt={facts.publishedAt ?? null}
        />
      )}

      <RemarkDialog
        open={taking}
        title={t('story.unpublish.title')}
        description={t('story.unpublish.body')}
        confirmLabel={t('story.published.unpublish')}
        busy={actions.unpublish.isPending}
        onClose={() => setTaking(false)}
        onConfirm={(remark) =>
          actions.unpublish.mutate(remark, {
            onSuccess: () => setTaking(false),
          })
        }
      />
    </>
  );
}

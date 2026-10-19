import { CircleAlert, ExternalLink, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useVerdicts } from '../../api/lookups';
import { useAuth } from '../../auth/auth-context';
import { Button } from '../../components/button';
import { Card, CardTitle, DetailList } from '../../components/card';
import { ImagePlaceholder } from '../../components/image-placeholder';
import { Spinner } from '../../components/spinner';
import { Textarea, TextField } from '../../components/text-field';
import { useToast } from '../../components/toast-context';
import { formatDateTime } from '../../lib/format';
import { ApprovalTrail } from './approval-trail';
import { RemarkDialog } from './remark-dialog';
import { StepGrid } from './step-parts';
import { lower, useStoryActions } from './story-api';
import { useStoryContext } from './story-context';
import { usePreviewData } from './use-preview-data';

const plain = (html: string) =>
  html
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * After publishing: how the publication is getting on (it is sent to the website in the background, so it can still be
 * on its way, or have failed), and once the article is live, what is needed to share it. Also where a published story
 * is taken off the website again.
 */
export function PublishedView() {
  const { t, i18n } = useTranslation();
  const { story, facts } = useStoryContext();
  const { can } = useAuth();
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
  const [restoring, setRestoring] = useState(false);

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

  return (
    <>
      {onItsWay && (
        <div
          role="status"
          className="flex items-center gap-4 rounded-xl border border-azure-200 bg-azure-50 p-5 text-sm leading-6 text-azure-800"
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
          className="flex items-start justify-between gap-4 rounded-xl border border-red-200 bg-red-50 p-5 text-sm leading-6 text-red-800"
        >
          <span className="flex items-start gap-3">
            <CircleAlert
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0"
            />
            <span>
              <b className="block font-semibold">
                {t('story.published.failed')}
              </b>
              {publication.lastError ?? t('errors.other')}
            </span>
          </span>
          {can('story.publish') && (
            <Button
              variant="secondary"
              size="sm"
              loading={actions.retry.isPending}
              onClick={() => actions.retry.mutate()}
            >
              {t('story.published.retry')}
            </Button>
          )}
        </div>
      )}
      {status === 'published' && !onItsWay && !failed && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-5 text-sm leading-6 text-emerald-900">
          <b className="block font-semibold">{t('story.published.banner')}</b>
          {t('story.published.bannerBody')}
        </div>
      )}
      {status === 'unpublished' && (
        <div className="flex items-start justify-between gap-4 rounded-xl border border-line bg-surface p-5 text-sm leading-6 text-text">
          <span>
            <b className="block font-semibold">
              {t('story.published.takenOff')}
            </b>
            {publication?.remark}
          </span>
          {can('story.publish') && (
            <Button
              variant="secondary"
              size="sm"
              className="gap-2"
              onClick={() => setRestoring(true)}
            >
              <Undo2 aria-hidden="true" className="size-3.5" />
              {t('story.published.moveBack')}
            </Button>
          )}
        </div>
      )}
      {status !== 'published' &&
        status !== 'unpublished' &&
        !onItsWay &&
        !failed && (
          <p className="text-sm text-text-muted">
            {t('story.published.notPublished')}
          </p>
        )}

      <StepGrid
        main={
          status === 'published' && url ? (
            <>
              <Card className="flex flex-col gap-6">
                <div className="flex flex-col gap-1">
                  <h3 className="text-base font-semibold text-text">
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
                        className="text-[13px] font-semibold text-text-muted"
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
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="post-link"
                        className="text-[13px] font-semibold text-text-muted"
                      >
                        {t('story.published.link')}
                      </label>
                      <div className="flex gap-2">
                        <TextField id="post-link" readOnly value={url} />
                        <Button
                          variant="secondary"
                          className="shrink-0"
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
                            className="aspect-[2/1] w-full object-cover"
                          />
                        ) : (
                          <ImagePlaceholder className="aspect-[2/1]" />
                        )}
                        {verdict && (
                          <span className="absolute bottom-2 left-2 inline-flex items-center gap-1.5 rounded-full bg-white px-2 py-0.5 text-[11px] font-medium shadow-xs">
                            <span
                              className="size-2 rounded-full"
                              style={{ backgroundColor: verdict.colour }}
                            />
                            {verdict.name}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-col gap-1 p-3">
                        <p className="text-[10px] tracking-wider text-text-subtle uppercase">
                          {new URL(url).host}
                        </p>
                        <b className="text-sm leading-5 text-text">
                          {story.title}
                        </b>
                        <span className="truncate text-xs text-text-muted">
                          {plain(story.subtitle)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </Card>
              <div className="flex justify-end">
                <Button onClick={() => navigate('/stories')}>
                  {t('story.published.back')}
                </Button>
              </div>
            </>
          ) : (
            <Card className="text-sm text-text-muted">
              {t('story.published.nothingToShare')}
            </Card>
          )
        }
        aside={
          <>
            <Card className="flex flex-col gap-4">
              <CardTitle>{t('story.published.live')}</CardTitle>
              <DetailList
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
                      <span className="inline-flex items-center gap-1.5 font-medium">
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
                  {
                    label: t('story.published.folder'),
                    value: (
                      <b className="font-semibold">
                        {t(`stories.status.${status}`)}
                      </b>
                    ),
                  },
                ]}
              />
              {url && (
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-line-strong text-sm text-text hover:bg-surface"
                >
                  <ExternalLink aria-hidden="true" className="size-4" />
                  {t('story.published.view')}
                </a>
              )}
              {status === 'published' && can('story.unpublish') && (
                <Button
                  variant="dangerOutline"
                  size="sm"
                  onClick={() => setTaking(true)}
                >
                  {t('story.published.unpublish')}
                </Button>
              )}
            </Card>
            <ApprovalTrail story={story} facts={facts} links={false} />
          </>
        }
      />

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
      <RemarkDialog
        open={restoring}
        title={t('story.published.moveBack')}
        description={t('story.published.moveBackBody')}
        confirmLabel={t('story.published.moveBack')}
        busy={actions.moveBack.isPending}
        onClose={() => setRestoring(false)}
        onConfirm={(remark) =>
          actions.moveBack.mutate(
            { toStatus: 'FINAL_APPROVAL', remark },
            {
              onSuccess: () => {
                setRestoring(false);
                navigate(`/stories/${story.storyId}/approval`);
              },
            },
          )
        }
      />
    </>
  );
}

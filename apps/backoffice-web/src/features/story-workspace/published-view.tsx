import { ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { Button } from '../../components/button';
import { Card, CardTitle, DetailList } from '../../components/card';
import { ImagePlaceholder } from '../../components/image-placeholder';
import { Textarea, TextField } from '../../components/text-field';
import { useToast } from '../../components/toast-context';
import { VerdictBadge } from '../../components/verdict-badge';
import { SOCIAL_ACCOUNTS } from '../../mocks/data';
import { ApprovalTrail } from './approval-step';
import { StepGrid } from './step-parts';
import { useStoryContext } from './story-context';

/** After publishing: the live article, and what is needed to share it on the project's social media accounts. */
export function PublishedView() {
  const { t } = useTranslation();
  const { story } = useStoryContext();
  const toast = useToast();
  const navigate = useNavigate();
  const [text, setText] = useState(story.postText);
  const shared = 2;

  return (
    <>
      <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-5 text-sm leading-6 text-emerald-900">
        <b className="block font-semibold">{t('story.published.banner')}</b>
        {t('story.published.bannerBody')}
      </div>
      <StepGrid
        main={
          <>
            <Card className="flex flex-col gap-6">
              <div className="flex items-start justify-between gap-4">
                <div className="flex flex-col gap-1">
                  <h3 className="text-base font-semibold text-text">
                    {t('story.published.share')}
                  </h3>
                  <p className="text-[13px] text-text-muted">
                    {t('story.published.shareHint')}
                  </p>
                </div>
                <b className="shrink-0 text-[13px] text-text">
                  {t('story.published.shared', {
                    count: shared,
                    total: SOCIAL_ACCOUNTS.length,
                  })}
                </b>
              </div>
              <div className="h-px w-1/3 bg-emerald-600" />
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
                      rows={6}
                      value={text}
                      onChange={(event) => setText(event.target.value)}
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
                      <TextField
                        id="post-link"
                        readOnly
                        value={story.publicUrl}
                      />
                      <Button
                        variant="secondary"
                        className="shrink-0"
                        onClick={() => {
                          void navigator.clipboard?.writeText(story.publicUrl);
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
                      <ImagePlaceholder className="aspect-[2/1]" />
                      <span className="absolute bottom-2 left-2 inline-flex items-center gap-1.5 rounded-full bg-white px-2 py-0.5 text-[11px] font-medium shadow-xs">
                        <span className="size-2 rounded-full bg-warning" />
                        {t(`stories.verdict.${story.verdict}`)}
                      </span>
                    </div>
                    <div className="flex flex-col gap-1 p-3">
                      <p className="text-[10px] tracking-wider text-text-subtle uppercase">
                        iverify.example.org
                      </p>
                      <b className="text-sm leading-5 text-text">
                        {story.headline}
                      </b>
                      <span className="truncate text-xs text-text-muted">
                        {t('story.preview.metaDescription')}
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
        }
        aside={
          <>
            <Card className="flex flex-col gap-4">
              <CardTitle>{t('story.published.live')}</CardTitle>
              <DetailList
                items={[
                  {
                    label: t('story.published.publishedAt'),
                    value: <b className="font-semibold">{story.publishedAt}</b>,
                  },
                  {
                    label: t('story.published.by'),
                    value: <b className="font-semibold">Amina Diallo</b>,
                  },
                  {
                    label: t('story.review.verdict'),
                    value: (
                      <VerdictBadge kind={story.verdict}>
                        {t(`stories.verdict.${story.verdict}`)}
                      </VerdictBadge>
                    ),
                  },
                  {
                    label: t('story.published.folder'),
                    value: (
                      <b className="font-semibold">
                        {t('stories.status.published')}
                      </b>
                    ),
                  },
                ]}
              />
              <a
                href={story.publicUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-line-strong text-sm text-text hover:bg-surface"
              >
                <ExternalLink aria-hidden="true" className="size-4" />
                {t('story.published.view')}
              </a>
            </Card>
            <ApprovalTrail published />
          </>
        }
      />
    </>
  );
}

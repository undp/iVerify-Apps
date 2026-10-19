import {
  ExternalLink,
  AtSign,
  Lock,
  MessageCircle,
  Share2,
  Send,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CategoryChip } from '../../components/badge';
import { Card, CardEyebrow, CardTitle } from '../../components/card';
import { cx } from '../../components/cx';
import { ImagePlaceholder } from '../../components/image-placeholder';
import { RichText } from '../../components/rich-text';
import { VerdictGauge } from '../../components/verdict-badge';
import type { StoryDetail } from '../../mocks/data';

const UrlBar = ({ url }: { url: string }) => {
  const { t } = useTranslation();
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line bg-surface px-4 py-2.5 text-xs text-text-muted">
      <span className="flex items-center gap-2">
        <Lock aria-hidden="true" className="size-3" />
        {url.replace('https://', '')}
      </span>
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1 text-primary"
      >
        {t('story.preview.openNewTab')}
        <ExternalLink aria-hidden="true" className="size-3" />
      </a>
    </div>
  );
};

/** The heading of a section of the report, with its short underline. */
const Underlined = ({ children }: { children: string }) => (
  <h4 className="inline-block border-b-2 border-slate-300 pb-0.5 text-xs font-semibold tracking-wider text-text uppercase">
    {children}
  </h4>
);

/** Step 3: the report as readers will see it, so the editor can read it before approving. */
export function ReportPreview({ story }: { story: StoryDetail }) {
  const { t } = useTranslation();
  return (
    <Card className="flex flex-col gap-4">
      <CardEyebrow>{t('story.review.preview')}</CardEyebrow>
      <div className="overflow-hidden rounded-lg border border-line">
        <UrlBar url={story.publicUrl} />
        <div className="flex flex-col gap-5 p-5">
          <p className="flex items-center gap-2 text-xs text-text-muted">
            <CategoryChip>{story.category}</CategoryChip>
            {t('story.review.factCheckDate', { date: '2 Oct 2026' })}
          </p>
          <h3 className="text-2xl leading-8 font-bold tracking-tight text-ink-soft">
            {story.headline}
          </h3>
          <p className="text-[13px] text-text-muted">
            {t('story.review.byReviewedBy', {
              author: story.writtenBy,
              reviewer: story.approvedBy,
            })}
          </p>
          <ImagePlaceholder className="aspect-[16/9] rounded-lg border border-line" />
          <div className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 text-[13px]">
            <div>
              <p className="text-[11px] font-semibold tracking-wider text-text-muted uppercase">
                {t('story.review.claim')}
              </p>
              <p className="text-text">{story.claim}</p>
            </div>
            <div className="border-t border-line pt-3">
              <p className="text-[11px] font-semibold tracking-wider text-text-muted uppercase">
                {t('story.review.verdict')}
              </p>
              <p className="flex items-center gap-2 text-text">
                <VerdictGauge kind={story.verdict} />
                <b>{t(`stories.verdict.${story.verdict}`)}</b>
                <span className="text-text-muted">
                  — {t(`story.verdictText.${story.verdict}`)}
                </span>
              </p>
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <h4 className="text-sm font-semibold text-text">
              {t('story.writing.summary')}
            </h4>
            <RichText html={story.summary} />
          </div>
          <div className="flex flex-col gap-1">
            <h4 className="text-sm font-semibold text-text">
              {t('story.review.ratingJustification')}
            </h4>
            <RichText html={story.justification} />
          </div>
          <div className="flex flex-col gap-1">
            <h4 className="text-sm font-semibold text-text">
              {t('story.review.evidenceAndReference')}
            </h4>
            <ul className="flex flex-col gap-1 text-xs text-text">
              {story.references.map((reference) => (
                <li key={reference.id}>
                  {reference.title}
                  {reference.link && (
                    <>
                      {' — '}
                      <a
                        href={reference.link}
                        className="text-primary underline"
                      >
                        {reference.link.replace('https://', '')}
                      </a>
                    </>
                  )}
                  {reference.detail && <> — {reference.detail}</>}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </Card>
  );
}

/** Step 4: the article exactly as it will appear on the website, in a desktop or a mobile frame. */
export function StoryPreview({
  story,
  action,
}: {
  story: StoryDetail;
  action?: React.ReactNode;
}) {
  const { t } = useTranslation();
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const title = story.headline;
  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-4">
        <CardTitle hint={t('story.preview.articleHint')}>
          {t('story.preview.title')}
        </CardTitle>
        <div className="flex items-center gap-4 text-xs">
          {(['desktop', 'mobile'] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setDevice(value)}
              aria-pressed={device === value}
              className={cx(
                'border-b-2 pb-0.5',
                device === value
                  ? 'border-primary text-primary'
                  : 'border-transparent text-text-subtle',
              )}
            >
              {t(`story.preview.${value}`)}
            </button>
          ))}
          {action}
        </div>
      </div>
      <div
        className={cx(
          'overflow-hidden rounded-lg border border-line',
          device === 'mobile' && 'mx-auto max-w-[22rem]',
        )}
      >
        <UrlBar url={story.publicUrl} />
        <div className="flex flex-col gap-6 p-6">
          <div className="relative">
            <ImagePlaceholder tone="tan" className="aspect-[16/9] rounded-lg" />
            <div className="absolute -bottom-6 left-6 flex w-[22rem] max-w-[80%] flex-col gap-2 rounded-lg bg-white p-4 shadow-float-md">
              <p className="flex items-center justify-between text-[10px] font-semibold tracking-wider">
                <span className="text-verdict-misleading uppercase">
                  {t(`stories.verdict.${story.verdict}`)}
                </span>
                <CategoryChip className="text-[10px]">
                  {story.category}
                </CategoryChip>
              </p>
              <p className="text-sm leading-5 font-bold text-text">{title}</p>
              <p className="text-[9px] tracking-wider text-text-muted uppercase">
                <b>{t('story.preview.factsVerified')}</b>{' '}
                {t('story.preview.byIverify', { date: 'October 2, 2026' })}
              </p>
            </div>
          </div>
          <div className="mt-6 flex flex-col items-center gap-3 rounded-lg bg-surface p-5 text-center text-[13px] leading-5 text-text">
            <RichText html={story.summary} className="text-[13px]" />
            <span className="flex gap-2 text-primary" aria-hidden="true">
              <AtSign className="size-4" />
              <Send className="size-4" />
              <MessageCircle className="size-4" />
              <Share2 className="size-4" />
            </span>
          </div>
          <section className="flex flex-col gap-2">
            <Underlined>{t('story.preview.statement')}</Underlined>
            <p className="text-xs leading-5 text-text">{story.claim}</p>
          </section>
          <section className="flex flex-col gap-2">
            <Underlined>{t('story.review.ratingJustification')}</Underlined>
            <RichText
              html={story.justification}
              className="text-xs leading-5"
            />
          </section>
          <section className="flex flex-col gap-2">
            <Underlined>{t('story.preview.evidenceAndLinks')}</Underlined>
            <ul className="flex flex-col gap-1 text-xs text-text">
              {story.references.map((reference) => (
                <li key={reference.id}>
                  {reference.title}
                  {reference.link && (
                    <>
                      {' — '}
                      <a href={reference.link} className="text-primary">
                        {reference.link.replace('https://', '')}
                      </a>
                    </>
                  )}
                  {reference.detail && <> — {reference.detail}</>}
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </Card>
  );
}

const Pill = ({ children }: { children: string }) => (
  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-status-published-text">
    • {children}
  </span>
);

/** How the story looks as a card in the website's fact-check listing, with what is ready. */
export function WebsiteCardPreview({ story }: { story: StoryDetail }) {
  const { t } = useTranslation();
  const title = story.headline;
  return (
    <Card className="flex flex-col gap-4">
      <CardTitle hint={t('story.preview.cardHint')}>
        {t('story.preview.cardTitle')}
      </CardTitle>
      <div className="grid grid-cols-[11rem_1fr] gap-6">
        <div className="overflow-hidden rounded-lg border border-line">
          <ImagePlaceholder tone="tan" className="aspect-[4/5]" />
          <div className="flex flex-col gap-1.5 p-3">
            <div className="flex items-center justify-between text-[9px]">
              <span className="text-primary">{story.category}</span>
              <span className="rounded bg-amber-700 px-1.5 py-0.5 font-bold text-white uppercase">
                {t(`stories.verdict.${story.verdict}`)}
              </span>
            </div>
            <p className="text-[11px] leading-4 font-bold text-text">{title}</p>
            <p className="text-[9px] text-text-subtle uppercase">OCT 2, 2026</p>
          </div>
        </div>
        <dl className="flex flex-col justify-center divide-y divide-line text-[13px]">
          {[
            [
              'cardImage',
              t('story.preview.cropsPortrait'),
              t('story.preview.ready'),
            ],
            [
              'cardTitleRow',
              t('story.preview.titleFits', { chars: title.length, lines: 2 }),
              t('story.preview.fits'),
            ],
            [
              'verdictLabel',
              t(`stories.verdict.${story.verdict}`),
              t('story.preview.set'),
            ],
          ].map(([key, detail, state]) => (
            <div
              key={key}
              className="flex items-center justify-between gap-3 py-3"
            >
              <dt>
                <span className="text-text-muted">
                  {t(`story.preview.${key}`)}
                </span>
                <span className="text-text-subtle"> · {detail}</span>
              </dt>
              <dd>
                <Pill>{state}</Pill>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </Card>
  );
}

/** How the story looks when it is shared: in a social feed, a messaging app and search results, and the checks. */
export function MetaCardPreviews({ story }: { story: StoryDetail }) {
  const { t } = useTranslation();
  const title = story.headline;
  const label = (text: string) => (
    <p className="text-[10px] font-semibold tracking-wider text-text-subtle uppercase">
      {text}
    </p>
  );
  return (
    <Card className="flex flex-col gap-5">
      <CardTitle hint={t('story.preview.metaHint')}>
        {t('story.preview.metaTitle')}
      </CardTitle>
      <div className="grid grid-cols-2 gap-5">
        <div className="flex flex-col gap-2">
          {label(t('story.preview.socialFeed'))}
          <div className="overflow-hidden rounded-lg border border-line">
            <div className="relative">
              <ImagePlaceholder className="aspect-[16/9]" />
              <span className="absolute bottom-2 left-2 inline-flex items-center gap-1.5 rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-text">
                <span className="size-1.5 rounded-full bg-warning" />
                {t(`stories.verdict.${story.verdict}`)}
              </span>
            </div>
            <div className="flex flex-col gap-1 p-3">
              <p className="text-[9px] tracking-wider text-text-subtle uppercase">
                iverify.example.org
              </p>
              <p className="text-xs leading-4 font-bold text-text">{title}</p>
              <p className="truncate text-[11px] text-text-muted">
                {t('story.preview.metaDescription')}
              </p>
            </div>
          </div>
        </div>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            {label(t('story.preview.messagingApps'))}
            <div className="flex gap-3 rounded-lg border border-line p-2">
              <ImagePlaceholder
                className="size-16 shrink-0 rounded"
                icon={false}
              />
              <div className="flex min-w-0 flex-col gap-0.5 text-[11px]">
                <b className="line-clamp-2 text-text">{title}</b>
                <span className="line-clamp-2 text-text-muted">
                  {t('story.preview.metaDescription')}
                </span>
                <span className="text-text-subtle">iverify.example.org</span>
              </div>
            </div>
          </div>
          <div className="flex flex-col gap-1">
            {label(t('story.preview.searchResults'))}
            <p className="text-[11px] text-text-muted">
              iverify.example.org › fact-checks › flooding-video
            </p>
            <p className="text-sm font-medium text-primary">
              {title.split(' flooding')[0]}
            </p>
            <p className="line-clamp-2 text-[11px] text-text-muted">
              2 Oct 2026 — {t('story.preview.metaDescription')}
            </p>
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-3 border-t border-line pt-4">
        <h4 className="text-sm font-semibold text-text">
          {t('story.preview.sharingChecks')}
        </h4>
        <dl className="flex flex-col gap-3 text-[13px]">
          {[
            [
              t('story.preview.titleLength', { chars: title.length }),
              t('story.preview.fits'),
            ],
            [
              t('story.preview.descriptionLength', { chars: 154 }),
              t('story.preview.fits'),
            ],
            [
              t('story.preview.shareImage', { size: '1200 × 675 px' }),
              t('story.preview.ready'),
            ],
            [t('story.preview.altPresent'), t('story.preview.ready')],
          ].map(([text, state]) => (
            <div key={text} className="flex items-center justify-between">
              <dt className="text-text-muted">{text}</dt>
              <dd>
                <Pill>{state}</Pill>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </Card>
  );
}

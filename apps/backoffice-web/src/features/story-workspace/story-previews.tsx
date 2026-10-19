import {
  AtSign,
  ExternalLink,
  Lock,
  MessageCircle,
  Send,
  Share2,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { CategoryChip } from '../../components/badge';
import { Card, CardEyebrow, CardTitle } from '../../components/card';
import { cx } from '../../components/cx';
import { ImagePlaceholder } from '../../components/image-placeholder';
import { RichText } from '../../components/rich-text';
import { VerdictIcon, type VerdictInfo } from '../../components/verdict-badge';
import { formatDateTime } from '../../lib/format';

/** What the previews show of a story: its texts, its verdict and picture, and who wrote and reviewed it. */
export interface PreviewData {
  title: string;
  claim: string;
  summaryHtml: string;
  justificationHtml: string;
  evidenceHtml: string;
  verdict?: VerdictInfo;
  category?: string;
  author?: string;
  reviewer?: string;
  date: string;
  url?: string | null;
  imageSrc: string | null;
  verdictText?: string;
}

const plain = (html: string): string =>
  html
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const UrlBar = ({ url }: { url?: string | null }) => {
  const { t } = useTranslation();
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line bg-surface px-4 py-2.5 text-xs text-text-muted">
      <span className="flex items-center gap-2">
        <Lock aria-hidden="true" className="size-3" />
        {url
          ? url.replace(/^https?:\/\//, '')
          : t('story.preview.notPublished')}
      </span>
      {url && (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-primary"
        >
          {t('story.preview.openNewTab')}
          <ExternalLink aria-hidden="true" className="size-3" />
        </a>
      )}
    </div>
  );
};

/** The picture of the story, or the grey stripes where it will be. */
function Picture({
  src,
  className,
  tone = 'grey',
}: {
  src: string | null;
  className?: string;
  tone?: 'grey' | 'tan';
}) {
  return src ? (
    <img src={src} alt="" className={cx('object-cover', className)} />
  ) : (
    <ImagePlaceholder tone={tone} className={className} />
  );
}

/** The heading of a section of the report, with its short underline. */
const Underlined = ({ children }: { children: string }) => (
  <h4 className="inline-block border-b-2 border-slate-300 pb-0.5 text-xs font-semibold tracking-wider text-text uppercase">
    {children}
  </h4>
);

/** Step 3: the report as readers will see it, so the editor can read it before approving. */
export function ReportPreview({ data }: { data: PreviewData }) {
  const { t, i18n } = useTranslation();
  return (
    <Card className="flex flex-col gap-4">
      <CardEyebrow>{t('story.review.preview')}</CardEyebrow>
      <div className="overflow-hidden rounded-lg border border-line">
        <UrlBar url={data.url} />
        <div className="flex flex-col gap-5 p-5">
          <p className="flex items-center gap-2 text-xs text-text-muted">
            {data.category && <CategoryChip>{data.category}</CategoryChip>}
            {t('story.review.factCheckDate', {
              date: formatDateTime(data.date, i18n.resolvedLanguage ?? 'en'),
            })}
          </p>
          <h3 className="text-2xl leading-8 font-bold tracking-tight text-ink-soft">
            {data.title}
          </h3>
          {data.author && (
            <p className="text-[13px] text-text-muted">
              {data.reviewer
                ? t('story.review.byReviewedBy', {
                    author: data.author,
                    reviewer: data.reviewer,
                  })
                : t('story.review.by', { author: data.author })}
            </p>
          )}
          <Picture
            src={data.imageSrc}
            className="aspect-[16/9] w-full rounded-lg border border-line"
          />
          <div className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 text-[13px]">
            <div>
              <p className="text-[11px] font-semibold tracking-wider text-text-muted uppercase">
                {t('story.review.claim')}
              </p>
              <p className="text-text">{data.claim}</p>
            </div>
            <div className="border-t border-line pt-3">
              <p className="text-[11px] font-semibold tracking-wider text-text-muted uppercase">
                {t('story.review.verdict')}
              </p>
              {data.verdict ? (
                <p className="flex items-center gap-2 text-text">
                  <VerdictIcon verdict={data.verdict} />
                  <b>{data.verdict.name}</b>
                  {data.verdictText && (
                    <span className="text-text-muted">
                      — {data.verdictText}
                    </span>
                  )}
                </p>
              ) : (
                <p className="text-text-muted">{t('stories.notRated')}</p>
              )}
            </div>
          </div>
          {data.summaryHtml && (
            <div className="flex flex-col gap-1">
              <h4 className="text-sm font-semibold text-text">
                {t('story.writing.summary')}
              </h4>
              <RichText html={data.summaryHtml} />
            </div>
          )}
          <div className="flex flex-col gap-1">
            <h4 className="text-sm font-semibold text-text">
              {t('story.review.ratingJustification')}
            </h4>
            <RichText html={data.justificationHtml} />
          </div>
          {plain(data.evidenceHtml) && (
            <div className="flex flex-col gap-1">
              <h4 className="text-sm font-semibold text-text">
                {t('story.review.evidenceAndReference')}
              </h4>
              <RichText html={data.evidenceHtml} className="text-xs" />
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}

/** Step 4: the article as it will appear on the website, in a desktop or a mobile frame. */
export function StoryPreview({
  data,
  action,
}: {
  data: PreviewData;
  action?: ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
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
        <UrlBar url={data.url} />
        <div className="flex flex-col gap-6 p-6">
          <div className="relative">
            <Picture
              src={data.imageSrc}
              tone="tan"
              className="aspect-[16/9] w-full rounded-lg"
            />
            <div className="absolute -bottom-6 left-6 flex w-[22rem] max-w-[80%] flex-col gap-2 rounded-lg bg-white p-4 shadow-float-md">
              <p className="flex items-center justify-between text-[10px] font-semibold tracking-wider">
                <span
                  className="uppercase"
                  style={{ color: data.verdict?.colour }}
                >
                  {data.verdict?.name}
                </span>
                {data.category && (
                  <CategoryChip className="text-[10px]">
                    {data.category}
                  </CategoryChip>
                )}
              </p>
              <p className="text-sm leading-5 font-bold text-text">
                {data.title}
              </p>
              <p className="text-[9px] tracking-wider text-text-muted uppercase">
                <b>{t('story.preview.factsVerified')}</b>{' '}
                {t('story.preview.byIverify', {
                  date: formatDateTime(
                    data.date,
                    i18n.resolvedLanguage ?? 'en',
                  ),
                })}
              </p>
            </div>
          </div>
          {data.summaryHtml && (
            <div className="mt-6 flex flex-col items-center gap-3 rounded-lg bg-surface p-5 text-center text-[13px] leading-5 text-text">
              <RichText html={data.summaryHtml} className="text-[13px]" />
              <span className="flex gap-2 text-primary" aria-hidden="true">
                <AtSign className="size-4" />
                <Send className="size-4" />
                <MessageCircle className="size-4" />
                <Share2 className="size-4" />
              </span>
            </div>
          )}
          <section className="flex flex-col gap-2">
            <Underlined>{t('story.preview.statement')}</Underlined>
            <p className="text-xs leading-5 text-text">{data.claim}</p>
          </section>
          <section className="flex flex-col gap-2">
            <Underlined>{t('story.review.ratingJustification')}</Underlined>
            <RichText
              html={data.justificationHtml}
              className="text-xs leading-5"
            />
          </section>
          {plain(data.evidenceHtml) && (
            <section className="flex flex-col gap-2">
              <Underlined>{t('story.preview.evidenceAndLinks')}</Underlined>
              <RichText
                html={data.evidenceHtml}
                className="text-xs leading-5"
              />
            </section>
          )}
        </div>
      </div>
    </Card>
  );
}

const Pill = ({
  children,
  tone = 'ok',
}: {
  children: string;
  tone?: 'ok' | 'warn';
}) => (
  <span
    className={cx(
      'rounded-full border px-2.5 py-0.5 text-[11px] font-medium',
      tone === 'ok'
        ? 'border-emerald-200 bg-emerald-50 text-status-published-text'
        : 'border-amber-200 bg-amber-50 text-amber-700',
    )}
  >
    • {children}
  </span>
);

// What a headline and a description can be before a card or a share cuts them short
const TITLE_FITS = 100;
const DESCRIPTION_FITS = 160;

/** How the story looks as a card in the website's fact-check listing, with what is ready. */
export function WebsiteCardPreview({ data }: { data: PreviewData }) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const rows = [
    {
      key: 'cardImage',
      detail: data.imageSrc
        ? t('story.preview.cropsPortrait')
        : t('story.preview.defaultImage'),
      ok: !!data.imageSrc,
      ready: t('story.preview.ready'),
      notReady: t('story.preview.defaultShown'),
    },
    {
      key: 'cardTitleRow',
      detail: t('story.preview.titleChars', { chars: data.title.length }),
      ok: data.title.length <= TITLE_FITS,
      ready: t('story.preview.fits'),
      notReady: t('story.preview.long'),
    },
    {
      key: 'verdictLabel',
      detail: data.verdict?.name ?? t('stories.notRated'),
      ok: !!data.verdict,
      ready: t('story.preview.set'),
      notReady: t('story.preview.notSet'),
    },
  ];
  return (
    <Card className="flex flex-col gap-4">
      <CardTitle hint={t('story.preview.cardHint')}>
        {t('story.preview.cardTitle')}
      </CardTitle>
      <div className="grid grid-cols-[11rem_1fr] gap-6">
        <div className="overflow-hidden rounded-lg border border-line">
          <Picture
            src={data.imageSrc}
            tone="tan"
            className="aspect-[4/5] w-full"
          />
          <div className="flex flex-col gap-1.5 p-3">
            <div className="flex items-center justify-between text-[9px]">
              <span className="text-primary">{data.category}</span>
              {data.verdict && (
                <span
                  className="rounded px-1.5 py-0.5 font-bold text-white uppercase"
                  style={{ backgroundColor: data.verdict.colour }}
                >
                  {data.verdict.name}
                </span>
              )}
            </div>
            <p className="text-[11px] leading-4 font-bold text-text">
              {data.title}
            </p>
            <p className="text-[9px] text-text-subtle uppercase">
              {new Intl.DateTimeFormat(language, {
                dateStyle: 'medium',
              }).format(new Date(data.date))}
            </p>
          </div>
        </div>
        <dl className="flex flex-col justify-center divide-y divide-line text-[13px]">
          {rows.map((row) => (
            <div
              key={row.key}
              className="flex items-center justify-between gap-3 py-3"
            >
              <dt>
                <span className="text-text-muted">
                  {t(`story.preview.${row.key}`)}
                </span>
                <span className="text-text-subtle"> · {row.detail}</span>
              </dt>
              <dd>
                <Pill tone={row.ok ? 'ok' : 'warn'}>
                  {row.ok ? row.ready : row.notReady}
                </Pill>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </Card>
  );
}

/** How the story looks when it is shared: in a social feed, a messaging app and search results, and the checks. */
export function MetaCardPreviews({ data }: { data: PreviewData }) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const description = plain(data.summaryHtml || data.justificationHtml).slice(
    0,
    DESCRIPTION_FITS * 2,
  );
  const host = data.url ? new URL(data.url).host : '';
  const label = (text: string) => (
    <p className="text-[10px] font-semibold tracking-wider text-text-subtle uppercase">
      {text}
    </p>
  );
  const checks: [string, boolean][] = [
    [
      t('story.preview.titleLength', { chars: data.title.length }),
      data.title.length <= TITLE_FITS,
    ],
    [
      t('story.preview.descriptionLength', { chars: description.length }),
      description.length <= DESCRIPTION_FITS,
    ],
    [t('story.preview.shareImage'), !!data.imageSrc],
  ];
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
              <Picture src={data.imageSrc} className="aspect-[16/9] w-full" />
              {data.verdict && (
                <span className="absolute bottom-2 left-2 inline-flex items-center gap-1.5 rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-text">
                  <span
                    className="size-1.5 rounded-full"
                    style={{ backgroundColor: data.verdict.colour }}
                  />
                  {data.verdict.name}
                </span>
              )}
            </div>
            <div className="flex flex-col gap-1 p-3">
              <p className="text-[9px] tracking-wider text-text-subtle uppercase">
                {host}
              </p>
              <p className="text-xs leading-4 font-bold text-text">
                {data.title}
              </p>
              <p className="truncate text-[11px] text-text-muted">
                {description}
              </p>
            </div>
          </div>
        </div>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            {label(t('story.preview.messagingApps'))}
            <div className="flex gap-3 rounded-lg border border-line p-2">
              <Picture
                src={data.imageSrc}
                className="size-16 shrink-0 rounded"
              />
              <div className="flex min-w-0 flex-col gap-0.5 text-[11px]">
                <b className="line-clamp-2 text-text">{data.title}</b>
                <span className="line-clamp-2 text-text-muted">
                  {description}
                </span>
                <span className="text-text-subtle">{host}</span>
              </div>
            </div>
          </div>
          <div className="flex flex-col gap-1">
            {label(t('story.preview.searchResults'))}
            <p className="text-sm font-medium text-primary">{data.title}</p>
            <p className="line-clamp-2 text-[11px] text-text-muted">
              {new Intl.DateTimeFormat(language, {
                dateStyle: 'medium',
              }).format(new Date(data.date))}{' '}
              — {description}
            </p>
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-3 border-t border-line pt-4">
        <h4 className="text-sm font-semibold text-text">
          {t('story.preview.sharingChecks')}
        </h4>
        <dl className="flex flex-col gap-3 text-[13px]">
          {checks.map(([text, ok]) => (
            <div key={text} className="flex items-center justify-between">
              <dt className="text-text-muted">{text}</dt>
              <dd>
                <Pill tone={ok ? 'ok' : 'warn'}>
                  {ok ? t('story.preview.fits') : t('story.preview.check')}
                </Pill>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </Card>
  );
}

import { Info } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useChannelLabel } from '../intake/use-channel-label';
import { Card, CardEyebrow, DetailList } from '../../components/card';
import { formatDateTime } from '../../lib/format';
import { MediaTile } from '../../components/media-tile';
import type { Story } from './story-api';
import type { StoryFacts } from './story-facts';

/** The two columns every step is laid out in: the work on the left, the side cards on the right. */
export function StepGrid({
  main,
  aside,
  asideWidth = '20rem',
}: {
  main: ReactNode;
  aside: ReactNode;
  /** The post-publish page has a narrower side column than the working steps */
  asideWidth?: string;
}) {
  return (
    <div
      className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_var(--aside)]"
      style={{ '--aside': asideWidth } as React.CSSProperties}
    >
      <div className="flex min-w-0 flex-col gap-6">{main}</div>
      <aside className="flex flex-col gap-6">{aside}</aside>
    </div>
  );
}

/** Says why a step cannot be changed: where the story is in its workflow, and how to get it back. */
export function LockedNotice({
  reason,
}: {
  reason: 'review' | 'final' | 'published' | 'unpublished' | null;
}) {
  const { t } = useTranslation();
  if (!reason) return null;
  return (
    <p
      role="status"
      className="flex items-start gap-3 rounded-xl border border-line bg-surface p-4 text-sm leading-6 text-text"
    >
      <Info
        aria-hidden="true"
        className="mt-1 size-4 shrink-0 text-text-muted"
      />
      {t(`story.locked.${reason}`)}
    </p>
  );
}

/** The step's own heading and the line that says what to do in it. */
export function StepIntro({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      <h2 className="text-lg font-semibold text-ink-soft">{title}</h2>
      <p className="text-sm leading-5 text-text-muted">{children}</p>
    </div>
  );
}

/** The bar of buttons at the foot of a step: back and save on the left, the way forward on the right. */
export function StepFooter({
  left,
  right,
}: {
  left: ReactNode;
  right: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 pt-2">
      <div className="flex flex-wrap items-center gap-3">{left}</div>
      <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
        {right}
      </div>
    </div>
  );
}

const KINDS = ['image', 'video', 'audio', 'document', 'file'];

/** The right-hand card of the first step: the request as it came in, and where it came from. */
export function OriginalClaimCard({
  story,
  facts,
}: {
  story: Story;
  facts: StoryFacts;
}) {
  const { t, i18n } = useTranslation();
  const channelLabel = useChannelLabel();
  const language = i18n.resolvedLanguage ?? 'en';
  const first = story.intakes[0];
  // The files that came with it, each once
  const files = [
    ...new Set(story.intakes.flatMap((intake) => intake.attachmentUrls)),
  ];
  // What the request came with: the kinds of its files, and a link if it had one
  const received = [
    ...new Set(
      story.intakes.flatMap((intake) =>
        intake.attachmentKinds.map((kind) =>
          t(`story.research.mediaKind.${KINDS.includes(kind) ? kind : 'file'}`),
        ),
      ),
    ),
    ...(story.intakes.some((intake) => intake.url)
      ? [t('story.research.mediaKind.link')]
      : []),
  ];
  return (
    <Card className="flex flex-col gap-5">
      <CardEyebrow>{t('story.research.original')}</CardEyebrow>
      <p className="text-[13px] leading-5 text-text">{story.description}</p>
      {story.intakes.some((intake) => intake.url) && (
        <ul className="flex flex-col gap-2 text-xs">
          {story.intakes
            .filter((intake) => intake.url)
            .map((intake) => (
              <li key={intake.id} className="truncate">
                <a
                  href={intake.url ?? undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary hover:underline"
                >
                  {intake.url}
                </a>
              </li>
            ))}
        </ul>
      )}
      {files.map((address) => (
        <MediaTile key={address} address={address} />
      ))}
      <DetailList
        items={[
          ...(first
            ? [
                {
                  label: t('story.research.intakeId'),
                  value: story.intakes.map((i) => i.intakeId).join(', '),
                },
                {
                  label: t('story.research.tipline'),
                  value: channelLabel(first.channel),
                },
                {
                  label: t('story.research.media'),
                  value:
                    received.join(', ') || t('story.research.mediaKind.text'),
                },
                {
                  label: t('story.research.received'),
                  value: formatDateTime(first.receivedAt, language),
                },
              ]
            : []),
          ...(facts.admittedBy
            ? [
                {
                  label: t('story.research.admittedBy'),
                  value: facts.admittedBy,
                },
              ]
            : []),
        ]}
      />
    </Card>
  );
}

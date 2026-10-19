import { Play, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, CardEyebrow, DetailList } from '../../components/card';
import { Chip } from '../../components/badge';
import type { Reference, StoryDetail } from '../../mocks/data';

/** The two columns every step is laid out in: the work on the left, the side cards on the right. */
export function StepGrid({
  main,
  aside,
}: {
  main: ReactNode;
  aside: ReactNode;
}) {
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex min-w-0 flex-col gap-6">{main}</div>
      <aside className="flex flex-col gap-6">{aside}</aside>
    </div>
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
      <p className="max-w-3xl text-sm leading-5 text-text-muted">{children}</p>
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
    <div className="flex items-center justify-between gap-4 pt-2">
      <div className="flex items-center gap-3">{left}</div>
      <div className="flex items-center gap-4">{right}</div>
    </div>
  );
}

/** The right-hand card of the first step: the request as it came in, its attachment and where it came from. */
export function OriginalClaimCard({ story }: { story: StoryDetail }) {
  const { t } = useTranslation();
  return (
    <Card className="flex flex-col gap-5">
      <CardEyebrow>{t('story.research.original')}</CardEyebrow>
      <p className="text-[13px] leading-5 text-text">{story.requestText}</p>
      <div className="flex items-center gap-3 rounded-lg border border-line p-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded bg-surface text-text-muted">
          <Play aria-hidden="true" className="size-4 fill-current" />
        </span>
        <div className="flex min-w-0 flex-col text-xs">
          <a
            href="#media"
            className="truncate text-sm font-medium text-primary"
          >
            {story.media.fileName}
          </a>
          <span className="text-text-subtle">
            {t('story.research.video', { length: story.media.duration })}
          </span>
        </div>
      </div>
      <DetailList
        items={[
          { label: t('story.research.intakeId'), value: story.intakeId },
          { label: t('story.research.tipline'), value: story.tipline },
          { label: t('story.research.received'), value: story.received },
          { label: t('story.research.admittedBy'), value: story.admittedBy },
        ]}
      />
    </Card>
  );
}

/** The evidence and references of a story, each with its number (to cite it in the report), its type and its notes. */
export function ReferenceList({
  references,
  numbered = false,
  onRemove,
}: {
  references: Reference[];
  /** Shows [1], [2] before each, as in the report step */
  numbered?: boolean;
  onRemove?: (reference: Reference) => void;
}) {
  const { t } = useTranslation();
  return (
    <ul className="flex flex-col">
      {references.map((reference, index) => (
        <li
          key={reference.id}
          className="flex items-start justify-between gap-4 border-t border-line py-4 first:border-t-0"
        >
          <div className="flex min-w-0 flex-col gap-1 text-[13px]">
            <div className="flex flex-wrap items-center gap-2">
              {numbered && (
                <b className="font-medium text-primary">[{index + 1}]</b>
              )}
              <b className="font-semibold text-text">{reference.title}</b>
              <Chip>{t(`reference.types.${reference.type}`)}</Chip>
            </div>
            {reference.link && (
              <a
                href={reference.link}
                target="_blank"
                rel="noreferrer"
                className="truncate text-primary hover:underline"
              >
                {reference.link}
              </a>
            )}
            {reference.detail && (
              <span className="text-text-muted">{reference.detail}</span>
            )}
            <span className="text-text-muted">{reference.notes}</span>
          </div>
          {onRemove && (
            <button
              type="button"
              aria-label={t('reference.remove', { title: reference.title })}
              onClick={() => onRemove(reference)}
              className="shrink-0 rounded p-1 text-slate-400 hover:bg-surface hover:text-danger"
            >
              <Trash2 aria-hidden="true" className="size-4" />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

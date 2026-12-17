import { ImageDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/button';
import { Dialog } from '../../components/dialog';
import { FormField } from '../../components/form-field';
import { RadioCards } from '../../components/radio-cards';
import { Spinner } from '../../components/spinner';
import { Textarea } from '../../components/text-field';
import { richTextToText } from '../../lib/clean-html';
import { formatDate } from '../../lib/format';
import { CARD_SIZES, drawShareCard, type CardSize } from './share-card';
import { logoMarkup } from './share-card-logo';

const loadImage = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('The picture could not be read'));
    image.src = src;
  });

const logoPicture = async (): Promise<HTMLImageElement> =>
  loadImage(
    `data:image/svg+xml;charset=utf-8,${encodeURIComponent(await logoMarkup())}`,
  );

/**
 * The letters have to be loaded before they are drawn, or the card would be set in another face. The font comes in
 * pieces by alphabet (Latin, Latin Extended for ŵ, Cyrillic...), and only the pieces for the characters asked about
 * are fetched, so the text of the card is given.
 */
async function loadFonts(text: string): Promise<void> {
  if (!document.fonts?.load) return;
  await Promise.all(
    [400, 500, 700, 800].map((weight) =>
      document.fonts.load(`${weight} 32px "Inter Variable"`, text),
    ),
  ).catch(() => undefined);
}

/** How long the card waits for the story's picture before it is made without it */
const PICTURE_WAIT_MS = 8000;

export interface ShareCardStory {
  storyId: string;
  /** The address of the story's picture, when it has one */
  imageUrl?: string | null;
  title: string;
  claim: string;
  /** The summary, as written in the editor */
  subtitle: string;
}

/**
 * The share card of a published story: a picture to post on social media with the verdict, the headline, the claim and
 * what was found. The person sees it, chooses a size, may shorten "What we found" (it starts as the story's summary and
 * is not saved) and downloads it as a PNG.
 */
export function ShareCardDialog(props: {
  open: boolean;
  onClose: () => void;
  story: ShareCardStory;
  verdict: { name: string; colour: string } | null;
  /** The story's picture, as a local address (it is fetched with the sign-in) */
  pictureSrc: string | null;
  /** The address of the published story */
  url: string;
  publishedAt: string | null;
}) {
  // Rendered only while open, so that every time starts again from the summary and the square size
  return props.open ? <Card {...props} /> : null;
}

function Card({
  onClose,
  story,
  verdict,
  pictureSrc,
  url,
  publishedAt,
}: Parameters<typeof ShareCardDialog>[0]) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState<CardSize>('square');
  // The summary is HTML from the editor; one imported from an older system may be plain text, which is kept as it is
  const [finding, setFinding] = useState(() =>
    /^\s*</.test(story.subtitle)
      ? richTextToText(story.subtitle)
      : story.subtitle.trim(),
  );
  const [assets, setAssets] = useState<{
    picture: HTMLImageElement | null;
    logo: HTMLImageElement | null;
  } | null>(null);
  const [failed, setFailed] = useState(false);

  // The pictures are loaded once. A story's picture is fetched with the sign-in, and may still be on its way when the
  // window opens: the card waits for it a while rather than be made without it.
  useEffect(() => {
    let current = true;
    const load = async () => {
      try {
        const [picture, logo] = await Promise.all([
          // A story without a picture, or one that cannot be read, still gets a card
          pictureSrc ? loadImage(pictureSrc).catch(() => null) : null,
          logoPicture().catch(() => null),
        ]);
        if (current) setAssets({ picture, logo });
      } catch {
        if (current) setFailed(true);
      }
    };
    if (story.imageUrl && !pictureSrc) {
      const giveUp = setTimeout(() => void load(), PICTURE_WAIT_MS);
      return () => {
        current = false;
        clearTimeout(giveUp);
      };
    }
    void load();
    return () => {
      current = false;
    };
  }, [pictureSrc, story.imageUrl]);

  const site = (() => {
    try {
      return new URL(url).host;
    } catch {
      return url;
    }
  })();
  const shown = {
    size,
    headline: story.title,
    claim: story.claim,
    finding,
    verdict: verdict ?? { name: t('stories.notRated'), colour: '#64748b' },
    labels: {
      claim: t('story.published.card.claimLabel'),
      finding: t('story.published.card.findingLabel'),
    },
    site,
    dateLine: publishedAt
      ? t('story.published.card.checked', {
          date: formatDate(publishedAt, language),
        })
      : '',
    language,
  };

  // Drawn again whenever what is on it changes, once the letters it needs are there
  useEffect(() => {
    if (!assets || !canvas.current) return;
    let current = true;
    const everything = [
      shown.headline,
      shown.claim,
      shown.finding,
      shown.verdict.name,
      shown.labels.claim,
      shown.labels.finding,
      shown.site,
      shown.dateLine,
    ].join(' ');
    void loadFonts(everything)
      .then(() => {
        if (current && canvas.current) {
          drawShareCard(canvas.current, { ...shown, ...assets });
        }
      })
      // A card that could not be drawn must not be offered for download as an empty picture
      .catch(() => current && setFailed(true));
    return () => {
      current = false;
    };
    // `shown` is made from the values listed here
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    assets,
    size,
    finding,
    story.title,
    story.claim,
    verdict?.name,
    verdict?.colour,
    language,
    publishedAt,
    url,
  ]);

  const download = () => {
    canvas.current?.toBlob((blob) => {
      if (!blob) {
        setFailed(true);
        return;
      }
      const address = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = address;
      link.download = `${story.storyId}-${size}.png`;
      document.body.append(link);
      link.click();
      link.remove();
      // After the download has started
      setTimeout(() => URL.revokeObjectURL(address), 10_000);
    }, 'image/png');
  };

  const { width, height } = CARD_SIZES[size];
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      size="xl"
      title={t('story.published.card.title')}
      icon={<ImageDown />}
      description={t('story.published.card.hint')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.close')}
          </Button>
          <Button disabled={!assets || failed} onClick={download}>
            {t('story.published.card.download')}
          </Button>
        </>
      }
    >
      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-5">
          {/* The window's description says the same to a screen reader */}
          <p aria-hidden="true" className="text-[13px] text-text-muted">
            {t('story.published.card.hint')}
          </p>
          <RadioCards
            label={t('story.published.card.size')}
            value={size}
            onValueChange={(value) => setSize(value as CardSize)}
            options={[
              {
                value: 'square',
                label: t('story.published.card.square'),
                description: t('story.published.card.squareHint'),
              },
              {
                value: 'tall',
                label: t('story.published.card.tall'),
                description: t('story.published.card.tallHint'),
              },
            ]}
          />
          <FormField
            label={t('story.published.card.findingLabel')}
            hint={t('story.published.card.findingHint')}
          >
            {(control) => (
              <Textarea
                {...control}
                rows={6}
                value={finding}
                onChange={(event) => setFinding(event.target.value)}
              />
            )}
          </FormField>
        </div>
        <div className="flex flex-col items-center gap-2">
          {failed ? (
            <p role="alert" className="text-sm text-danger">
              {t('story.published.card.failed')}
            </p>
          ) : !assets ? (
            <div className="flex items-center gap-2 text-sm text-text-muted">
              <Spinner /> {t('story.published.card.preparing')}
            </div>
          ) : null}
          <canvas
            ref={canvas}
            role="img"
            aria-label={`${t('story.published.card.preview')}: ${story.title}, ${shown.verdict.name}`}
            width={width}
            height={height}
            className={`h-auto w-full rounded-lg border border-line shadow-xs ${
              size === 'tall' ? 'max-w-[260px]' : 'max-w-[400px]'
            } ${assets ? '' : 'hidden'}`}
          />
        </div>
      </div>
    </Dialog>
  );
}

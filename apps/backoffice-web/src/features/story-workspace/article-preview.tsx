import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Logo } from '../../components/logo';
import { cx } from '../../components/cx';
import { cleanRichHtml, plainText } from '../../lib/clean-html';
import type { PreviewData } from './story-previews';
import { SOCIAL_ICONS } from './social-icons';

export type Device = 'desktop' | 'mobile';

/** The width the page is drawn at: a browser window, and a phone (where the theme's rules for up to 500 px apply). */
const PAGE_WIDTH: Record<Device, number> = { desktop: 1280, mobile: 390 };

/**
 * The words the theme prints on the page. They are the template's own (`iverify-article.php`), which is in English, and
 * not the language of this screen: the preview shows the page as readers will see it.
 */
const PAGE_TEXT = {
  verifiedBy: 'VERIFIED BY THE IVERIFY SYSTEM',
  social:
    'Your voice matters! Follow us on social media and amplify accurate information by sharing iVerify with your friends and family',
  claim: 'CLAIM',
  verdict: 'VERDICT AND VERIFICATION PROCESS',
  evidence: 'EVIDENCE AND REFERENCES',
};

/**
 * The classes the theme colours a verdict by. It knows the name of a verdict, in English, Spanish and French, and a verdict
 * with another name keeps the page's text colour: so does the page.
 */
const STATUS_CLASSES: Record<string, string> = {
  true: 'true',
  verdadero: 'true',
  vrai: 'true',
  'half-true': 'half-true',
  'a-moitié-vrai': 'half-true',
  'à-moitié-vrai': 'half-true',
  unproven: 'unproven',
  'non-prouvé': 'unproven',
  'no-comprobado': 'unproven',
  misleading: 'misleading',
  engañoso: 'misleading',
  erroné: 'misleading',
  false: 'false',
  falso: 'false',
  faux: 'false',
  harmful: 'harmful',
  tóxico: 'harmful',
  'discurso-de-odio': 'harmful',
  'discours-de-haine': 'harmful',
};

const statusClass = (name: string | undefined): string =>
  STATUS_CLASSES[(name ?? '').trim().toLowerCase().replace(/\s+/g, '-')] ?? '';

/** One content of a page: the HTML of the report as the theme prints it, inside its wrapper. */
const Wrapper = ({ html }: { html: string }) => (
  <div
    className="article-content-wrapper"
    dangerouslySetInnerHTML={{ __html: cleanRichHtml(html) }}
  />
);

/**
 * The article page of the website with the story's texts in it: the picture and the card that floats over it, the summary,
 * the share links, the claim, the verdict and the evidence. Its sizes are the theme's own (see article-preview.css).
 */
export function ArticlePage({
  data,
  device,
}: {
  data: PreviewData;
  device: Device;
}) {
  const date = new Intl.DateTimeFormat('en-US', { dateStyle: 'long' }).format(
    new Date(data.date),
  );
  const summary = plainText(data.summaryHtml);
  return (
    <div
      className={cx('article-preview', device === 'mobile' && 'is-mobile')}
      style={{ width: PAGE_WIDTH[device] }}
    >
      <article>
        <header className="article-header">
          {data.imageSrc ? (
            <img className="article-thumbnail" src={data.imageSrc} alt="" />
          ) : (
            <div className="article-thumbnail">
              <Logo className="no-picture [&_*]:fill-white!" />
            </div>
          )}
          <div className="title-card">
            <div className="article-categories">
              <p
                className={cx(
                  'article-status',
                  statusClass(data.verdict?.name),
                )}
              >
                {data.verdict?.name}
              </p>
              {data.category && (
                <p className="article-category">{data.category}</p>
              )}
            </div>
            {/* Not a heading: the screen already has its own title */}
            <p className="article-title">{data.title}</p>
            <div className="article-info">
              <p className="article-author">{PAGE_TEXT.verifiedBy}</p>
              <p className="article-date">{date}</p>
            </div>
          </div>
        </header>

        <div className="article-section boxed">
          <h2>{summary}</h2>
        </div>
        <div className="article-section boxed social">
          <p>{PAGE_TEXT.social}</p>
          <div className="social-links">
            {SOCIAL_ICONS.map((icon) => (
              <a key={icon.name} aria-hidden="true">
                {icon.svg}
              </a>
            ))}
          </div>
        </div>

        <div className="article-section">
          <h3>{PAGE_TEXT.claim}</h3>
          <p>{data.claim}</p>
        </div>
        <div className="article-section">
          <h3>{PAGE_TEXT.verdict}</h3>
          <Wrapper html={data.justificationHtml} />
        </div>
        {plainText(data.evidenceHtml) && (
          <div className="article-section">
            <h3>{PAGE_TEXT.evidence}</h3>
            <Wrapper html={data.evidenceHtml} />
          </div>
        )}
      </article>
    </div>
  );
}

/**
 * Shows a page at its own width and scales it down to the room there is, so the sizes, the line breaks and the alignment are the
 * page's. A phone is as wide as a phone at most and sits in the middle. The browser's own observer says how much room there is
 * and how tall the page ends up.
 */
export function ScaledPage({
  device,
  children,
}: {
  device: Device;
  children: ReactNode;
}) {
  const room = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ scale: 1, height: 0 });
  const width = PAGE_WIDTH[device];

  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      if (!room.current || !page.current) return;
      const scale = Math.min(1, room.current.clientWidth / width);
      const height = Math.round(page.current.offsetHeight * scale);
      setFit((now) =>
        now.scale === scale && now.height === height ? now : { scale, height },
      );
    };
    // It reports once when it starts looking, and again whenever the room or the page changes size
    const observer = new ResizeObserver(measure);
    if (room.current) observer.observe(room.current);
    if (page.current) observer.observe(page.current);
    return () => observer.disconnect();
  }, [width]);

  return (
    <div
      ref={room}
      style={{ height: fit.height || undefined, maxWidth: width }}
      className="relative mx-auto w-full overflow-hidden"
    >
      <div
        ref={page}
        style={{
          width,
          transform: `scale(${fit.scale})`,
          transformOrigin: 'top left',
        }}
        className="pointer-events-none select-none"
      >
        {children}
      </div>
    </div>
  );
}

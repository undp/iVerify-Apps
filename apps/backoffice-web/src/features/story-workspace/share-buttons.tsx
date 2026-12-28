import { Mail, Send, Share2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { WhatsAppMark } from '../../components/brand-marks';
import { FacebookMark, XMark } from '../../components/brand-marks-share';
import { useToast } from '../../components/toast-context';
import { shareLink, type ShareTarget } from '../../lib/share-links';

const ICONS: Record<ShareTarget, { icon: ReactNode; colour: string }> = {
  facebook: {
    icon: <FacebookMark className="size-5" />,
    colour: 'text-[#1877f2]',
  },
  x: { icon: <XMark className="size-4" />, colour: 'text-black' },
  whatsapp: {
    icon: <WhatsAppMark className="size-5" />,
    colour: 'text-[#25d366]',
  },
  telegram: {
    icon: <Send aria-hidden="true" className="size-4" />,
    colour: 'text-[#26a5e4]',
  },
  email: {
    icon: <Mail aria-hidden="true" className="size-4" />,
    colour: 'text-text-muted',
  },
};

/**
 * One button per platform that opens its own share window with the published link and the post text in it, and, where
 * the browser has one (phones mostly), the device's own share sheet, which reaches the apps that have no web address
 * to share to (Instagram, TikTok, Threads...). The person confirms the post on the platform itself.
 */
export function ShareButtons({ url, text }: { url: string; text: string }) {
  const { t } = useTranslation();
  const toast = useToast();
  const native = typeof navigator !== 'undefined' && 'share' in navigator;
  const button =
    'inline-flex h-9 items-center gap-2 rounded-md border border-line-strong bg-white px-3 text-[13px] text-text hover:bg-surface';
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-[13px] font-medium text-slate-600">
        {t('story.published.shareOn')}
      </p>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(ICONS) as ShareTarget[]).map((target) => (
          <a
            key={target}
            href={shareLink(target, url, text)}
            target="_blank"
            rel="noopener noreferrer"
            className={button}
            onClick={() => {
              // Facebook takes no text with a link, so the post text goes to the clipboard for the person to paste
              if (target !== 'facebook' || !text.trim()) return;
              void navigator.clipboard
                ?.writeText(text)
                .then(() => toast.success(t('story.published.textCopied')))
                .catch(() => undefined);
            }}
          >
            <span className={ICONS[target].colour}>{ICONS[target].icon}</span>
            {t(`story.published.platforms.${target}`)}
          </a>
        ))}
        {native && (
          <button
            type="button"
            className={button}
            onClick={() =>
              void navigator.share({ url, text }).catch(() => undefined)
            }
          >
            <Share2 aria-hidden="true" className="size-4 text-primary" />
            {t('story.published.platforms.more')}
          </button>
        )}
      </div>
      <p className="text-xs text-text-muted">
        {t('story.published.shareOnHint')}
      </p>
    </div>
  );
}

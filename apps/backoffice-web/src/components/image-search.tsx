import { Download, ExternalLink, ImageUpscale } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SEARCH_TOOLS, type SearchTool } from '../lib/image-search';
import { Button } from './button';
import { Dialog } from './dialog';

const linkClass = 'text-primary hover:underline';
const actionClass =
  'inline-flex h-9 items-center justify-center gap-2 rounded-md px-4 text-sm font-medium';

/**
 * "Search this image" under an image that came with a claim. An image on the web (`address`) opens in the chosen tool. A
 * private one (`file`, its local copy) is never sent from here: a window says so, and offers to download it and to open
 * the tool's upload page.
 */
export function ImageSearch({
  address,
  file,
}: {
  address?: string;
  file?: { url: string; type: string };
}) {
  const { t } = useTranslation();
  const [chosen, setChosen] = useState<SearchTool | null>(null);
  const ending = file?.type.split('/')[1]?.replace('jpeg', 'jpg') ?? 'jpg';

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
      <span className="text-text-muted">{t('imageSearch.label')}</span>
      {SEARCH_TOOLS.map((tool) =>
        file ? (
          <button
            key={tool.name}
            type="button"
            className={linkClass}
            onClick={() => setChosen(tool)}
          >
            {tool.name}
          </button>
        ) : (
          <a
            key={tool.name}
            href={`${tool.byAddress}${encodeURIComponent(address ?? '')}`}
            target="_blank"
            rel="noopener noreferrer"
            className={linkClass}
          >
            {tool.name}
          </a>
        ),
      )}
      {file && (
        <Dialog
          open={!!chosen}
          onOpenChange={(open) => !open && setChosen(null)}
          title={t('imageSearch.title', { tool: chosen?.name })}
          icon={<ImageUpscale />}
          footer={
            <Button variant="secondary" onClick={() => setChosen(null)}>
              {t('common.close')}
            </Button>
          }
        >
          <div className="flex flex-col gap-4">
            <p className="text-sm leading-6 text-text">
              {t('imageSearch.private', { tool: chosen?.name })}
            </p>
            <div className="flex flex-wrap gap-3">
              <a
                href={file.url}
                download={`claim-image.${ending}`}
                className={`${actionClass} bg-primary text-white shadow-primary hover:bg-primary-hover`}
              >
                <Download aria-hidden="true" className="size-4" />
                {t('imageSearch.download')}
              </a>
              <a
                href={chosen?.upload}
                target="_blank"
                rel="noopener noreferrer"
                className={`${actionClass} border border-line-strong bg-white text-text shadow-xs hover:bg-surface`}
              >
                <ExternalLink aria-hidden="true" className="size-4" />
                {t('imageSearch.open', { tool: chosen?.name })}
              </a>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
}

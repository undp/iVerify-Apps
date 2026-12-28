import {
  AudioLines,
  FileImage,
  FileText,
  Film,
  Plus,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useProtectedFile } from '../../api/protected-file';
import { Chip } from '../../components/badge';
import { Button } from '../../components/button';
import { Card, CardTitle } from '../../components/card';
import { AddReferenceDialog } from './add-reference-dialog';
import { useDraft } from './draft-context';
import {
  evidenceFileKind,
  formatObserved,
  formatSize,
  type EvidenceItem,
  typeOf,
} from './evidence';
import { useAddReference } from './use-add-reference';

const FILE_ICONS = {
  image: FileImage,
  video: Film,
  audio: AudioLines,
  document: FileText,
};

/**
 * The file kept with a reference: a small picture for a photo, a player for a video or a recording, and a link that opens
 * any of them (a PDF among them) in a new tab.
 */
function FileTile({ file }: { file: NonNullable<EvidenceItem['file']> }) {
  const { t } = useTranslation();
  const kept = useProtectedFile(file.url);
  const kind = evidenceFileKind(file.mimeType) ?? 'image';
  const Icon = FILE_ICONS[kind];
  return (
    <div className="mt-1 flex flex-col gap-2">
      <div className="flex items-center gap-3 text-xs text-text-muted">
        <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded border border-line bg-surface">
          {kept && kind === 'image' ? (
            <img src={kept.url} alt="" className="size-full object-cover" />
          ) : (
            <Icon aria-hidden="true" className="size-4 text-slate-400" />
          )}
        </span>
        <span className="truncate">
          {file.name} · {formatSize(file.size)}
        </span>
        {kept && (
          <a
            href={kept.url}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 text-primary hover:underline"
          >
            {t('common.preview')}
          </a>
        )}
      </div>
      {kept && kind === 'video' && (
        <video
          controls
          preload="metadata"
          src={kept.url}
          aria-label={file.name}
          className="max-h-60 w-full max-w-md rounded-md bg-black"
        />
      )}
      {kept && kind === 'audio' && (
        <audio
          controls
          preload="metadata"
          src={kept.url}
          aria-label={file.name}
          className="w-full max-w-md"
        />
      )}
    </div>
  );
}

/**
 * The references of a story, numbered as the justification cites them ([1], [2], ...): what each is, where it is,
 * what it shows. "Add reference" is at the top of the card and adds one to the list (with a file if there is one), and
 * the bin takes one off. A reference with a file is saved with the story at once, since the file can only be
 * kept with a saved reference.
 */
export function EvidenceCard() {
  const { t, i18n } = useTranslation();
  const { draft, setField, editable } = useDraft();
  const [adding, setAdding] = useState(false);
  const items = draft.evidence;
  const add = useAddReference();

  return (
    <Card className="flex flex-col gap-2">
      <CardTitle
        hint={t('story.writing.evidenceHint')}
        action={
          editable && (
            <Button
              variant="link"
              className="shrink-0 gap-1 text-sm"
              onClick={() => setAdding(true)}
            >
              <Plus aria-hidden="true" className="size-3.5" />
              {t('story.research.addReference')}
            </Button>
          )
        }
      >
        {t('story.writing.evidence')}
      </CardTitle>
      <div className="flex flex-col gap-3">
        {items.length === 0 ? (
          <p className="text-[13px] text-text-muted">
            {t('story.writing.evidenceEmpty')}
          </p>
        ) : (
          <ol
            aria-label={t('story.writing.evidence')}
            className="flex flex-col divide-y divide-line"
          >
            {items.map((item, index) => (
              <li key={item.id} className="flex items-start gap-3 py-4">
                <b className="w-7 shrink-0 text-[13px] font-semibold text-primary">
                  [{index + 1}]
                </b>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <b className="text-[14px] font-semibold text-text">
                      {item.title}
                    </b>
                    <Chip>{t(`reference.types.${typeOf(item.kind)}`)}</Chip>
                    {item.observed && (
                      <span className="text-xs text-text-muted">
                        {formatObserved(
                          item.observed,
                          i18n.resolvedLanguage ?? 'en',
                        )}
                      </span>
                    )}
                  </div>
                  {item.link && (
                    <a
                      href={item.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[13px] break-all text-primary hover:underline"
                    >
                      {item.link}
                    </a>
                  )}
                  {item.notes && (
                    <p className="text-[13px] whitespace-pre-line text-text-muted">
                      {item.notes}
                    </p>
                  )}
                  {item.file && <FileTile file={item.file} />}
                </div>
                {editable && (
                  <button
                    type="button"
                    aria-label={t('reference.remove', { title: item.title })}
                    onClick={() =>
                      setField(
                        'evidence',
                        items.filter((other) => other.id !== item.id),
                      )
                    }
                    className="shrink-0 rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-danger"
                  >
                    <Trash2 aria-hidden="true" className="size-4" />
                  </button>
                )}
              </li>
            ))}
          </ol>
        )}
        <AddReferenceDialog
          open={adding}
          onClose={() => setAdding(false)}
          onAdd={(reference) => add(reference)}
        />
      </div>
    </Card>
  );
}

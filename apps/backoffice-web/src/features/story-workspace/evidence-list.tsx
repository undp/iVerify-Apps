import { useQueryClient } from '@tanstack/react-query';
import { FileImage, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { describeError } from '../../api/errors';
import { useProtectedFile } from '../../api/protected-file';
import { Chip } from '../../components/badge';
import { Button } from '../../components/button';
import { useToast } from '../../components/toast-context';
import { AddReferenceDialog, type Reference } from './add-reference-dialog';
import { useDraft } from './draft-context';
import {
  formatSize,
  kindOf,
  newReferenceId,
  typeOf,
  type EvidenceItem,
} from './evidence';
import { uploadEvidenceFile } from './story-image';

/** The photo or video kept with a reference: a small picture for a photo, and a link to open either. */
function FileTile({ file }: { file: NonNullable<EvidenceItem['file']> }) {
  const { t } = useTranslation();
  const kept = useProtectedFile(file.url);
  return (
    <div className="mt-1 flex items-center gap-3 text-xs text-text-muted">
      <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded border border-line bg-surface">
        {kept && file.mimeType.startsWith('image/') ? (
          <img src={kept.url} alt="" className="size-full object-cover" />
        ) : (
          <FileImage aria-hidden="true" className="size-4 text-slate-400" />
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
  );
}

/**
 * The references of a story, numbered as the justification cites them ([1], [2], ...): what each is, where it is,
 * what it shows. "Add reference" adds one to the list (with a photo or video if there is one), and the bin takes one
 * off. A reference with a file is saved with the story at once, since the file can only be kept with a saved reference.
 */
export function EvidenceList() {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { story, draft, setField, editable, save } = useDraft();
  const [adding, setAdding] = useState(false);
  const items = draft.evidence;

  const add = async (reference: Reference) => {
    const id = newReferenceId();
    const item: EvidenceItem = {
      id,
      kind: kindOf(reference.type),
      title: reference.title,
      observed: reference.observed,
      link: reference.link,
      notes: reference.notes,
      file: null,
    };
    setField('evidence', [...items, item]);
    if (!reference.file) return;
    // The file goes to a saved reference: save the story with the new one in the list, then send the file
    try {
      if (!(await save(true, { evidence: [...items, item] }))) return;
      await uploadEvidenceFile(story.id, id, reference.file);
      await queryClient.invalidateQueries({ queryKey: ['story'] });
    } catch (error) {
      toast.error(
        t('reference.fileFailed', { reason: describeError(error, t) }),
      );
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {editable && (
        <Button
          variant="link"
          className="gap-1 self-end text-sm"
          onClick={() => setAdding(true)}
        >
          <Plus aria-hidden="true" className="size-3.5" />
          {t('story.research.addReference')}
        </Button>
      )}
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
                      {item.observed}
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
        onAdd={(reference) => void add(reference)}
      />
    </div>
  );
}

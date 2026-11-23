import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { describeError } from '../../api/errors';
import { useToast } from '../../components/toast-context';
import { AddReferenceDialog, type Reference } from './add-reference-dialog';
import { useDraft } from './draft-context';
import { kindOf, newReferenceId, type EvidenceItem } from './evidence';
import { uploadEvidenceFile } from './story-image';

/**
 * Adds a reference to the story's list (numbered after the ones it has) and answers with its number. A reference with
 * a file is saved with the story at once, since the file can only be kept with a saved reference; that goes on after
 * the number is given back.
 */
export function useAddReference() {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { story, draft, setField, save } = useDraft();

  return (reference: Reference): number => {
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
    const items = draft.evidence;
    setField('evidence', [...items, item]);
    if (reference.file) {
      const file = reference.file;
      void (async () => {
        try {
          if (!(await save(true, { evidence: [...items, item] }))) return;
          await uploadEvidenceFile(story.id, id, file);
          await queryClient.invalidateQueries({ queryKey: ['story'] });
        } catch (error) {
          toast.error(
            t('reference.fileFailed', { reason: describeError(error, t) }),
          );
        }
      })();
    }
    return items.length + 1;
  };
}

/**
 * The paperclip of a text editor: it opens "Add reference" and, once the reference is added, writes its number ([3])
 * into the text where the cursor was, so the text cites it. Put `dialog` anywhere in the step, and `onAttach` on each
 * editor.
 */
export function useAttachReference() {
  const add = useAddReference();
  const [open, setOpen] = useState(false);
  const insert = useRef<((text: string) => void) | null>(null);
  const onAttach = useCallback((insertText: (text: string) => void) => {
    insert.current = insertText;
    setOpen(true);
  }, []);
  const dialog = (
    <AddReferenceDialog
      open={open}
      onClose={() => setOpen(false)}
      onAdd={(reference) => insert.current?.(`[${add(reference)}]`)}
    />
  );
  return { onAttach, dialog };
}

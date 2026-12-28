import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { describeError } from '../../api/errors';
import { useToast } from '../../components/toast-context';
import type { Reference } from './add-reference-dialog';
import { useDraft } from './draft-context';
import { kindOf, newReferenceId, type EvidenceItem } from './evidence';
import { uploadEvidenceFile } from './story-image';

/**
 * Adds a reference to the story's list. A reference with a file is saved with the story at once, since the file can
 * only be kept with a saved reference; the file is sent after that.
 */
export function useAddReference() {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { story, draft, setField, save } = useDraft();

  return (reference: Reference): void => {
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
  };
}

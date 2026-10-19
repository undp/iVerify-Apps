import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/button';
import { RichTextEditor } from '../../components/rich-text-editor';
import { AddReferenceDialog, type Reference } from './add-reference-dialog';
import { nextReferenceNumber, referenceHtml } from './reference-html';

/**
 * The evidence and references of a story: one text, which the fact-checker writes freely or builds up with "Add
 * reference", which writes a numbered line (type, title, link, notes) at the end of it. The numbers are what the
 * justification cites, as [1].
 */
export function EvidenceEditor({
  value,
  onChange,
  editable,
  id,
  label,
  describedBy,
}: {
  value: string;
  onChange: (html: string) => void;
  editable: boolean;
  id?: string;
  label: string;
  describedBy?: string;
}) {
  const { t } = useTranslation();
  const [adding, setAdding] = useState(false);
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
      <RichTextEditor
        id={id}
        aria-describedby={describedBy}
        label={label}
        value={value}
        onChange={onChange}
        editable={editable}
        minHeight={140}
      />
      <AddReferenceDialog
        open={adding}
        onClose={() => setAdding(false)}
        onAdd={(reference: Reference) =>
          onChange(
            `${value}${referenceHtml(reference, nextReferenceNumber(value), {
              Media: t('reference.types.Media'),
              Document: t('reference.types.Document'),
              Source: t('reference.types.Source'),
            })}`,
          )
        }
      />
    </div>
  );
}

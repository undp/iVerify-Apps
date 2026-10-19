import { FileText } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/button';
import { Dialog } from '../../components/dialog';
import { FormField } from '../../components/form-field';
import { Select } from '../../components/select';
import { Textarea, TextField } from '../../components/text-field';

export type ReferenceType = 'Media' | 'Document' | 'Source';
const TYPES: ReferenceType[] = ['Media', 'Document', 'Source'];

export interface Reference {
  type: ReferenceType;
  title: string;
  link: string;
  notes: string;
  observed: string;
}

/**
 * Add Reference/Evidence: what kind it is, when it was observed or published, its title and link, and the notes on how
 * it supports or refutes the claim. Only the title is required. The reference is written into the story's evidence
 * text, numbered, so the justification can cite it as [1].
 */
export function AddReferenceDialog({
  open,
  onClose,
  onAdd,
}: {
  open: boolean;
  onClose: () => void;
  onAdd: (reference: Reference) => void;
}) {
  const { t } = useTranslation();
  const [type, setType] = useState<ReferenceType>('Media');
  const [observed, setObserved] = useState('');
  const [title, setTitle] = useState('');
  const [link, setLink] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    setType('Media');
    setObserved('');
    setTitle('');
    setLink('');
    setNotes('');
    setError(null);
    onClose();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !next && close()}
      size="lg"
      title={t('reference.title')}
      icon={<FileText />}
      footer={
        <>
          <Button variant="secondary" onClick={close}>
            {t('common.cancel')}
          </Button>
          <Button
            onClick={() => {
              if (!title.trim()) {
                setError(t('reference.titleRequired'));
                return;
              }
              if (link.trim() && !/^https?:\/\//i.test(link.trim())) {
                setError(t('reference.linkInvalid'));
                return;
              }
              onAdd({
                type,
                title: title.trim(),
                link: link.trim(),
                notes: notes.trim(),
                observed: observed.trim(),
              });
              close();
            }}
          >
            {t('reference.submit')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="grid grid-cols-2 gap-4">
          <FormField label={t('reference.type')}>
            {(control) => (
              <Select
                {...control}
                value={type}
                onValueChange={(value) => setType(value as ReferenceType)}
                options={TYPES.map((value) => ({
                  value,
                  label: t(`reference.types.${value}`),
                }))}
              />
            )}
          </FormField>
          <FormField label={t('reference.observed')}>
            {(control) => (
              <TextField
                {...control}
                placeholder={t('reference.observedPlaceholder')}
                value={observed}
                onChange={(event) => setObserved(event.target.value)}
              />
            )}
          </FormField>
        </div>
        <FormField label={t('reference.titleLabel')} error={error ?? undefined}>
          {(control) => (
            <TextField
              {...control}
              placeholder={t('reference.titlePlaceholder')}
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                setError(null);
              }}
            />
          )}
        </FormField>
        <FormField label={t('reference.link')} hint={t('reference.linkHint')}>
          {(control) => (
            <TextField
              {...control}
              type="url"
              placeholder="https://video.example.org/…"
              value={link}
              onChange={(event) => {
                setLink(event.target.value);
                setError(null);
              }}
            />
          )}
        </FormField>
        <FormField label={t('reference.notes')}>
          {(control) => (
            <Textarea
              {...control}
              rows={3}
              placeholder={t('reference.notesPlaceholder')}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
          )}
        </FormField>
      </div>
    </Dialog>
  );
}

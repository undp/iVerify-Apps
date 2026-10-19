import { FileText, Image as ImageIcon, Upload } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/button';
import { Dialog } from '../../components/dialog';
import { FormField } from '../../components/form-field';
import { Select } from '../../components/select';
import { Textarea, TextField } from '../../components/text-field';
import type { Reference } from '../../mocks/data';

const TYPES: Reference['type'][] = ['Media', 'Document', 'Source'];

/**
 * Add Reference/Evidence: what kind it is, when it was observed or published, its title and link, an image or
 * video of it, and the notes on how it supports or refutes the claim. Only the title is required here.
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
  const [type, setType] = useState<Reference['type']>('Media');
  const [observed, setObserved] = useState('');
  const [title, setTitle] = useState('');
  const [link, setLink] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState(false);

  const reset = () => {
    setType('Media');
    setObserved('');
    setTitle('');
    setLink('');
    setNotes('');
    setError(false);
  };
  const close = () => {
    reset();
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
                setError(true);
                return;
              }
              onAdd({
                id: `ref${Date.now()}`,
                type,
                title: title.trim(),
                link: link.trim() || undefined,
                notes: notes.trim(),
                observed,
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
                onValueChange={(value) => setType(value as Reference['type'])}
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
        <FormField
          label={t('reference.titleLabel')}
          error={error ? t('reference.titleRequired') : undefined}
        >
          {(control) => (
            <TextField
              {...control}
              placeholder={t('reference.titlePlaceholder')}
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                setError(false);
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
              onChange={(event) => setLink(event.target.value)}
            />
          )}
        </FormField>
        <div className="flex gap-4">
          <span
            aria-hidden="true"
            className="flex size-24 shrink-0 items-center justify-center rounded-lg border border-dashed border-line-strong bg-surface text-slate-400"
          >
            <ImageIcon className="size-6" />
          </span>
          <div className="flex flex-col items-start gap-2">
            <span className="text-sm font-semibold text-slate-700">
              {t('reference.evidence')} <span className="text-danger">*</span>
            </span>
            <Button variant="secondary" size="sm" className="gap-2">
              <Upload aria-hidden="true" className="size-3.5" />
              {t('reference.upload')}
            </Button>
            <p className="text-xs text-text-muted">
              {t('reference.uploadHint')}
            </p>
          </div>
        </div>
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

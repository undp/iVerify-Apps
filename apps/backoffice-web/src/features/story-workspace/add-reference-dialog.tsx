import {
  AudioLines,
  FileText,
  Film,
  Image as ImageIcon,
  Upload,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/button';
import { Dialog } from '../../components/dialog';
import { FormField } from '../../components/form-field';
import { Select } from '../../components/select';
import { Textarea, TextField } from '../../components/text-field';
import {
  EVIDENCE_ACCEPT,
  evidenceFileKind,
  evidenceFileLimit,
  evidenceFileType,
  formatSize,
  type ReferenceType,
} from './evidence';
import { parseDateString, toDateString } from '../../lib/date-range';

const TYPES: ReferenceType[] = ['Media', 'Document', 'Source'];

export interface Reference {
  type: ReferenceType;
  title: string;
  link: string;
  notes: string;
  observed: string;
  /** A photo, video, recording or PDF of the evidence, to be kept with the reference */
  file: File | null;
}

/** The earliest day the API takes: a year typed short, such as 201, is not a date */
const FIRST_DAY = '1000-01-01';

/**
 * Add Reference/Evidence: what kind it is, when it was observed or published, its title and link, a file of the evidence
 * (photo, video, recording or PDF), and the notes on how it supports or refutes the claim. Only the title is required. The
 * reference is added to the story's list, numbered, so the justification can cite it as [1].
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
  const file = useRef<HTMLInputElement>(null);
  const dateInput = useRef<HTMLInputElement>(null);
  const [dateError, setDateError] = useState<string | null>(null);
  const [type, setType] = useState<ReferenceType>('Media');
  const [observed, setObserved] = useState('');
  const [title, setTitle] = useState('');
  const [link, setLink] = useState('');
  const [notes, setNotes] = useState('');
  const [chosen, setChosen] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  const chosenKind = chosen && evidenceFileKind(evidenceFileType(chosen));
  const ChosenIcon =
    chosenKind === 'video'
      ? Film
      : chosenKind === 'audio'
        ? AudioLines
        : chosenKind === 'document'
          ? FileText
          : ImageIcon;
  const preview = useMemo(
    () =>
      chosen && chosen.type.startsWith('image/')
        ? URL.createObjectURL(chosen)
        : null,
    [chosen],
  );
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  const close = () => {
    setType('Media');
    setObserved('');
    setTitle('');
    setLink('');
    setNotes('');
    setChosen(null);
    setError(null);
    setLinkError(null);
    setFileError(null);
    setDateError(null);
    onClose();
  };

  const choose = (picked: File) => {
    const limit = evidenceFileLimit(evidenceFileType(picked));
    if (!limit) {
      setFileError(t('reference.fileWrongType'));
      return;
    }
    if (picked.size > limit) {
      setFileError(t('reference.fileTooBig', { size: formatSize(limit) }));
      return;
    }
    setFileError(null);
    setChosen(picked);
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
              // Both are checked, so each says what is wrong under its own field
              const noTitle = !title.trim();
              const badLink =
                !!link.trim() && !/^https?:\/\//i.test(link.trim());
              // A date half typed, or one that is no day, reads as empty: the box itself says so
              const notADate =
                !!dateInput.current?.validity.badInput ||
                (!!observed &&
                  (!parseDateString(observed) || observed < FIRST_DAY));
              const inFuture =
                !!observed && observed > toDateString(new Date());
              setError(noTitle ? t('reference.titleRequired') : null);
              setLinkError(badLink ? t('reference.linkInvalid') : null);
              setDateError(
                notADate
                  ? t('reference.observedInvalid')
                  : inFuture
                    ? t('reference.observedFuture')
                    : null,
              );
              if (noTitle || badLink || notADate || inFuture) return;
              onAdd({
                type,
                title: title.trim(),
                link: link.trim(),
                notes: notes.trim(),
                observed,
                file: chosen,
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
          <FormField
            label={t('reference.observed')}
            error={dateError ?? undefined}
          >
            {(control) => (
              <TextField
                {...control}
                ref={dateInput}
                type="date"
                min={FIRST_DAY}
                max={toDateString(new Date())}
                value={observed}
                onChange={(event) => {
                  setObserved(event.target.value);
                  setDateError(null);
                }}
              />
            )}
          </FormField>
        </div>
        <FormField
          label={t('reference.titleLabel')}
          required
          error={error ?? undefined}
        >
          {(control) => (
            <TextField
              {...control}
              placeholder={t('reference.titlePlaceholder')}
              maxLength={300}
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                setError(null);
              }}
            />
          )}
        </FormField>
        <FormField
          label={t('reference.link')}
          hint={t('reference.linkHint')}
          error={linkError ?? undefined}
        >
          {(control) => (
            <TextField
              {...control}
              type="url"
              placeholder="https://video.example.org/…"
              value={link}
              onChange={(event) => {
                setLink(event.target.value);
                setLinkError(null);
              }}
            />
          )}
        </FormField>
        <div className="flex gap-4">
          <span
            aria-hidden="true"
            className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-dashed border-line-strong bg-surface text-slate-400"
          >
            {preview ? (
              <img src={preview} alt="" className="size-full object-cover" />
            ) : (
              <ChosenIcon className="size-7" />
            )}
          </span>
          <div className="flex flex-col items-start gap-2">
            <span className="text-sm font-semibold text-slate-700">
              {t('reference.evidence')}
            </span>
            <input
              ref={file}
              type="file"
              accept={EVIDENCE_ACCEPT}
              className="sr-only"
              aria-label={t('reference.chooseFile')}
              onChange={(event) => {
                const picked = event.target.files?.[0];
                event.target.value = '';
                if (picked) choose(picked);
              }}
            />
            <div className="flex items-center gap-3">
              <Button
                variant="secondary"
                size="sm"
                className="gap-2"
                onClick={() => file.current?.click()}
              >
                <Upload aria-hidden="true" className="size-3.5" />
                {t('reference.upload')}
              </Button>
              {chosen && (
                <span className="text-[13px] text-text-muted">
                  {chosen.name} · {formatSize(chosen.size)}
                </span>
              )}
            </div>
            <p
              className={
                fileError ? 'text-xs text-danger' : 'text-xs text-text-muted'
              }
            >
              {fileError ?? t('reference.uploadHint')}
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

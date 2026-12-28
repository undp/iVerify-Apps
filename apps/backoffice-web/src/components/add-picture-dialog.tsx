import { ImagePlus, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { describeError } from '../api/errors';
import {
  isTextImageType,
  TEXT_IMAGE_ACCEPT,
  TEXT_IMAGE_MAX_BYTES,
} from '../lib/text-images';
import { Button } from './button';
import { Dialog } from './dialog';
import { FormField } from './form-field';
import { TextField } from './text-field';

/** Chooses a picture and says what it shows. Both are needed: the words are what a screen reader gives. */
export function AddPictureDialog({
  open,
  onClose,
  onAdd,
}: {
  open: boolean;
  onClose: () => void;
  /** Sends the picture and puts it in the text; a failure is said in the window */
  onAdd: (file: File, alt: string) => Promise<void>;
}) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [alt, setAlt] = useState('');
  const [fileError, setFileError] = useState<string | null>(null);
  const [altError, setAltError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const close = () => {
    setFile(null);
    setAlt('');
    setFileError(null);
    setAltError(null);
    onClose();
  };

  const choose = (picked: File) => {
    if (!isTextImageType(picked.type)) {
      setFileError(t('editor.imageWrongType'));
    } else if (picked.size > TEXT_IMAGE_MAX_BYTES) {
      setFileError(t('editor.imageTooBig'));
    } else {
      setFileError(null);
      setFile(picked);
    }
  };

  const add = async () => {
    const noAlt = !alt.trim();
    setAltError(noAlt ? t('editor.imageAltRequired') : null);
    if (!file) setFileError(t('editor.imageRequired'));
    if (!file || noAlt) return;
    setBusy(true);
    try {
      await onAdd(file, alt.trim());
      close();
    } catch (error) {
      setFileError(describeError(error, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !next && !busy && close()}
      locked={busy}
      title={t('editor.addImage')}
      icon={<ImagePlus />}
      footer={
        <>
          <Button variant="secondary" disabled={busy} onClick={close}>
            {t('common.cancel')}
          </Button>
          <Button loading={busy} onClick={() => void add()}>
            {t('editor.imageSubmit')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="flex flex-col items-start gap-2">
          <input
            ref={input}
            type="file"
            accept={TEXT_IMAGE_ACCEPT}
            className="sr-only"
            aria-label={t('editor.imageFile')}
            onChange={(event) => {
              const picked = event.target.files?.[0];
              event.target.value = '';
              if (picked) choose(picked);
            }}
          />
          <Button
            variant="secondary"
            size="sm"
            className="gap-2"
            disabled={busy}
            onClick={() => input.current?.click()}
          >
            <Upload aria-hidden="true" className="size-3.5" />
            {t('editor.imageChoose')}
          </Button>
          {file && (
            <span className="max-w-full truncate text-[13px] text-text">
              {file.name}
            </span>
          )}
          <p
            role={fileError ? 'alert' : undefined}
            className={
              fileError ? 'text-xs text-danger' : 'text-xs text-text-muted'
            }
          >
            {fileError ?? t('editor.imageHint')}
          </p>
        </div>
        <FormField
          label={t('editor.imageAlt')}
          hint={t('editor.imageAltHint')}
          required
          error={altError ?? undefined}
        >
          {(control) => (
            <TextField
              {...control}
              maxLength={300}
              value={alt}
              disabled={busy}
              onChange={(event) => {
                setAlt(event.target.value);
                setAltError(null);
              }}
            />
          )}
        </FormField>
      </div>
    </Dialog>
  );
}

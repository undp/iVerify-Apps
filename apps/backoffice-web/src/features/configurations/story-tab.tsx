import { RotateCcw, ShieldCheck, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useBlocker } from 'react-router';
import { describeError } from '../../api/errors';
import { useAuth } from '../../auth/auth-context';
import { Button } from '../../components/button';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { cx } from '../../components/cx';
import { FormField } from '../../components/form-field';
import { QueryError } from '../../components/query-error';
import { RadioCards } from '../../components/radio-cards';
import { Skeleton } from '../../components/spinner';
import { TextField } from '../../components/text-field';
import { useToast } from '../../components/toast-context';
import { cropToShape, thumbnailProblem } from '../../lib/image-fit';
import { useStoryPicture } from '../story-workspace/story-image';
import { useConfigActions, useStorySettings } from './configurations-api';
import {
  resetDefaultThumbnail,
  uploadDefaultThumbnail,
} from './configurations-files';

/** The shapes of the design; the API keeps whole numbers, so 1.91:1 is 191 to 100. */
const PRESETS = [
  { value: '16:9', width: 16, height: 9, key: 'widescreen' },
  { value: '1.91:1', width: 191, height: 100, key: 'social' },
  { value: '3:2', width: 3, height: 2, key: 'photo' },
  { value: '4:3', width: 4, height: 3, key: 'standard' },
  { value: '1:1', width: 1, height: 1, key: 'square' },
] as const;

const DEFAULT = PRESETS[0];

const presetOf = (width: number, height: number) =>
  PRESETS.find((item) => item.width === width && item.height === height);

/** A tiny outline of the shape, drawn in the choice card. */
function RatioIcon({
  width,
  height,
  dashed,
}: {
  width: number;
  height: number;
  dashed?: boolean;
}) {
  const scale = 16 / Math.max(width, height);
  return (
    <span
      aria-hidden="true"
      className={cx(
        'mt-1 shrink-0 rounded-[2px] border border-slate-500',
        dashed && 'border-dashed',
      )}
      style={{ width: width * scale, height: height * scale }}
    />
  );
}

/** The default thumbnail cut to the shape, or the striped placeholder while there is none to show. */
function Preview({
  width,
  height,
  picture,
  className,
  testId,
}: {
  width: number;
  height: number;
  picture: string | null;
  className?: string;
  testId?: string;
}) {
  return (
    <div
      data-testid={testId}
      className={cx(
        'flex items-center justify-center overflow-hidden bg-slate-100 bg-[repeating-linear-gradient(135deg,transparent_0_9px,rgb(226_232_240/0.8)_9px_10px)]',
        className,
      )}
      style={{ aspectRatio: `${width} / ${height}` }}
    >
      {picture ? (
        <img src={picture} alt="" className="size-full object-cover" />
      ) : (
        <span className="flex size-12 items-center justify-center rounded-xl bg-azure-100 text-primary">
          <ShieldCheck aria-hidden="true" className="size-6" />
        </span>
      )}
    </div>
  );
}

/** Configurations / Story: the picture shown for a story with none of its own, and the shape story pictures are cut to. */
export function StoryTab() {
  const settings = useStorySettings();
  return settings.isError && !settings.data ? (
    <QueryError
      error={settings.error}
      onRetry={() => void settings.refetch()}
    />
  ) : settings.data ? (
    <StoryForm
      saved={{
        width: settings.data.aspectWidth,
        height: settings.data.aspectHeight,
      }}
      thumbnailUrl={settings.data.thumbnailUrl}
      storageConfigured={settings.data.storageConfigured}
    />
  ) : (
    <Skeleton className="h-40 w-full" />
  );
}

/** The most a side of the ratio can be: the API refuses more. */
const MAX_SIDE = 1000;

function StoryForm({
  saved,
  thumbnailUrl,
  storageConfigured,
}: {
  saved: { width: number; height: number };
  thumbnailUrl: string;
  storageConfigured: boolean;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const { can } = useAuth();
  // Anyone may look; only people who manage the configuration may change it
  const editable = can('config.manage');
  const { setAspectRatio, refresh } = useConfigActions();
  const file = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [resetting, setResetting] = useState(false);
  // The picture chosen but not saved yet, with a local address to show it from
  const [staged, setStaged] = useState<{ file: File; url: string } | null>(
    null,
  );
  // Why the chosen picture cannot be used, shown under the button
  const [problem, setProblem] = useState<string | null>(null);
  // Counts the thumbnails saved here, so the picture is fetched again from the same address
  const [uploaded, setUploaded] = useState(0);
  const savedPicture = useStoryPicture(`${thumbnailUrl}?v=${uploaded}`);
  const picture = staged?.url ?? savedPicture;

  useEffect(
    () => () => {
      if (staged) URL.revokeObjectURL(staged.url);
    },
    [staged],
  );

  const savedPreset = presetOf(saved.width, saved.height);
  const [choice, setChoice] = useState<string>(savedPreset?.value ?? 'custom');
  const [custom, setCustom] = useState({
    width: String(saved.width),
    height: String(saved.height),
  });

  const chosen = PRESETS.find((item) => item.value === choice);
  const width = chosen ? chosen.width : Number(custom.width);
  const height = chosen ? chosen.height : Number(custom.height);
  const valid =
    Number.isInteger(width) &&
    Number.isInteger(height) &&
    width > 0 &&
    height > 0 &&
    width <= MAX_SIDE &&
    height <= MAX_SIDE;
  const tooBig = (value: string) => Number(value) > MAX_SIDE;
  const ratioChanged =
    valid && (width !== saved.width || height !== saved.height);
  const changed = ratioChanged || !!staged;
  const shape = chosen ? chosen.value : `${custom.width}:${custom.height}`;

  // Leaving with something not saved asks first, whether for another tab or another page
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      changed &&
      currentLocation.pathname + currentLocation.search !==
        nextLocation.pathname + nextLocation.search,
  );

  /** Checks the picture and keeps it to be saved; nothing is sent yet. */
  const choosePicture = async (chosenFile: File) => {
    const found = await thumbnailProblem(chosenFile);
    if (found) {
      setProblem(t(`config.story.problems.${found}`));
      return;
    }
    setProblem(null);
    setStaged({ file: chosenFile, url: URL.createObjectURL(chosenFile) });
  };

  /** Saves the shape first, since the API checks the picture against the saved shape, then the picture cut to it. */
  const save = async () => {
    setSaving(true);
    let step: 'ratio' | 'picture' = 'ratio';
    try {
      if (ratioChanged) await setAspectRatio.mutateAsync({ width, height });
      if (staged) {
        step = 'picture';
        await uploadDefaultThumbnail(
          await cropToShape(staged.file, width, height),
        );
        setStaged(null);
        setUploaded((count) => count + 1);
        await refresh();
      }
      setProblem(null);
      toast.success(t('config.story.saved'));
    } catch (error) {
      if (step === 'picture') setProblem(describeError(error, t));
      else toast.error(describeError(error, t));
    } finally {
      setSaving(false);
    }
  };

  /** Puts the delivered thumbnail and the 16:9 shape back, and keeps them. */
  const reset = async () => {
    setResetting(true);
    try {
      await resetDefaultThumbnail();
      await setAspectRatio.mutateAsync({
        width: DEFAULT.width,
        height: DEFAULT.height,
      });
      setChoice(DEFAULT.value);
      setStaged(null);
      setProblem(null);
      setUploaded((count) => count + 1);
      await refresh();
      toast.success(t('config.story.resetDone'));
      setConfirmingReset(false);
    } catch (error) {
      toast.error(describeError(error, t));
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold text-ink-soft">
          {t('config.story.title')}
        </h2>
        <p className="text-sm text-text-muted">{t('config.story.hint')}</p>
      </div>
      <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div className="flex flex-col gap-10">
          <section className="flex flex-col gap-3">
            <div>
              <h3 className="text-sm font-semibold text-text">
                {t('config.story.thumbnail')}
              </h3>
              <p className="text-[13px] text-text-muted">
                {t('config.story.thumbnailHint')}
              </p>
            </div>
            <input
              ref={file}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              aria-label={t('config.story.chooseImage')}
              onChange={(event) => {
                const chosenFile = event.target.files?.[0];
                event.target.value = '';
                if (chosenFile) void choosePicture(chosenFile);
              }}
            />
            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="secondary"
                size="sm"
                className="gap-2"
                disabled={!editable || !storageConfigured || saving}
                onClick={() => file.current?.click()}
              >
                <Upload aria-hidden="true" className="size-3.5" />
                {t('config.story.upload')}
              </Button>
              {staged && (
                <span className="flex items-center gap-2 text-[13px] text-text-muted">
                  {t('config.story.staged', { name: staged.file.name })}
                  <Button
                    variant="link"
                    className="text-[13px]"
                    disabled={saving}
                    onClick={() => setStaged(null)}
                  >
                    {t('config.story.discardPicture')}
                  </Button>
                </span>
              )}
            </div>
            <p className="text-xs text-text-muted">
              {storageConfigured
                ? t('config.story.uploadHint')
                : t('config.story.noStorage')}
            </p>
            {problem && (
              <p role="alert" className="text-[13px] text-danger">
                {problem}
              </p>
            )}
          </section>
          <section className="flex flex-col gap-3">
            <div>
              <h3 className="text-sm font-semibold text-text">
                {t('config.story.ratio')}
              </h3>
              <p className="text-[13px] text-text-muted">
                {t('config.story.ratioHint')}
              </p>
            </div>
            <RadioCards
              label={t('config.story.ratio')}
              columns={2}
              variant="plain"
              disabled={!editable}
              value={choice}
              onValueChange={setChoice}
              options={[
                ...PRESETS.map((item) => ({
                  value: item.value as string,
                  label: item.value as string,
                  description: t(`config.story.ratios.${item.key}`),
                  leading: (
                    <RatioIcon width={item.width} height={item.height} />
                  ),
                })),
                {
                  value: 'custom',
                  label: t('config.story.custom'),
                  description: t('config.story.ratios.custom'),
                  leading: <RatioIcon width={1} height={1} dashed />,
                },
              ]}
            />
            {choice === 'custom' && (
              <div className="flex items-end gap-3">
                <FormField
                  label={t('config.story.width')}
                  required
                  className="w-28"
                  error={
                    tooBig(custom.width)
                      ? t('config.story.sideTooBig')
                      : undefined
                  }
                >
                  {(control) => (
                    <TextField
                      {...control}
                      inputMode="numeric"
                      disabled={!editable}
                      value={custom.width}
                      onChange={(event) =>
                        setCustom((c) => ({
                          ...c,
                          width: event.target.value.replace(/\D/g, ''),
                        }))
                      }
                    />
                  )}
                </FormField>
                <span aria-hidden="true" className="pb-2.5 text-text-muted">
                  :
                </span>
                <FormField
                  label={t('config.story.height')}
                  required
                  className="w-28"
                  error={
                    tooBig(custom.height)
                      ? t('config.story.sideTooBig')
                      : undefined
                  }
                >
                  {(control) => (
                    <TextField
                      {...control}
                      inputMode="numeric"
                      disabled={!editable}
                      value={custom.height}
                      onChange={(event) =>
                        setCustom((c) => ({
                          ...c,
                          height: event.target.value.replace(/\D/g, ''),
                        }))
                      }
                    />
                  )}
                </FormField>
              </div>
            )}
          </section>
        </div>
        <div className="flex flex-col gap-4">
          <p className="text-[13px] font-semibold text-text-muted">
            {t('config.story.preview', { ratio: shape })}
          </p>
          <Preview
            width={valid ? width : 16}
            height={valid ? height : 9}
            picture={picture}
            className="rounded-xl border border-line"
          />
          <div className="w-3/4 overflow-hidden rounded-lg border border-line bg-white">
            <Preview
              width={valid ? width : 16}
              height={valid ? height : 9}
              picture={picture}
              testId="card-picture"
            />
            <div className="flex flex-col gap-0.5 p-4">
              <span className="text-[10px] font-semibold tracking-wider text-text-subtle uppercase">
                {t('config.story.card')}
              </span>
              <b className="text-[13px] text-text">
                {t('config.story.cardTitle')}
              </b>
            </div>
          </div>
        </div>
      </div>
      {editable && (
        <div className="flex flex-wrap justify-end gap-3 pt-6">
          <Button
            variant="secondary"
            disabled={saving || !storageConfigured}
            onClick={() => setConfirmingReset(true)}
          >
            {t('config.story.reset')}
          </Button>
          <Button
            disabled={!changed}
            loading={saving}
            onClick={() => void save()}
          >
            {t('config.saveChanges')}
          </Button>
        </div>
      )}
      <ConfirmDialog
        open={confirmingReset}
        title={t('config.story.resetConfirm.title')}
        confirmLabel={t('config.story.resetConfirm.confirm')}
        icon={<RotateCcw />}
        busy={resetting}
        onClose={() => setConfirmingReset(false)}
        onConfirm={() => void reset()}
      >
        {t('config.story.resetConfirm.body')}
      </ConfirmDialog>
      <ConfirmDialog
        open={blocker.state === 'blocked'}
        title={t('config.story.unsaved.title')}
        confirmLabel={t('config.story.unsaved.leave')}
        onClose={() => blocker.reset?.()}
        onConfirm={() => blocker.proceed?.()}
      >
        {t('config.story.unsaved.body')}
      </ConfirmDialog>
    </div>
  );
}

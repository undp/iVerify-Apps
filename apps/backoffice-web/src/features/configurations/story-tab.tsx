import { ShieldCheck, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { describeError } from '../../api/errors';
import { Button } from '../../components/button';
import { cx } from '../../components/cx';
import { FormField } from '../../components/form-field';
import { QueryError } from '../../components/query-error';
import { RadioCards } from '../../components/radio-cards';
import { Skeleton } from '../../components/spinner';
import { TextField } from '../../components/text-field';
import { useToast } from '../../components/toast-context';
import { useStoryPicture } from '../story-workspace/story-image';
import { useConfigActions, useStorySettings } from './configurations-api';
import { uploadDefaultThumbnail } from './configurations-files';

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
      key={`${settings.data.aspectWidth}:${settings.data.aspectHeight}`}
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
  const { setAspectRatio } = useConfigActions();
  const file = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  // Counts the thumbnails uploaded here, so the picture is fetched again from the same address
  const [uploaded, setUploaded] = useState(0);
  const picture = useStoryPicture(`${thumbnailUrl}?v=${uploaded}`);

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
  const changed = valid && (width !== saved.width || height !== saved.height);
  const shape = chosen ? chosen.value : `${custom.width}:${custom.height}`;

  const upload = async (chosenFile: File) => {
    setUploading(true);
    try {
      await uploadDefaultThumbnail(chosenFile);
      setUploaded((count) => count + 1);
      toast.success(t('config.story.thumbnailSaved'));
    } catch (error) {
      toast.error(describeError(error, t));
    } finally {
      setUploading(false);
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
                if (chosenFile) void upload(chosenFile);
              }}
            />
            <Button
              variant="secondary"
              size="sm"
              className="gap-2 self-start"
              disabled={!storageConfigured}
              loading={uploading}
              onClick={() => file.current?.click()}
            >
              <Upload aria-hidden="true" className="size-3.5" />
              {t('config.story.upload')}
            </Button>
            <p className="text-xs text-text-muted">
              {storageConfigured
                ? t('config.story.uploadHint')
                : t('config.story.noStorage')}
            </p>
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
      <div className="flex justify-end gap-3 pt-6">
        <Button
          variant="secondary"
          disabled={choice === DEFAULT.value}
          onClick={() => setChoice(DEFAULT.value)}
        >
          {t('config.story.reset')}
        </Button>
        <Button
          disabled={!changed}
          loading={setAspectRatio.isPending}
          onClick={() =>
            setAspectRatio.mutate(
              { width, height },
              {
                onSuccess: () => toast.success(t('config.story.saved')),
                onError: (error) => toast.error(describeError(error, t)),
              },
            )
          }
        >
          {t('config.saveChanges')}
        </Button>
      </div>
    </div>
  );
}

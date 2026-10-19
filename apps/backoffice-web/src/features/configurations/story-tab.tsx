import { ShieldCheck, Upload } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/button';
import { RadioCards } from '../../components/radio-cards';
import { useToast } from '../../components/toast-context';
import { cx } from '../../components/cx';

const RATIOS = [
  { value: '16:9', width: 16, height: 9, key: 'widescreen' },
  { value: '1.91:1', width: 1.91, height: 1, key: 'social' },
  { value: '3:2', width: 2, height: 3, key: 'photo' },
  { value: '4:3', width: 4, height: 3, key: 'standard' },
  { value: '1:1', width: 1, height: 1, key: 'square' },
  { value: 'custom', width: 1, height: 1, key: 'custom' },
] as const;

const DEFAULT_RATIO = '16:9';

/** A tiny outline of the ratio, drawn in the choice card. */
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

function StripedPreview({
  ratio,
  className,
}: {
  ratio: string;
  className?: string;
}) {
  const found = RATIOS.find((item) => item.value === ratio) ?? RATIOS[0];
  return (
    <div
      className={cx(
        'flex items-center justify-center overflow-hidden bg-slate-100 bg-[repeating-linear-gradient(135deg,transparent_0_9px,rgb(226_232_240/0.8)_9px_10px)]',
        className,
      )}
      style={{ aspectRatio: `${found.width} / ${found.height}` }}
    >
      <span className="flex size-12 items-center justify-center rounded-xl bg-azure-100 text-primary">
        <ShieldCheck aria-hidden="true" className="size-6" />
      </span>
    </div>
  );
}

/** Configurations / Story: the picture shown for a story with none of its own, and the shape story pictures are cut to. */
export function StoryTab() {
  const { t } = useTranslation();
  const toast = useToast();
  const [saved, setSaved] = useState(DEFAULT_RATIO);
  const [ratio, setRatio] = useState(DEFAULT_RATIO);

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
            <Button variant="secondary" size="sm" className="gap-2 self-start">
              <Upload aria-hidden="true" className="size-3.5" />
              {t('config.story.upload')}
            </Button>
            <p className="text-xs text-text-muted">
              {t('config.story.uploadHint')}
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
              value={ratio}
              onValueChange={setRatio}
              options={RATIOS.map((item) => ({
                value: item.value,
                label:
                  item.value === 'custom'
                    ? t('config.story.custom')
                    : item.value,
                description: t(`config.story.ratios.${item.key}`),
                leading: (
                  <RatioIcon
                    width={item.width}
                    height={item.height}
                    dashed={item.value === 'custom'}
                  />
                ),
              }))}
            />
          </section>
        </div>
        <div className="flex flex-col gap-4">
          <p className="text-[13px] font-semibold text-text-muted">
            {t('config.story.preview', { ratio })}
          </p>
          <StripedPreview
            ratio={ratio}
            className="rounded-xl border border-line"
          />
          <div className="w-3/4 overflow-hidden rounded-lg border border-line bg-white">
            <StripedPreview ratio="16:9" />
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
          onClick={() => {
            setRatio(DEFAULT_RATIO);
          }}
        >
          {t('config.story.reset')}
        </Button>
        <Button
          disabled={ratio === saved}
          onClick={() => {
            setSaved(ratio);
            toast.success(t('config.story.saved'));
          }}
        >
          {t('config.saveChanges')}
        </Button>
      </div>
    </div>
  );
}

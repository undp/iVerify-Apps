import { Copy, Download, MessageCircle, MessageSquare } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import QRCode from 'qrcode';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { QueryError } from '../../components/query-error';
import { Button } from '../../components/button';
import { cx } from '../../components/cx';
import { Dialog } from '../../components/dialog';
import { Skeleton } from '../../components/spinner';
import { Switch } from '../../components/switch';
import { TextField } from '../../components/text-field';
import { useToast } from '../../components/toast-context';
import { formatRelative } from '../../lib/format';
import { TiplineMenu } from './tipline-menu';
import { TiplineMessages } from './tipline-messages';
import {
  useTiplineActions,
  useTiplineSettings,
  useTiplineWhatsapp,
  type TiplineChannel,
  type TiplinePlatform,
} from './tipline-api';

const SECTIONS = ['platforms', 'menu', 'content'] as const;
type Section = (typeof SECTIONS)[number];

/** A line of the Platforms cards: a label, and what it says. */
function Row({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex justify-between gap-3 text-[13px]">
      <span className="text-text-subtle">{label}</span>
      <span className="text-right text-text">{children}</span>
    </div>
  );
}

function CopyField({ label, value }: { label: string; value: string }) {
  const { t } = useTranslation();
  const toast = useToast();
  return (
    <div className="relative">
      <TextField
        readOnly
        aria-label={label}
        value={value}
        className="pr-10 font-mono text-[13px]"
      />
      <button
        type="button"
        aria-label={t('tipline.copy', { what: label })}
        onClick={() => {
          void navigator.clipboard?.writeText(value);
          toast.success(t('tipline.copied'));
        }}
        className="absolute top-1/2 right-3 -translate-y-1/2 text-slate-500 hover:text-text"
      >
        <Copy aria-hidden="true" className="size-4" />
      </button>
    </div>
  );
}

/** The QR code of an address, drawn here; nothing is sent to anyone to make it. */
function useQrCode(address: string | null) {
  return useQuery({
    queryKey: ['tipline', 'qr', address],
    queryFn: () =>
      QRCode.toDataURL(address as string, { width: 300, margin: 1 }),
    enabled: !!address,
    staleTime: Infinity,
  });
}

function WhatsAppDialog({
  open,
  platform,
  onClose,
}: {
  open: boolean;
  platform: TiplinePlatform;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const qr = useQrCode(open ? platform.entryPoint : null);
  const embed = qr.data
    ? `<img src="${qr.data}" width="150" height="150" alt="WhatsApp">`
    : '';
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !next && onClose()}
      size="lg"
      title={t('tipline.whatsapp.dialogTitle')}
      footer={<Button onClick={onClose}>{t('common.close')}</Button>}
    >
      <div className="flex flex-col gap-6 text-[13px] text-text">
        <div className="flex flex-col gap-1.5">
          <p>
            {t('tipline.status')}:{' '}
            <b className="font-medium text-success">{t('tipline.online')}</b>
          </p>
          <p>
            {t('tipline.whatsapp.connectedNumber')}:{' '}
            <span className="text-primary">{platform.displayPhoneNumber}</span>
          </p>
        </div>
        {platform.entryPoint && (
          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold">{t('tipline.entryPoint')}</h3>
            <p className="text-text-muted">{t('tipline.entryPointHint')}</p>
            <CopyField
              label={t('tipline.entryPoint')}
              value={platform.entryPoint}
            />
          </section>
        )}
        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">{t('tipline.qr')}</h3>
          <p className="text-text-muted">{t('tipline.qrHint')}</p>
          {embed && <CopyField label={t('tipline.qrEmbed')} value={embed} />}
          {qr.data ? (
            <div className="flex items-end gap-4">
              <img
                src={qr.data}
                alt={t('tipline.qrSample')}
                className="size-36 rounded-lg border border-line"
              />
              <a
                href={qr.data}
                download="whatsapp-tipline-qr.png"
                className="inline-flex h-8 items-center gap-2 rounded-md border border-line-strong px-3 text-[13px] text-text hover:bg-surface"
              >
                <Download aria-hidden="true" className="size-3.5" />
                {t('tipline.qrDownload')}
              </a>
            </div>
          ) : (
            <Skeleton className="size-36" />
          )}
        </section>
      </div>
    </Dialog>
  );
}

/** What has to be set for WhatsApp, for someone who has not set it up. */
function SetupDialog({
  open,
  webhookPath,
  onClose,
}: {
  open: boolean;
  webhookPath: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !next && onClose()}
      size="lg"
      title={t('tipline.setup.title')}
      footer={<Button onClick={onClose}>{t('common.close')}</Button>}
    >
      <div className="flex flex-col gap-4 text-[13px] leading-5 text-text">
        <p>{t('tipline.setup.intro')}</p>
        <ul className="flex flex-col gap-1.5 font-mono text-[12px]">
          {[
            'WHATSAPP_ACCESS_TOKEN',
            'WHATSAPP_PHONE_NUMBER_ID',
            'WHATSAPP_VERIFY_TOKEN',
            'WHATSAPP_APP_SECRET',
          ].map((name) => (
            <li key={name} className="rounded bg-surface px-2 py-1">
              {name}
            </li>
          ))}
        </ul>
        <p>{t('tipline.setup.webhook')}</p>
        <code className="rounded bg-surface px-2 py-1 font-mono text-[12px]">
          {webhookPath}
        </code>
        <p className="text-text-muted">{t('tipline.setup.restart')}</p>
      </div>
    </Dialog>
  );
}

/** Switches one channel's bot on or off; while off the bot only says it is not taking claims. */
function ChannelSwitch({
  channel,
  platform,
  hint,
  unavailable = false,
}: {
  channel: TiplineChannel;
  platform: string;
  hint: string;
  unavailable?: boolean;
}) {
  const { t } = useTranslation();
  const settings = useTiplineSettings();
  const { setChannelEnabled } = useTiplineActions();
  const id = `tipline-${channel.toLowerCase()}-enabled`;
  const enabled =
    channel === 'WHATSAPP'
      ? settings.data?.whatsappEnabled
      : settings.data?.messengerEnabled;

  return (
    <div className="flex items-start gap-3">
      <Switch
        checked={!!enabled}
        disabled={unavailable || !settings.data || setChannelEnabled.isPending}
        onCheckedChange={(next) =>
          setChannelEnabled.mutate({ channel, enabled: next })
        }
        aria-labelledby={id}
        aria-describedby={`${id}-hint`}
      />
      <div className="flex flex-col gap-1">
        <b id={id} className="text-sm font-semibold">
          {t('tipline.enabled.label', { platform })}
        </b>
        <p id={`${id}-hint`} className="text-[13px] leading-5 text-text-muted">
          {hint}
        </p>
      </div>
    </div>
  );
}

function WhatsAppCard() {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const settings = useTiplineSettings();
  const whatsapp = useTiplineWhatsapp();
  const { checkWhatsapp } = useTiplineActions();
  const [details, setDetails] = useState(false);
  const [setup, setSetup] = useState(false);
  const platform = whatsapp.data;
  const enabled = settings.data?.whatsappEnabled;

  const badge = !platform ? (
    <Skeleton className="h-5 w-14" />
  ) : platform.online ? (
    <span className="rounded bg-success px-2 py-0.5 text-xs font-semibold text-white">
      {t('tipline.online')}
    </span>
  ) : platform.configured ? (
    <span className="rounded bg-red-100 px-2 py-0.5 text-xs font-semibold text-danger">
      {t('tipline.offline')}
    </span>
  ) : (
    <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-text-muted">
      {t('tipline.whatsapp.notConnected')}
    </span>
  );

  return (
    <article
      aria-labelledby="tipline-whatsapp"
      className="flex flex-col gap-4 rounded-xl border border-line p-4"
    >
      <header className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="flex size-9 items-center justify-center rounded-full bg-emerald-50 text-success"
          >
            <MessageCircle className="size-5" />
          </span>
          <b id="tipline-whatsapp" className="text-sm font-semibold">
            WhatsApp
          </b>
        </span>
        {badge}
      </header>
      {whatsapp.isError ? (
        <p className="text-[13px] text-danger">{t('tipline.checkFailed')}</p>
      ) : platform?.online ? (
        <div className="flex flex-col gap-2">
          <Row label={t('tipline.whatsapp.connectedNumber')}>
            {platform.displayPhoneNumber}
          </Row>
          <Row label={t('tipline.whatsapp.botStatus')}>
            {!enabled ? (
              <span className="text-warning">
                {t('tipline.whatsapp.botOff')}
              </span>
            ) : (
              <span className="text-success">
                {t('tipline.whatsapp.botActive')}
              </span>
            )}
          </Row>
        </div>
      ) : platform?.configured ? (
        <p className="text-[13px] leading-5 text-danger">
          {platform.error ?? t('tipline.checkFailed')}
        </p>
      ) : platform ? (
        <p className="text-[13px] leading-5 text-text-muted">
          {t('tipline.whatsapp.notSetUp')}
        </p>
      ) : null}
      {platform && (
        <p className="text-xs text-text-subtle">
          {platform.checkedAt
            ? t('tipline.checkedAt', {
                when: formatRelative(platform.checkedAt, language),
              })
            : t('tipline.neverChecked')}
        </p>
      )}
      <ChannelSwitch
        channel="WHATSAPP"
        platform="WhatsApp"
        hint={t('tipline.enabled.hint')}
      />
      {platform && (
        <footer className="flex items-center justify-between border-t border-line pt-3 text-[13px]">
          {platform.online ? (
            <button
              type="button"
              className="text-primary hover:underline"
              onClick={() => setDetails(true)}
            >
              {t('tipline.whatsapp.details')}
            </button>
          ) : (
            <button
              type="button"
              className="text-primary hover:underline"
              onClick={() => setSetup(true)}
            >
              {t('tipline.messenger.requirements')}
            </button>
          )}
          <button
            type="button"
            className="text-primary hover:underline"
            onClick={() => void checkWhatsapp()}
          >
            {t('tipline.checkAgain')}
          </button>
        </footer>
      )}
      {platform?.online && (
        <WhatsAppDialog
          open={details}
          platform={platform}
          onClose={() => setDetails(false)}
        />
      )}
      {platform && (
        <SetupDialog
          open={setup}
          webhookPath={platform.webhookPath}
          onClose={() => setSetup(false)}
        />
      )}
    </article>
  );
}

function Platforms() {
  const { t } = useTranslation();
  const toast = useToast();

  return (
    <section className="flex flex-col gap-6 rounded-xl border border-line bg-white p-6">
      <div className="flex flex-col gap-2">
        <h3 className="text-xl font-semibold text-ink-soft">
          {t('tipline.platforms.title')}
        </h3>
        <p className="text-sm leading-6 text-text-muted">
          {t('tipline.platforms.hint')}
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <WhatsAppCard />
        <article
          aria-labelledby="tipline-messenger"
          className="flex flex-col gap-4 rounded-xl border border-line p-4"
        >
          <header className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="flex size-9 items-center justify-center rounded-full bg-azure-50 text-primary"
              >
                <MessageSquare className="size-5" />
              </span>
              <b id="tipline-messenger" className="text-sm font-semibold">
                Messenger
              </b>
            </span>
            <Button
              variant="secondary"
              size="sm"
              className="h-7 border-primary text-primary"
              onClick={() => toast.info(t('tipline.messenger.unavailable'))}
            >
              {t('tipline.connect')}
            </Button>
          </header>
          <p className="text-[13px] leading-5 text-text-muted">
            {t('tipline.messenger.hint')}
          </p>
          <ChannelSwitch
            channel="MESSENGER"
            platform="Messenger"
            hint={t('tipline.messenger.noBot')}
            unavailable
          />
          <footer className="flex items-center justify-between border-t border-line pt-3 text-[13px]">
            <span className="text-text-subtle">
              {t('tipline.messenger.notConnected')}
            </span>
            <button
              type="button"
              className="text-primary hover:underline"
              onClick={() => toast.info(t('tipline.messenger.unavailable'))}
            >
              {t('tipline.messenger.requirements')}
            </button>
          </footer>
        </article>
      </div>
    </section>
  );
}

/**
 * Configurations / Tipline: how the tipline is set up. The bots run in the triage service, which has the platform
 * settings (token, number) and reads all of this. Platforms shows whether WhatsApp works, as triage last found it, and
 * switches each channel's bot on or off; Main Menu is what the bot offers; Bot Content & Translations is what it says.
 */
export function TiplineTab() {
  const { t } = useTranslation();
  const settings = useTiplineSettings();
  const [section, setSection] = useState<Section>('platforms');

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold text-ink-soft">
          {t('tipline.title')}
        </h2>
        <p className="text-sm text-text-muted">{t('tipline.hint')}</p>
      </div>
      {settings.isError && !settings.data ? (
        <QueryError
          error={settings.error}
          onRetry={() => void settings.refetch()}
        />
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[13.5rem_minmax(0,1fr)]">
          <nav
            aria-label={t('tipline.title')}
            className="flex flex-col gap-1 rounded-xl border border-line bg-white p-2"
          >
            {SECTIONS.map((key) => (
              <button
                key={key}
                type="button"
                aria-current={section === key ? 'page' : undefined}
                onClick={() => setSection(key)}
                className={cx(
                  'rounded-md px-3.5 py-2.5 text-left text-sm font-medium transition-colors',
                  section === key
                    ? 'bg-primary text-white'
                    : 'text-ink-soft hover:bg-surface',
                )}
              >
                {t(`tipline.sections.${key}`)}
              </button>
            ))}
          </nav>
          {section === 'platforms' ? (
            <Platforms />
          ) : section === 'menu' ? (
            <TiplineMenu />
          ) : (
            <TiplineMessages />
          )}
        </div>
      )}
    </div>
  );
}

import { Copy, Download } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import QRCode from 'qrcode';
import { useCallback, useState, type ComponentType } from 'react';
import { useTranslation } from 'react-i18next';
import { MessengerMark, WhatsAppMark } from '../../components/brand-marks';
import { QueryError } from '../../components/query-error';
import { Button } from '../../components/button';
import { ConfirmDialog } from '../../components/confirm-dialog';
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
  useTiplineMessenger,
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

/** What differs between the platforms the tipline is on: the name, the icon and the settings it needs. */
interface PlatformKind {
  /** The key of its texts in the locale files, and of its element ids */
  key: 'whatsapp' | 'messenger';
  channel: TiplineChannel;
  name: string;
  Icon: ComponentType<{ className?: string }>;
  /** The tint of the round badge behind its icon */
  tone: string;
  /** The settings of the triage service the platform needs, as named where it is deployed */
  variables: string[];
}

const WHATSAPP: PlatformKind = {
  key: 'whatsapp',
  channel: 'WHATSAPP',
  name: 'WhatsApp',
  Icon: WhatsAppMark,
  tone: 'bg-emerald-50 text-[#25d366]',
  variables: [
    'WHATSAPP_ACCESS_TOKEN',
    'WHATSAPP_PHONE_NUMBER_ID',
    'WHATSAPP_VERIFY_TOKEN',
    'WHATSAPP_APP_SECRET',
  ],
};

const MESSENGER: PlatformKind = {
  key: 'messenger',
  channel: 'MESSENGER',
  name: 'Messenger',
  Icon: MessengerMark,
  tone: 'bg-azure-50 text-[#0084ff]',
  variables: [
    'MESSENGER_PAGE_ACCESS_TOKEN',
    'MESSENGER_PAGE_ID',
    'MESSENGER_VERIFY_TOKEN',
    'MESSENGER_APP_SECRET',
  ],
};

/** The number or Page that is connected, its entry point and its QR code, for someone who wants to promote the tipline. */
function PlatformDialog({
  open,
  kind,
  platform,
  onClose,
}: {
  open: boolean;
  kind: PlatformKind;
  platform: TiplinePlatform;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const qr = useQrCode(open ? platform.entryPoint : null);
  const embed = qr.data
    ? `<img src="${qr.data}" width="150" height="150" alt="${kind.name}">`
    : '';
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !next && onClose()}
      size="lg"
      title={t(`tipline.${kind.key}.dialogTitle`)}
      footer={<Button onClick={onClose}>{t('common.close')}</Button>}
    >
      <div className="flex flex-col gap-6 text-[13px] text-text">
        <div className="flex flex-col gap-1.5">
          <p>
            {t('tipline.status')}:{' '}
            <b className="font-medium text-success">{t('tipline.online')}</b>
          </p>
          <p>
            {t(`tipline.${kind.key}.connectedNumber`)}:{' '}
            <span className="text-primary">
              {platform.displayPhoneNumber ?? platform.verifiedName}
            </span>
          </p>
        </div>
        {platform.entryPoint && (
          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold">{t('tipline.entryPoint')}</h3>
            <p className="text-text-muted">
              {t(`tipline.${kind.key}.entryPointHint`)}
            </p>
            <CopyField
              label={t('tipline.entryPoint')}
              value={platform.entryPoint}
            />
          </section>
        )}
        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">{t('tipline.qr')}</h3>
          <p className="text-text-muted">{t(`tipline.${kind.key}.qrHint`)}</p>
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
                download={`${kind.key}-tipline-qr.png`}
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

/** What has to be set for a platform, for someone who has not set it up. */
function SetupDialog({
  open,
  kind,
  webhookPath,
  onClose,
}: {
  open: boolean;
  kind: PlatformKind;
  webhookPath: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !next && onClose()}
      size="lg"
      title={t(`tipline.${kind.key}.setup.title`)}
      footer={<Button onClick={onClose}>{t('common.close')}</Button>}
    >
      <div className="flex flex-col gap-4 text-[13px] leading-5 text-text">
        <p>{t(`tipline.${kind.key}.setup.intro`)}</p>
        <ul className="flex flex-col gap-1.5 font-mono text-[12px]">
          {kind.variables.map((name) => (
            <li key={name} className="rounded bg-surface px-2 py-1">
              {name}
            </li>
          ))}
        </ul>
        <p>{t(`tipline.${kind.key}.setup.webhook`)}</p>
        <code className="rounded bg-surface px-2 py-1 font-mono text-[12px]">
          {webhookPath}
        </code>
        <p className="text-text-muted">{t('tipline.setup.restart')}</p>
      </div>
    </Dialog>
  );
}

/** Switches one channel's bot on or off; while off the bot only says it is not taking claims. */
function ChannelSwitch({ kind, hint }: { kind: PlatformKind; hint: string }) {
  const { t } = useTranslation();
  const settings = useTiplineSettings();
  const { setChannelEnabled } = useTiplineActions();
  const id = `tipline-${kind.key}-enabled`;
  const enabled =
    kind.channel === 'WHATSAPP'
      ? settings.data?.whatsappEnabled
      : settings.data?.messengerEnabled;

  return (
    <div className="flex items-start gap-3">
      <Switch
        checked={!!enabled}
        disabled={!settings.data || setChannelEnabled.isPending}
        onCheckedChange={(next) =>
          setChannelEnabled.mutate({ channel: kind.channel, enabled: next })
        }
        aria-labelledby={id}
        aria-describedby={`${id}-hint`}
      />
      <div className="flex flex-col gap-1">
        <b id={id} className="text-sm font-semibold">
          {t('tipline.enabled.label', { platform: kind.name })}
        </b>
        <p id={`${id}-hint`} className="text-[13px] leading-5 text-text-muted">
          {hint}
        </p>
      </div>
    </div>
  );
}

/**
 * One messaging platform of the tipline: whether it works as the triage service last found it, whether its bot is
 * switched on, and what someone setting it up or promoting it needs (the settings to make, the entry point, a QR code).
 */
function PlatformCard({
  kind,
  platform,
  failed,
  enabled,
  check,
}: {
  kind: PlatformKind;
  platform: TiplinePlatform | undefined;
  failed: boolean;
  enabled: boolean | undefined;
  check: () => Promise<unknown>;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const [details, setDetails] = useState(false);
  const [setup, setSetup] = useState(false);
  const labelId = `tipline-${kind.key}`;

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
      {t(`tipline.${kind.key}.notConnected`)}
    </span>
  );

  return (
    <article
      aria-labelledby={labelId}
      className="flex flex-col gap-4 rounded-xl border border-line p-4"
    >
      <header className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className={cx(
              'flex size-9 items-center justify-center rounded-full',
              kind.tone,
            )}
          >
            <kind.Icon className="size-5" />
          </span>
          <b id={labelId} className="text-sm font-semibold">
            {kind.name}
          </b>
        </span>
        {badge}
      </header>
      {failed ? (
        <p className="text-[13px] text-danger">
          {t('tipline.checkFailed', { platform: kind.name })}
        </p>
      ) : platform?.online ? (
        <div className="flex flex-col gap-2">
          <Row label={t(`tipline.${kind.key}.connectedNumber`)}>
            {platform.displayPhoneNumber ?? platform.verifiedName}
          </Row>
          <Row label={t(`tipline.${kind.key}.botStatus`)}>
            {!enabled ? (
              <span className="text-warning">
                {t(`tipline.${kind.key}.botOff`)}
              </span>
            ) : (
              <span className="text-success">
                {t(`tipline.${kind.key}.botActive`)}
              </span>
            )}
          </Row>
        </div>
      ) : platform?.configured ? (
        <p className="text-[13px] leading-5 text-danger">
          {platform.error ?? t('tipline.checkFailed', { platform: kind.name })}
        </p>
      ) : platform ? (
        <p className="text-[13px] leading-5 text-text-muted">
          {t(`tipline.${kind.key}.notSetUp`)}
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
      <ChannelSwitch kind={kind} hint={t(`tipline.${kind.key}.enabledHint`)} />
      {platform && (
        <footer className="flex items-center justify-between border-t border-line pt-3 text-[13px]">
          {platform.online ? (
            <button
              type="button"
              className="text-primary hover:underline"
              onClick={() => setDetails(true)}
            >
              {t(`tipline.${kind.key}.details`)}
            </button>
          ) : (
            <button
              type="button"
              className="text-primary hover:underline"
              onClick={() => setSetup(true)}
            >
              {t('tipline.requirements')}
            </button>
          )}
          <button
            type="button"
            className="text-primary hover:underline"
            onClick={() => void check()}
          >
            {t('tipline.checkAgain')}
          </button>
        </footer>
      )}
      {platform?.online && (
        <PlatformDialog
          open={details}
          kind={kind}
          platform={platform}
          onClose={() => setDetails(false)}
        />
      )}
      {platform && (
        <SetupDialog
          open={setup}
          kind={kind}
          webhookPath={platform.webhookPath}
          onClose={() => setSetup(false)}
        />
      )}
    </article>
  );
}

function WhatsAppCard() {
  const settings = useTiplineSettings();
  const whatsapp = useTiplineWhatsapp();
  const { checkWhatsapp } = useTiplineActions();
  return (
    <PlatformCard
      kind={WHATSAPP}
      platform={whatsapp.data}
      failed={whatsapp.isError}
      enabled={settings.data?.whatsappEnabled}
      check={checkWhatsapp}
    />
  );
}

function MessengerCard() {
  const settings = useTiplineSettings();
  const messenger = useTiplineMessenger();
  const { checkMessenger } = useTiplineActions();
  return (
    <PlatformCard
      kind={MESSENGER}
      platform={messenger.data}
      failed={messenger.isError}
      enabled={settings.data?.messengerEnabled}
      check={checkMessenger}
    />
  );
}

function Platforms() {
  const { t } = useTranslation();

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
        <MessengerCard />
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
  // The messages page has something typed and not saved: moving to another part asks first
  const [unsaved, setUnsaved] = useState(false);
  const [leaving, setLeaving] = useState<Section | null>(null);
  const onDirtyChange = useCallback((dirty: boolean) => setUnsaved(dirty), []);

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
                onClick={() =>
                  unsaved && key !== section ? setLeaving(key) : setSection(key)
                }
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
            <TiplineMessages onDirtyChange={onDirtyChange} />
          )}
        </div>
      )}
      <ConfirmDialog
        open={leaving !== null}
        title={t('tipline.messages.unsaved.title')}
        confirmLabel={t('tipline.messages.unsaved.leave')}
        onClose={() => setLeaving(null)}
        onConfirm={() => {
          if (leaving) setSection(leaving);
          setLeaving(null);
        }}
      >
        {t('tipline.messages.unsaved.body')}
      </ConfirmDialog>
    </div>
  );
}

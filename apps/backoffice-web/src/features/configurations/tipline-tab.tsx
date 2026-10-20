import { Copy, MessageCircle, MessageSquare, QrCode } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/button';
import { cx } from '../../components/cx';
import { Dialog } from '../../components/dialog';
import { Switch } from '../../components/switch';
import { TextField } from '../../components/text-field';
import { useToast } from '../../components/toast-context';

const SECTIONS = ['platforms', 'menu', 'content'] as const;
type Section = (typeof SECTIONS)[number];

/** The number the sample tipline is connected to, as shown and as written in addresses. */
const NUMBER = '+232 30 968 702';
const DIGITS = NUMBER.replace(/\D/g, '');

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

function WhatsAppDialog({
  open,
  onClose,
  onDisconnect,
}: {
  open: boolean;
  onClose: () => void;
  onDisconnect: () => void;
}) {
  const { t } = useTranslation();
  const entry = `https://wa.me/${DIGITS}`;
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !next && onClose()}
      size="lg"
      title={t('tipline.whatsapp.dialogTitle')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button onClick={onDisconnect}>
            {t('tipline.whatsapp.disconnectAccount')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-6 text-[13px] text-text">
        <div className="flex flex-col gap-1.5">
          <p>
            {t('tipline.status')}:{' '}
            <b className="font-medium text-success">{t('tipline.online')}</b>
          </p>
          <p>
            {t('tipline.whatsapp.connectedNumber')}:{' '}
            <span className="text-primary">{DIGITS}</span>
          </p>
        </div>
        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">{t('tipline.entryPoint')}</h3>
          <p className="text-text-muted">{t('tipline.entryPointHint')}</p>
          <CopyField label={t('tipline.entryPoint')} value={entry} />
        </section>
        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">{t('tipline.qr')}</h3>
          <p className="text-text-muted">{t('tipline.qrHint')}</p>
          <CopyField
            label={t('tipline.qrEmbed')}
            value={`<img src="https://chart.googleapis.com/chart?chs=150x150&cht=qr&chl=${encodeURIComponent(entry)}" alt="WhatsApp">`}
          />
          <div
            role="img"
            aria-label={t('tipline.qrSample')}
            className="flex size-36 items-center justify-center rounded-lg border border-line bg-surface text-slate-400"
          >
            <QrCode aria-hidden="true" className="size-20" />
          </div>
        </section>
      </div>
    </Dialog>
  );
}

function Platforms() {
  const { t } = useTranslation();
  const toast = useToast();
  const [whatsapp, setWhatsapp] = useState(true);
  const [details, setDetails] = useState(false);
  const [paused, setPaused] = useState(false);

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
            {whatsapp ? (
              <span className="rounded bg-success px-2 py-0.5 text-xs font-semibold text-white">
                {t('tipline.online')}
              </span>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                className="h-7 border-primary text-primary"
                onClick={() => setWhatsapp(true)}
              >
                {t('tipline.connect')}
              </Button>
            )}
          </header>
          {whatsapp ? (
            <>
              <div className="flex flex-col gap-2">
                <Row label={t('tipline.whatsapp.connectedNumber')}>
                  {NUMBER}
                </Row>
                <Row label={t('tipline.whatsapp.botStatus')}>
                  <span className="text-success">
                    {t('tipline.whatsapp.botActive')}
                  </span>
                </Row>
              </div>
              <footer className="flex items-center justify-between border-t border-line pt-3 text-[13px]">
                <button
                  type="button"
                  className="text-primary hover:underline"
                  onClick={() => setDetails(true)}
                >
                  {t('tipline.whatsapp.details')}
                </button>
                <button
                  type="button"
                  className="text-danger hover:underline"
                  onClick={() => setDetails(true)}
                >
                  {t('tipline.disconnect')}
                </button>
              </footer>
            </>
          ) : (
            <p className="text-[13px] text-text-muted">
              {t('tipline.whatsapp.notConnected')}
            </p>
          )}
        </article>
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
      <div className="flex items-start gap-3">
        <Switch
          checked={paused}
          onCheckedChange={setPaused}
          aria-labelledby="tipline-pause"
          aria-describedby="tipline-pause-hint"
        />
        <div className="flex flex-col gap-1">
          <b id="tipline-pause" className="text-sm font-semibold">
            {t('tipline.pause.title')}
          </b>
          <p
            id="tipline-pause-hint"
            className="text-[13px] leading-5 text-text-muted"
          >
            {t('tipline.pause.hint')}
          </p>
        </div>
      </div>
      <WhatsAppDialog
        open={details}
        onClose={() => setDetails(false)}
        onDisconnect={() => {
          setWhatsapp(false);
          setDetails(false);
          toast.success(t('tipline.whatsapp.disconnected'));
        }}
      />
    </section>
  );
}

/**
 * Configurations / Tipline: how the tipline is set up. Platforms is drawn from the design with sample data, as no
 * tipline settings exist in the API yet; Main Menu and Bot Content & Translations have no design frames yet.
 */
export function TiplineTab() {
  const { t } = useTranslation();
  const [section, setSection] = useState<Section>('platforms');

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold text-ink-soft">
          {t('tipline.title')}
        </h2>
        <p className="text-sm text-text-muted">{t('tipline.hint')}</p>
      </div>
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
        ) : (
          <section className="rounded-xl border border-line bg-white p-6 text-sm text-text-muted">
            {t('tipline.notYet', { name: t(`tipline.sections.${section}`) })}
          </section>
        )}
      </div>
    </div>
  );
}

import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { AppConfig } from '../config/configuration';
import { DigestRun } from '../database/entities/digest-run.entity';
import { MailService } from '../mail/mail.service';
import { DigestSource } from './digest-source';
import { digestEmail } from './email-templates';

const CHECK_EVERY_MS = 60_000;
/** A digest that is missed by more than this (the app was down) is skipped rather than sent late. */
const LATE_BY_MINUTES = 120;
/** The newest fact-checks it lists, and how many addresses one message goes to. */
const MAX_ITEMS = 50;
const BATCH_SIZE = 50;
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_ERROR_LENGTH = 500;

/** The date and the minutes since midnight, as a clock in the time zone shows them. */
export function localTime(
  now: Date,
  timeZone: string,
): { date: string; minutes: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(now)
      .map((part) => [part.type, part.value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

/**
 * Once a day, at the configured time, emails the subscribers a list of what was fact-checked in the
 * last 24 hours. Each day is claimed in the database before anything is sent, so several instances of
 * the app, or a restart, never send a day's digest twice. A day with nothing to report sends nothing.
 */
@Injectable()
export class DigestService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DigestService.name);
  private timer: NodeJS.Timeout | null = null;
  private busy = false;

  constructor(
    @InjectRepository(DigestRun) private readonly runs: Repository<DigestRun>,
    private readonly source: DigestSource,
    private readonly mail: MailService,
    private readonly audit: AuditService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  onModuleInit(): void {
    if (!this.isEnabled()) {
      this.logger.log(
        'The subscriber digest is switched off: it needs email, the WordPress site and SUBSCRIBE_API_KEY',
      );
      return;
    }
    const { time, timezone } = this.config.get('digest', { infer: true });
    this.logger.log(`The subscriber digest is sent at ${time} (${timezone})`);
    this.timer = setInterval(() => void this.tick(), CHECK_EVERY_MS);
    void this.tick();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  isEnabled(): boolean {
    const { subscribersApiKey } = this.config.get('digest', { infer: true });
    return (
      this.mail.isConfigured() &&
      this.source.isConfigured() &&
      !!subscribersApiKey
    );
  }

  /**
   * Sends today's digest if it is due and nobody has started it. Gives whether this call sent (or
   * decided there was nothing to send for) the day's digest.
   */
  async tick(now: Date = new Date()): Promise<boolean> {
    if (this.busy || !this.isEnabled()) return false;
    const { time, timezone } = this.config.get('digest', { infer: true });
    const [hours, minutes] = time.split(':').map(Number);
    const due = hours * 60 + minutes;
    const local = localTime(now, timezone);
    if (local.minutes < due || local.minutes >= due + LATE_BY_MINUTES) {
      return false;
    }

    this.busy = true;
    try {
      if (!(await this.claim(local.date))) return false;
      await this.run(local.date, now);
      return true;
    } catch (error) {
      this.logger.error(
        `The digest for ${local.date} failed: ${(error as Error).message}`,
      );
      return false;
    } finally {
      this.busy = false;
    }
  }

  /** Writes the day's row, which only one caller can do. */
  private async claim(date: string): Promise<boolean> {
    const result = await this.runs
      .createQueryBuilder()
      .insert()
      .values({ runDate: date })
      .orIgnore()
      .returning('"runDate"')
      .execute();
    return Array.isArray(result.raw) && result.raw.length > 0;
  }

  private async run(date: string, now: Date): Promise<void> {
    const { language } = this.config.get('publishing', { infer: true });
    const { timezone } = this.config.get('digest', { infer: true });
    let subscribers: string[] = [];
    let items: Awaited<ReturnType<DigestSource['itemsSince']>> = [];
    try {
      [subscribers, items] = await Promise.all([
        this.source.subscribers(),
        this.source.itemsSince(new Date(now.getTime() - DAY_MS)),
      ]);
      subscribers = [
        ...new Set(subscribers.map((address) => address.trim().toLowerCase())),
      ].filter(Boolean);
      items = items.slice(0, MAX_ITEMS);

      if (subscribers.length && items.length) {
        const format = new Intl.DateTimeFormat(language, {
          dateStyle: 'long',
          timeZone: timezone,
        });
        const email = digestEmail({
          language,
          items: items.map((item) => ({
            title: item.title,
            link: item.link,
            thumbnailUrl: item.thumbnailUrl,
            date: format.format(item.publishedAt),
          })),
        });
        for (let at = 0; at < subscribers.length; at += BATCH_SIZE) {
          await this.mail.send({
            ...email,
            bcc: subscribers.slice(at, at + BATCH_SIZE),
          });
        }
      }
      await this.runs.update(
        { runDate: date },
        {
          finishedAt: new Date(),
          subscribers: subscribers.length,
          items: items.length,
        },
      );
      if (subscribers.length && items.length) {
        await this.audit.record({
          by: null,
          action: 'digest.sent',
          entityType: 'digest',
          entityId: date,
          changes: { subscribers: subscribers.length, items: items.length },
        });
      }
    } catch (error) {
      await this.runs.update(
        { runDate: date },
        {
          finishedAt: new Date(),
          subscribers: subscribers.length,
          items: items.length,
          error: (error as Error).message.slice(0, MAX_ERROR_LENGTH),
        },
      );
      throw error;
    }
  }
}

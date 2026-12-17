import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { AppConfig } from '../config/configuration';
import { Intake, Story } from '@iverify/backoffice-db';
import { MailService } from '../mail/mail.service';
import { submitterEmail } from './email-templates';

/**
 * Tells the people who sent in a claim that it has been fact-checked and where to read the result.
 * A sender is told once, however many times the story is published again, and a failure to email
 * never stops a story being published.
 */
@Injectable()
export class SubmitterNotifier {
  private readonly logger = new Logger(SubmitterNotifier.name);

  constructor(
    @InjectRepository(Intake) private readonly intakes: Repository<Intake>,
    private readonly mail: MailService,
    private readonly audit: AuditService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  /**
   * Emails every sender of the story's intakes who has not been told yet. Gives how many were. What came of it is
   * kept in the audit log, so the story can show it (see `submitterNoticeOf`): `story.submitters_notified` when some
   * have been told (to how many in all, and how many could not be reached this time),
   * `story.submitters_not_notified` when nobody has been and there is a reason to say so: email is not set up, the
   * claim came with no address, or sending failed. Nothing is recorded when the senders were all told before, so an
   * earlier "sent" is not hidden by a later publication.
   */
  async storyPublished(story: Story, address: string | null): Promise<number> {
    const withAddress = await this.intakes
      .createQueryBuilder('intake')
      .where('intake.storyId = :id', { id: story.id })
      .andWhere('intake.senderEmail IS NOT NULL')
      .andWhere("intake.senderEmail <> ''")
      .getMany();
    const waiting = withAddress.filter((intake) => !intake.publishedNotifiedAt);
    // Everyone was told before: nothing to send, and nothing to record over what was said then
    if (withAddress.length && !waiting.length) return 0;
    if (!this.mail.isConfigured()) {
      await this.notNotified(story, 'not_configured');
      return 0;
    }
    if (!withAddress.length) {
      await this.notNotified(story, 'no_address');
      return 0;
    }
    // Who has been told so far, at an earlier publication
    const reached = new Set(
      withAddress.filter((intake) => intake.publishedNotifiedAt).map(addressOf),
    );
    if (!address) {
      // Nothing to point the reader to: nobody is told, and it is said
      await this.outcome(story, {
        told: 0,
        total: reached.size,
        failed: new Set(waiting.map(addressOf)).size,
        reason: 'no_link',
      });
      return 0;
    }

    // Several intakes can come from one person: they get one email
    const byEmail = new Map<string, Intake[]>();
    for (const intake of waiting) {
      const key = addressOf(intake);
      byEmail.set(key, [...(byEmail.get(key) ?? []), intake]);
    }

    const { language, timezone } = {
      language: this.config.get('publishing', { infer: true }).language,
      timezone: this.config.get('digest', { infer: true }).timezone,
    };
    const date = new Intl.DateTimeFormat(language, {
      dateStyle: 'long',
      timeZone: timezone,
    }).format(new Date());
    const email = submitterEmail({
      language,
      title: story.title,
      link: address,
      date,
    });

    let told = 0;
    let failed = 0;
    let code: number | undefined;
    for (const [recipient, rows] of byEmail) {
      const ids = rows.map((row) => row.id);
      // The sender is marked as told before the email goes, in one statement that only takes the rows nobody has taken:
      // of two people pressing "Send again" at the same moment (or two instances) only one gets to send
      try {
        const claim = await this.intakes.update(
          { id: In(ids), publishedNotifiedAt: IsNull() },
          { publishedNotifiedAt: new Date() },
        );
        if (claim?.affected === 0) {
          reached.add(recipient);
          continue;
        }
      } catch (error) {
        // Without the mark the email could go twice, so it does not go
        failed += 1;
        this.logger.warn(
          `${story.storyId}: a submitter was not emailed, as it could not be noted: ${withoutAddresses((error as Error).message)}`,
        );
        continue;
      }
      try {
        await this.mail.send({ ...email, to: recipient });
      } catch (error) {
        failed += 1;
        code = (error as { responseCode?: number }).responseCode;
        // The address is not logged: it is the sender's contact detail
        this.logger.warn(
          `${story.storyId}: could not email a submitter: ${withoutAddresses((error as Error).message)}`,
        );
        // Not told after all: the mark is taken off, so the next try can reach them
        try {
          await this.intakes.update(
            { id: In(ids) },
            { publishedNotifiedAt: null },
          );
        } catch (undoError) {
          this.logger.warn(
            `${story.storyId}: a submitter who was not reached could not be put back to be told: ${withoutAddresses((undoError as Error).message)}`,
          );
        }
        continue;
      }
      told += 1;
      reached.add(recipient);
    }
    await this.outcome(story, {
      told,
      total: reached.size,
      failed,
      reason: 'failed',
      code,
    });
    return told;
  }

  /**
   * Records what came of a run. Once anyone has been told, now or at an earlier publication, the story says to how
   * many, with those who could not be reached this time. Otherwise it says why nobody was. What the mail server said
   * is not kept, since it can quote the address: only its response code.
   */
  private async outcome(
    story: Story,
    run: {
      told: number;
      total: number;
      failed: number;
      reason: 'failed' | 'no_link';
      code?: number;
    },
  ): Promise<void> {
    const { told, total, failed, reason, code } = run;
    if (!total) {
      if (failed) {
        await this.notNotified(story, reason, {
          failed,
          ...(code ? { code } : {}),
        });
      }
      return;
    }
    await this.audit.record({
      by: null,
      action: 'story.submitters_notified',
      entityType: 'story',
      entityId: story.id,
      changes: {
        storyId: story.storyId,
        count: told,
        total,
        ...(failed ? { failed } : {}),
        ...(code ? { code } : {}),
      },
    });
  }

  private async notNotified(
    story: Story,
    reason: 'not_configured' | 'no_address' | 'no_link' | 'failed',
    more: { failed?: number; code?: number } = {},
  ): Promise<void> {
    await this.audit.record({
      by: null,
      action: 'story.submitters_not_notified',
      entityType: 'story',
      entityId: story.id,
      changes: { storyId: story.storyId, reason, ...more },
    });
  }
}

const addressOf = (intake: Intake): string =>
  (intake.senderEmail as string).trim().toLowerCase();

/** What the mail server said with anything that looks like an email address taken out, for the server log. */
const withoutAddresses = (message: string): string =>
  message
    .replace(/"[^"]*"@[^\s<>]+/g, '[address]')
    .replace(/[^\s<>]+@[^\s<>]+/g, '[address]')
    .slice(0, 200);

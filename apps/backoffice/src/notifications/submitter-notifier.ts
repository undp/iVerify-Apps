import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { AppConfig } from '../config/configuration';
import { Intake } from '../database/entities/intake.entity';
import { Story } from '../database/entities/story.entity';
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

  /** Emails every sender of the story's intakes who has not been told yet. Gives how many were. */
  async storyPublished(story: Story, address: string | null): Promise<number> {
    if (!address || !this.mail.isConfigured()) return 0;

    const waiting = await this.intakes
      .createQueryBuilder('intake')
      .where('intake.storyId = :id', { id: story.id })
      .andWhere('intake.senderEmail IS NOT NULL')
      .andWhere("intake.senderEmail <> ''")
      .andWhere('intake.publishedNotifiedAt IS NULL')
      .getMany();
    if (!waiting.length) return 0;

    // Several intakes can come from one person: they get one email
    const byEmail = new Map<string, Intake[]>();
    for (const intake of waiting) {
      const key = (intake.senderEmail as string).trim().toLowerCase();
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
    for (const [recipient, rows] of byEmail) {
      try {
        await this.mail.send({ ...email, to: recipient });
        await this.intakes.update(
          { id: In(rows.map((row) => row.id)) },
          { publishedNotifiedAt: new Date() },
        );
        told += 1;
      } catch (error) {
        // The address is not logged: it is the sender's contact detail
        this.logger.warn(
          `${story.storyId}: could not email a submitter: ${(error as Error).message}`,
        );
      }
    }
    if (told) {
      await this.audit.record({
        by: null,
        action: 'story.submitters_notified',
        entityType: 'story',
        entityId: story.id,
        changes: { storyId: story.storyId, count: told },
      });
    }
    return told;
  }
}

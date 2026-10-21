import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { Caller } from '../common/caller';
import { IdCountersService } from '../common/id-counters.service';
import { isUuid } from '../common/uuid';
import { Page, PageInput, pageWindow } from '../common/paging';
import { Intake, IntakeState } from '../database/entities/intake.entity';
import { normaliseUrl } from './url-normaliser';

export const INTAKE_LIMITS = {
  channel: 30,
  url: 2000,
  description: 20000,
  title: 300,
  email: 320,
  externalReference: 200,
  attachments: 20,
  rejectionReason: 1000,
};

/** A channel name: lower case letters, digits, hyphens and underscores, so new channels need no code change. */
export const CHANNEL_PATTERN = /^[a-z][a-z0-9_-]{1,29}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/**
 * INTAKE-2026-0001: the year and the number counted within it, at least four digits. The digits only
 * set a minimum width, so the 10,000th intake of a year is INTAKE-2026-10000 and there is no limit.
 */
export const formatIntakeId = (year: number, number: number): string =>
  `INTAKE-${year}-${String(number).padStart(4, '0')}`;

const INTAKE_ID_PATTERN = /^INTAKE-\d{4}-\d{4,}$/i;
const SIMILAR_LIMIT = 20;
/** A little slack for clocks that differ between the sender and this server */
const FUTURE_TOLERANCE_MS = 24 * 60 * 60 * 1000;

/** What the triage service sends for each submission it forwards. */
export interface IntakeRequest {
  channel: string;
  url?: string | null;
  content?: string | null;
  title?: string | null;
  email?: string | null;
  attachmentUrls?: string[] | null;
  externalReference?: string | null;
  receivedAt?: Date | null;
}

export interface IntakeFilter {
  state?: IntakeState;
  channel?: string;
  /** Matches the Intake ID, the text and the link */
  search?: string;
  from?: Date;
  to?: Date;
}

/** A file the tipline kept itself, as it is referred to in an intake (see `GET /tipline/media/:id`) */
const TIPLINE_MEDIA = /^\/tipline\/media\/[A-Za-z0-9._%=-]+$/;

const isWebAddress = (text: string): boolean => {
  try {
    const { protocol } = new URL(text);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
};

const trimmed = (value: string | null | undefined): string | null =>
  value?.trim() || null;

@Injectable()
export class IntakeService {
  constructor(
    @InjectRepository(Intake) private readonly intakes: Repository<Intake>,
    private readonly counters: IdCountersService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Records a submission as a new intake with the next Intake ID. A request that repeats a channel and
   * external reference already seen (a retry) returns the intake it created the first time.
   */
  async receive(
    request: IntakeRequest,
  ): Promise<{ intake: Intake; created: boolean }> {
    const fields = this.validate(request);

    if (fields.externalReference) {
      const existing = await this.findByReference(
        fields.channel,
        fields.externalReference,
      );
      if (existing) return { intake: existing, created: false };
    }

    try {
      const intake = await this.intakes.manager.transaction(async (manager) => {
        const now = new Date();
        const number = await this.counters.next(
          `intake-${now.getUTCFullYear()}`,
          manager,
        );
        return manager.save(
          manager.create(Intake, {
            ...fields,
            intakeId: formatIntakeId(now.getUTCFullYear(), number),
            state: 'new',
          }),
        );
      });
      return { intake, created: true };
    } catch (error) {
      // Two copies of the same request arrived together: the unique key let one in
      if (fields.externalReference && isUniqueViolation(error)) {
        const existing = await this.findByReference(
          fields.channel,
          fields.externalReference,
        );
        if (existing) return { intake: existing, created: false };
      }
      throw error;
    }
  }

  /** Newest first. */
  async list(
    filter: IntakeFilter = {},
    page?: PageInput,
  ): Promise<Page<Intake>> {
    const query = this.intakes.createQueryBuilder('intake');
    if (filter.state) {
      query.andWhere('intake.state = :state', { state: filter.state });
    }
    if (filter.channel) {
      query.andWhere('intake.channel = :channel', {
        channel: filter.channel.trim().toLowerCase(),
      });
    }
    if (filter.from) {
      query.andWhere('intake.receivedAt >= :from', { from: filter.from });
    }
    if (filter.to) {
      query.andWhere('intake.receivedAt <= :to', { to: filter.to });
    }
    const search = filter.search?.trim();
    if (search) {
      query.andWhere(
        `(intake.intakeId ILIKE :search OR intake.description ILIKE :search OR intake.url ILIKE :search OR intake.title ILIKE :search)`,
        { search: `%${search.replace(/[\\%_]/g, '\\$&')}%` },
      );
    }

    const window = pageWindow(page);
    const [items, total] = await query
      .orderBy('intake.receivedAt', 'DESC')
      .addOrderBy('intake.id', 'ASC')
      .take(window.take)
      .skip(window.skip)
      .getManyAndCount();
    return { items, total };
  }

  /** By its database ID or by its Intake ID (INTAKE-2026-0412). */
  async get(idOrIntakeId: string): Promise<Intake> {
    const key = idOrIntakeId.trim();
    const where = INTAKE_ID_PATTERN.test(key)
      ? { intakeId: key.toUpperCase() }
      : isUuid(key)
        ? { id: key }
        : null;
    const intake = where ? await this.intakes.findOne({ where }) : null;
    if (!intake) throw new NotFoundException('Intake not found');
    return intake;
  }

  /** Other intakes that sent the same link, newest first. */
  async similar(idOrIntakeId: string): Promise<Intake[]> {
    const intake = await this.get(idOrIntakeId);
    if (!intake.normalisedUrl) return [];
    return this.intakes
      .createQueryBuilder('other')
      .where('other.normalisedUrl = :url', { url: intake.normalisedUrl })
      .andWhere('other.id <> :id', { id: intake.id })
      .orderBy('other.receivedAt', 'DESC')
      .take(SIMILAR_LIMIT)
      .getMany();
  }

  /** Only a new intake can be rejected. The reason is optional. */
  async reject(
    id: string,
    reason: string | null | undefined,
    by: Caller,
  ): Promise<Intake> {
    const text = reason?.trim() || null;
    if (text && text.length > INTAKE_LIMITS.rejectionReason) {
      throw new BadRequestException(
        `The reason must be at most ${INTAKE_LIMITS.rejectionReason} characters`,
      );
    }
    const intake = await this.get(id);
    if (intake.state !== 'new') {
      throw new ConflictException(
        `${intake.intakeId} has already been ${intake.state}`,
      );
    }

    const decidedAt = new Date();
    await this.intakes.manager.transaction(async (manager) => {
      // The state is in the condition, so two people deciding at once cannot both succeed
      const result = await manager.update(
        Intake,
        { id: intake.id, state: 'new' },
        {
          state: 'rejected',
          decidedAt,
          decidedById: by.user.id,
          decidedByName: by.user.name,
          rejectionReason: text,
        },
      );
      if (!result.affected) {
        throw new ConflictException(
          `${intake.intakeId} has already been decided`,
        );
      }
      await this.audit.record(
        {
          by,
          action: 'intake.rejected',
          entityType: 'intake',
          entityId: intake.id,
          reason: text,
          changes: { intakeId: intake.intakeId, channel: intake.channel },
        },
        manager,
      );
    });
    return this.get(intake.id);
  }

  /**
   * Marks the intakes admitted into the story, in the transaction that creates the story. Every one
   * must still be new: if someone decided any of them first, the whole admission fails.
   */
  async admitInto(
    intakes: Intake[],
    storyId: string,
    by: Caller,
    manager: EntityManager,
  ): Promise<void> {
    const decision = {
      state: 'admitted',
      storyId,
      decidedAt: new Date(),
      decidedById: by.user.id,
      decidedByName: by.user.name,
    };
    for (const intake of intakes) {
      const result = await manager.update(
        Intake,
        { id: intake.id, state: 'new' },
        decision,
      );
      if (!result.affected) {
        throw new ConflictException(
          `${intake.intakeId} has already been decided`,
        );
      }
    }
  }

  /** The intakes admitted into a story, oldest first. */
  forStory(storyIds: string[]): Promise<Intake[]> {
    if (!storyIds.length) return Promise.resolve([]);
    return this.intakes
      .createQueryBuilder('intake')
      .where('intake.storyId IN (:...storyIds)', { storyIds })
      .orderBy('intake.receivedAt', 'ASC')
      .getMany();
  }

  /** Puts a rejected intake back among the new ones, for when it was rejected by mistake. */
  async restore(id: string, by: Caller): Promise<Intake> {
    const intake = await this.get(id);
    if (intake.state !== 'rejected') {
      throw new ConflictException(`${intake.intakeId} has not been rejected`);
    }

    await this.intakes.manager.transaction(async (manager) => {
      const result = await manager.update(
        Intake,
        { id: intake.id, state: 'rejected' },
        {
          state: 'new',
          decidedAt: null,
          decidedById: null,
          decidedByName: null,
          rejectionReason: null,
        },
      );
      if (!result.affected) {
        throw new ConflictException(
          `${intake.intakeId} has already been restored`,
        );
      }
      await this.audit.record(
        {
          by,
          action: 'intake.restored',
          entityType: 'intake',
          entityId: intake.id,
          changes: {
            intakeId: intake.intakeId,
            channel: intake.channel,
            // What the rejection said, since restoring clears it from the intake
            rejectedBy: intake.decidedByName,
            rejectionReason: intake.rejectionReason,
          },
        },
        manager,
      );
    });
    return this.get(intake.id);
  }

  /**
   * When the newest intake of a channel was received, or null when the channel has none. The radio import asks for it
   * so it goes on from where it stopped.
   */
  async latestReceivedAt(channel: string): Promise<Date | null> {
    const latest = await this.intakes.findOne({
      where: { channel: channel.trim().toLowerCase() },
      order: { receivedAt: 'DESC' },
      select: { id: true, receivedAt: true },
    });
    return latest?.receivedAt ?? null;
  }

  private findByReference(channel: string, externalReference: string) {
    return this.intakes.findOne({ where: { channel, externalReference } });
  }

  private validate(request: IntakeRequest) {
    const channel = request.channel?.trim().toLowerCase();
    if (!channel || !CHANNEL_PATTERN.test(channel)) {
      throw new BadRequestException(
        'The channel must be 2 to 30 characters: lower case letters, digits, hyphens and underscores, starting with a letter',
      );
    }

    const url = trimmed(request.url);
    if (url && (url.length > INTAKE_LIMITS.url || !normaliseUrl(url))) {
      throw new BadRequestException('The url must be a web address');
    }
    const description = request.content?.trim() ?? '';
    if (description.length > INTAKE_LIMITS.description) {
      throw new BadRequestException(
        `The content must be at most ${INTAKE_LIMITS.description} characters`,
      );
    }
    const attachmentUrls = (request.attachmentUrls ?? []).map((address) =>
      address.trim(),
    );
    if (attachmentUrls.length > INTAKE_LIMITS.attachments) {
      throw new BadRequestException(
        `At most ${INTAKE_LIMITS.attachments} attachments are accepted`,
      );
    }
    for (const address of attachmentUrls) {
      if (
        address.length > INTAKE_LIMITS.url ||
        !(isWebAddress(address) || TIPLINE_MEDIA.test(address))
      ) {
        throw new BadRequestException(
          'Every attachment must be given as a web address',
        );
      }
    }
    if (!url && !description && !attachmentUrls.length) {
      throw new BadRequestException(
        'Send at least a url, some content or an attachment',
      );
    }

    const title = trimmed(request.title);
    if (title && title.length > INTAKE_LIMITS.title) {
      throw new BadRequestException(
        `The title must be at most ${INTAKE_LIMITS.title} characters`,
      );
    }
    const email = trimmed(request.email)?.toLowerCase() ?? null;
    // The sender may have mistyped it; an unusable address is dropped rather than failing the intake
    const senderEmail =
      email && email.length <= INTAKE_LIMITS.email && EMAIL_PATTERN.test(email)
        ? email
        : null;
    const externalReference = trimmed(request.externalReference);
    if (
      externalReference &&
      externalReference.length > INTAKE_LIMITS.externalReference
    ) {
      throw new BadRequestException(
        `The external reference must be at most ${INTAKE_LIMITS.externalReference} characters`,
      );
    }

    if (request.receivedAt && Number.isNaN(request.receivedAt.getTime())) {
      throw new BadRequestException('The received time is not a valid date');
    }
    // A time in the future (beyond clock differences) cannot be right, so the arrival time is used
    const now = Date.now();
    const receivedAt =
      request.receivedAt &&
      request.receivedAt.getTime() <= now + FUTURE_TOLERANCE_MS
        ? request.receivedAt
        : new Date(now);

    return {
      channel,
      url,
      normalisedUrl: normaliseUrl(url),
      description,
      title,
      attachmentUrls,
      senderEmail,
      externalReference,
      receivedAt,
    };
  }
}

/** PostgreSQL error 23505: a unique key refused a second row. */
const isUniqueViolation = (error: unknown): boolean =>
  (error as { driverError?: { code?: string } })?.driverError?.code === '23505';

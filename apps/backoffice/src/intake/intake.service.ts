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
import { isUuid } from '../common/uuid';
import { Page, PageInput, pageWindow } from '../common/paging';
import { Intake, INTAKE_LIMITS, IntakeState } from '@iverify/backoffice-db';

const INTAKE_ID_PATTERN = /^INTAKE-\d{4}-\d{4,}$/i;
const SIMILAR_LIMIT = 20;

export interface IntakeFilter {
  state?: IntakeState;
  channel?: string;
  /** Matches the Intake ID, the text and the link */
  search?: string;
  from?: Date;
  to?: Date;
}

@Injectable()
export class IntakeService {
  constructor(
    @InjectRepository(Intake) private readonly intakes: Repository<Intake>,
    private readonly audit: AuditService,
  ) {}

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
}

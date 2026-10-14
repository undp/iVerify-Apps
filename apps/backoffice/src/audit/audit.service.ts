import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { Caller } from '../common/caller';
import { Page, PageInput, pageWindow } from '../common/paging';
import { AuditEvent } from '../database/entities/audit-event.entity';

export interface AuditInput {
  /** Who did it; null when the system did, for example creating the first Admin at start-up */
  by: Caller | null;
  /** What happened, as noun.verb: user.created, role.updated, story.published */
  action: string;
  entityType: string;
  entityId: string;
  reason?: string | null;
  /** What changed. Must never hold passwords, tokens or hashes. */
  changes?: Record<string, unknown> | null;
}

export interface AuditFilter {
  entityType?: string;
  entityId?: string;
  actorId?: string;
  /** An exact action, or a prefix ending in a dot such as "user." for every user action */
  action?: string;
  from?: Date;
  to?: Date;
}

/** The audit log: who changed what, when, and why. Rows can only be added. */
@Injectable()
export class AuditService {
  constructor(
    @InjectRepository(AuditEvent)
    private readonly events: Repository<AuditEvent>,
  ) {}

  /**
   * Adds an event. Pass the manager of the transaction that makes the change, so the change and its
   * record are saved together or not at all.
   */
  async record(input: AuditInput, manager?: EntityManager): Promise<void> {
    const repository = manager
      ? manager.getRepository(AuditEvent)
      : this.events;
    await repository.insert({
      actorId: input.by?.user.id ?? null,
      actorName: input.by?.user.name ?? null,
      actorEmail: input.by?.user.email ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      reason: input.reason ?? null,
      changes: input.changes ?? null,
      ip: input.by?.ip ?? null,
    });
  }

  /**
   * Every event of one record, oldest first, with no paging and no filter on who is asking: for the
   * pages of the record itself (a story's timeline), not for the audit log screen.
   */
  forEntity(entityType: string, entityId: string): Promise<AuditEvent[]> {
    return this.events.find({
      where: { entityType, entityId },
      order: { occurredAt: 'ASC', id: 'ASC' },
    });
  }

  /** Newest first. */
  async list(
    filter: AuditFilter = {},
    page?: PageInput,
  ): Promise<Page<AuditEvent>> {
    const query = this.events.createQueryBuilder('event');

    if (filter.entityType)
      query.andWhere('event.entityType = :entityType', {
        entityType: filter.entityType,
      });
    if (filter.entityId)
      query.andWhere('event.entityId = :entityId', {
        entityId: filter.entityId,
      });
    if (filter.actorId)
      query.andWhere('event.actorId = :actorId', { actorId: filter.actorId });
    if (filter.action) {
      if (filter.action.endsWith('.')) {
        query.andWhere('event.action LIKE :actionPrefix', {
          actionPrefix: `${filter.action.replace(/[\\%_]/g, '\\$&')}%`,
        });
      } else {
        query.andWhere('event.action = :action', { action: filter.action });
      }
    }
    if (filter.from)
      query.andWhere('event.occurredAt >= :from', { from: filter.from });
    if (filter.to) query.andWhere('event.occurredAt <= :to', { to: filter.to });

    const [items, total] = await query
      .orderBy('event.occurredAt', 'DESC')
      .addOrderBy('event.id', 'ASC')
      .take(pageWindow(page).take)
      .skip(pageWindow(page).skip)
      .getManyAndCount();
    return { items, total };
  }
}

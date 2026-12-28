import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { UserNotification } from '@iverify/backoffice-db';
import { In, IsNull, LessThan, Repository } from 'typeorm';

/** What happened. The screen words each in the person's language. */
export const NOTIFICATION_KINDS = [
  'story_assigned',
  'story_ready_for_review',
  'story_final_approval',
  'story_returned',
  'story_withdrawn',
  'story_sensitive',
  'story_published',
  'story_unpublished',
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

/** The facts of a notification; every value is text or nothing. */
export interface NotificationFacts {
  storyNumber: string;
  storyTitle: string;
  /** Who did it */
  byName?: string | null;
  /** The remark that came with it, for a story sent back or taken off the site */
  remark?: string | null;
  /** The status the story was moved to */
  toStatus?: string | null;
}

/** How long a notification is kept. A person who has not looked in three months does not need it. */
const KEEP_DAYS = 90;
const DEFAULT_LIMIT = 30;
export const MAX_LIMIT = 100;

export interface NotificationPage {
  items: UserNotification[];
  unreadCount: number;
}

/**
 * The notifications of each person: what happened to the stories they work on and what is waiting for them. They are
 * made by the story workflow and never get in its way: one that cannot be saved is logged and the work goes on.
 */
@Injectable()
export class InboxService {
  private readonly logger = new Logger(InboxService.name);

  constructor(
    @InjectRepository(UserNotification)
    private readonly notifications: Repository<UserNotification>,
  ) {}

  /** Tells each of the people, once, however many times they are listed. */
  async notify(
    userIds: string[],
    kind: NotificationKind,
    facts: NotificationFacts,
  ): Promise<void> {
    const recipients = [...new Set(userIds.filter(Boolean))];
    if (!recipients.length) return;
    const payload = Object.fromEntries(
      Object.entries(facts).map(([key, value]) => [key, value ?? null]),
    ) as Record<string, string | null>;
    try {
      await this.notifications.insert(
        recipients.map((userId) => ({ userId, kind, payload })),
      );
      const cutoff = new Date(Date.now() - KEEP_DAYS * 24 * 60 * 60 * 1000);
      await this.notifications.delete({
        userId: In(recipients),
        createdAt: LessThan(cutoff),
      });
    } catch (error) {
      this.logger.warn(
        `Could not save the ${kind} notification: ${(error as Error).message}`,
      );
    }
  }

  /** The newest first, and how many have not been read. */
  async list(userId: string, limit = DEFAULT_LIMIT): Promise<NotificationPage> {
    const [items, unreadCount] = await Promise.all([
      this.notifications.find({
        where: { userId },
        order: { createdAt: 'DESC' },
        take: Math.min(
          Math.max(Math.trunc(limit) || DEFAULT_LIMIT, 1),
          MAX_LIMIT,
        ),
      }),
      this.notifications.count({ where: { userId, readAt: IsNull() } }),
    ]);
    return { items, unreadCount };
  }

  /** Only the person's own notification can be marked; someone else's is left alone. */
  async markRead(userId: string, id: string): Promise<void> {
    await this.notifications.update(
      { id, userId, readAt: IsNull() },
      { readAt: new Date() },
    );
  }

  async markAllRead(userId: string): Promise<void> {
    await this.notifications.update(
      { userId, readAt: IsNull() },
      { readAt: new Date() },
    );
  }
}

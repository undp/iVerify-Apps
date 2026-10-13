import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Page, PageInput, pageWindow } from '../common/paging';
import { AppConfig } from '../config/configuration';
import { SecurityEvent } from '../database/entities/security-event.entity';

const PURGE_EVERY_MS = 60 * 60 * 1000;

export type SecurityEventType =
  | 'login.succeeded'
  | 'login.failed'
  | 'login.blocked'
  | 'logout'
  | 'password.changed'
  | 'password.change_failed'
  | 'password.change_blocked'
  | 'token.reuse_detected';

export interface SecurityInput {
  type: SecurityEventType;
  userId?: string | null;
  ip?: string | null;
  details?: Record<string, unknown> | null;
}

export interface SecurityFilter {
  type?: string;
  userId?: string;
  ip?: string;
  from?: Date;
  to?: Date;
}

/**
 * The security log: logins, blocks and password changes. A problem writing to it is logged but never
 * stops the request, so a full disk cannot lock everybody out. Entries are deleted after
 * SECURITY_LOG_RETENTION_DAYS.
 */
@Injectable()
export class SecurityLogService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(SecurityLogService.name);
  private purgeTimer?: NodeJS.Timeout;

  constructor(
    @InjectRepository(SecurityEvent)
    private readonly events: Repository<SecurityEvent>,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  onApplicationBootstrap(): void {
    void this.purgeExpired();
    this.purgeTimer = setInterval(
      () => void this.purgeExpired(),
      PURGE_EVERY_MS,
    );
    this.purgeTimer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.purgeTimer);
  }

  async record(input: SecurityInput): Promise<void> {
    try {
      await this.events.insert({
        type: input.type,
        userId: input.userId ?? null,
        ip: input.ip ?? null,
        details: input.details ?? null,
      });
    } catch (error) {
      this.logger.error(
        `Could not record security event ${input.type}: ${error}`,
      );
    }
  }

  /** Newest first. */
  async list(
    filter: SecurityFilter = {},
    page?: PageInput,
  ): Promise<Page<SecurityEvent>> {
    const query = this.events.createQueryBuilder('event');

    if (filter.type)
      query.andWhere('event.type = :type', { type: filter.type });
    if (filter.userId)
      query.andWhere('event.userId = :userId', { userId: filter.userId });
    if (filter.ip) query.andWhere('event.ip = :ip', { ip: filter.ip });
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

  /** Deletes entries older than the retention period. Returns how many were removed. */
  async purgeExpired(): Promise<number> {
    const days = this.config.get('securityLogRetentionDays', { infer: true });
    try {
      const result = await this.events
        .createQueryBuilder()
        .delete()
        .where(`"occurredAt" < now() - make_interval(days => :days)`, { days })
        .execute();
      return result.affected ?? 0;
    } catch (error) {
      this.logger.warn(`Could not remove old security events: ${error}`);
      return 0;
    }
  }
}
